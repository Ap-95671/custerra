package com.nci.backend.webhook;

import static com.nci.backend.webhook.WebhookOutbox.stamp;

import com.nci.backend.organization.OrganizationService;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class WebhookService {
    record Endpoint(UUID id, String destination, String state, List<String> subscriptions, int keyVersion,
                    Instant createdAt, Instant verifiedAt) {}
    record Overview(boolean enabled, List<Endpoint> endpoints) {}
    record Challenge(String path, String token, Instant expiresAt) {
        @Override public String toString() { return "Challenge[redacted]"; }
    }
    record Issued(Endpoint endpoint, String secret, Challenge challenge) {
        @Override public String toString() { return "Issued[redacted]"; }
    }
    record Rotation(int keyVersion, String secret) {
        @Override public String toString() { return "Rotation[redacted]"; }
    }
    record Verification(boolean verified, String status) {}
    record Delivery(UUID id, UUID eventId, String eventType, String state, int attempts, int replays,
                    Instant createdAt, Instant availableAt, Instant finishedAt) {}
    record Attempt(int attempt, Instant startedAt, Instant finishedAt, String result, Integer httpStatus) {}
    record Queued(UUID id) {}
    private record Pending(String destination, byte[] digest, Instant expiry, Instant allowedAt) {}

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final OrganizationService orgs;
    private final WebhookSettings settings;
    private final WebhookCrypto crypto;
    private final WebhookTransport transport;
    private final WebhookOutbox outbox;

    WebhookService(JdbcTemplate jdbc, Clock clock, OrganizationService orgs, WebhookSettings settings,
                   WebhookCrypto crypto, WebhookTransport transport, WebhookOutbox outbox) {
        this.jdbc=jdbc; this.clock=clock; this.orgs=orgs; this.settings=settings;
        this.crypto=crypto; this.transport=transport; this.outbox=outbox;
    }

    @Transactional(readOnly=true)
    Overview list(UUID actor, UUID tenant) {
        orgs.requireDeveloperAccess(actor,tenant,false);
        return new Overview(settings.enabled(),jdbc.query("""
            select * from webhook_endpoint where organization_id=? order by created_at desc,id limit 50
            """,WebhookService::endpoint,tenant));
    }

    @Transactional
    Issued register(UUID actor, UUID tenant, String destination, Set<WebhookOutbox.Event> subscriptions) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        URI uri = settings.destination(destination);
        int active = jdbc.queryForObject("select count(*)::int from webhook_endpoint where organization_id=? and state<>'REVOKED'",Integer.class,tenant);
        if (active >= 5) throw new ResponseStatusException(HttpStatus.CONFLICT,"Five active endpoints are permitted");
        Instant now=clock.instant();
        UUID id=UUID.randomUUID();
        String secret=crypto.token();
        Challenge challenge=challenge(id,now);
        int inserted = jdbc.update("""
            insert into webhook_endpoint (id,organization_id,issued_by,destination,state,challenge_hash,challenge_expires,
                verify_after,wrapped_secret,key_version,subscriptions,created_at)
            values (?,?,?,?,'PENDING',?,?,?,?,1,string_to_array(?,','),?) on conflict do nothing
            """,id,tenant,actor,uri.toString(),hash(challenge.token()),stamp(challenge.expiresAt()),
            stamp(now),crypto.wrap(tenant,id,1,secret),subscriptions(subscriptions),stamp(now));
        if (inserted != 1) throw new ResponseStatusException(HttpStatus.CONFLICT,"Destination already registered");
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_REGISTERED",id);
        return new Issued(load(tenant,id),secret,challenge);
    }

    @Transactional
    Challenge renew(UUID actor, UUID tenant, UUID id) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        var pending = pending(tenant,id);
        settings.destination(pending.destination());
        Instant now=clock.instant();
        if (pending.allowedAt().isAfter(now)) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        Challenge next=challenge(id,now);
        jdbc.update("update webhook_endpoint set challenge_hash=?,challenge_expires=?,verify_after=? where organization_id=? and id=?",
            hash(next.token()),stamp(next.expiresAt()),stamp(now.plusSeconds(10)),tenant,id);
        return next;
    }

    @Transactional
    Verification verify(UUID actor, UUID tenant, UUID id) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        var pending = pending(tenant,id);
        URI endpoint = settings.destination(pending.destination());
        Instant now=clock.instant();
        if (!pending.expiry().isAfter(now)) return new Verification(false,"EXPIRED");
        if (pending.allowedAt().isAfter(now)) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        jdbc.update("update webhook_endpoint set verify_after=? where organization_id=? and id=?",
            stamp(now.plusSeconds(30)),tenant,id);
        try {
            var response=transport.exchange(endpoint.resolve(challengePath(id)),Map.of("Accept","text/plain"),null);
            if (response.status()!=200 || !MessageDigest.isEqual(pending.digest(),hash(new String(response.body(),StandardCharsets.US_ASCII).strip())))
                return new Verification(false,"CHALLENGE_MISMATCH");
        } catch (IOException upstream) { return new Verification(false,"UNREACHABLE"); }
        if (!pending.expiry().isAfter(clock.instant())) return new Verification(false,"EXPIRED");
        jdbc.update("""
            update webhook_endpoint set state='VERIFIED',challenge_hash=null,challenge_expires=null,verified_at=?
                where organization_id=? and id=?
            """,stamp(clock.instant()),tenant,id);
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_VERIFIED",id);
        return new Verification(true,"VERIFIED");
    }

    @Transactional
    Endpoint subscribe(UUID actor, UUID tenant, UUID id, Set<WebhookOutbox.Event> subscriptions) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        var endpoint=load(tenant,id);
        if (endpoint.state().equals("REVOKED")) throw new ResponseStatusException(HttpStatus.CONFLICT);
        jdbc.update("update webhook_endpoint set subscriptions=string_to_array(?,',') where organization_id=? and id=?",
            subscriptions(subscriptions),tenant,id);
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_SUBSCRIPTIONS_CHANGED",id);
        return load(tenant,id);
    }

    @Transactional
    Rotation rotate(UUID actor, UUID tenant, UUID id) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        Endpoint endpoint=active(tenant,id);
        String secret=crypto.token();
        int version=endpoint.keyVersion()+1;
        jdbc.update("update webhook_endpoint set wrapped_secret=?,key_version=? where organization_id=? and id=?",
            crypto.wrap(tenant,id,version,secret),version,tenant,id);
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_SECRET_ROTATED",id);
        return new Rotation(version,secret);
    }

    @Transactional
    void revoke(UUID actor, UUID tenant, UUID id) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        var existing=load(tenant,id);
        if (existing.state().equals("REVOKED")) return;
        jdbc.update("""
            update webhook_endpoint set state='REVOKED',wrapped_secret=null,challenge_hash=null,challenge_expires=null
                where organization_id=? and id=?
            """,tenant,id);
        WebhookOutbox.cancel(jdbc,id,clock.instant());
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_REVOKED",id);
    }

    @Transactional
    Queued enqueueTest(UUID actor, UUID tenant, UUID id, UUID requestId) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        active(tenant,id);
        return new Queued(outbox.test(tenant,id,requestId));
    }

    @Transactional
    void replay(UUID actor, UUID tenant, UUID id, UUID delivery) {
        orgs.requireDeveloperAccess(actor,tenant,true);
        active(tenant,id);
        int changed=jdbc.update("""
            update webhook_delivery set state='PENDING',replays=replays+1,round_attempts=0,
                available_at=?,finished_at=null where organization_id=? and endpoint_id=? and id=?
                and state='DEAD' and replays<3 and created_at>?
            """,stamp(clock.instant()),tenant,id,delivery,stamp(clock.instant().minus(Duration.ofDays(7))));
        if (changed!=1) throw new ResponseStatusException(HttpStatus.CONFLICT,"Delivery cannot be retried");
        orgs.recordDeveloperChange(actor,tenant,"WEBHOOK_REPLAYED",delivery);
    }

    @Transactional(readOnly=true)
    List<Delivery> history(UUID actor, UUID tenant, UUID id) {
        orgs.requireDeveloperAccess(actor,tenant,false);
        load(tenant,id);
        return jdbc.query("""
            select id,event_id,event_type,state,attempts,replays,created_at,available_at,finished_at
                from webhook_delivery where organization_id=? and endpoint_id=? order by created_at desc,id limit 100
            """,(rs,row)->new Delivery(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
            rs.getString(3),rs.getString(4),rs.getInt(5),rs.getInt(6),instant(rs,"created_at"),instant(rs,"available_at"),
            instant(rs,"finished_at")),tenant,id);
    }

    @Transactional(readOnly=true)
    List<Attempt> attempts(UUID actor, UUID tenant, UUID id, UUID delivery) {
        orgs.requireDeveloperAccess(actor,tenant,false);
        load(tenant,id);
        return jdbc.query("""
            select a.* from webhook_attempt a join webhook_delivery d on d.id=a.delivery_id
                where d.organization_id=? and d.endpoint_id=? and d.id=? order by a.attempt desc limit 30
            """,(rs,row)->new Attempt(rs.getInt("attempt"),instant(rs,"started_at"),instant(rs,"finished_at"),
                rs.getString("result"),rs.getObject("http_status",Integer.class)),tenant,id,delivery);
    }

    private Endpoint active(UUID tenant, UUID id) {
        var endpoint = load(tenant,id);
        if (!endpoint.state().equals("VERIFIED")) throw new ResponseStatusException(HttpStatus.CONFLICT,"Verify the endpoint first");
        settings.destination(endpoint.destination());
        return endpoint;
    }

    private Endpoint load(UUID tenant, UUID id) {
        return jdbc.query("select * from webhook_endpoint where organization_id=? and id=?",WebhookService::endpoint,tenant,id)
            .stream().findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private Pending pending(UUID tenant, UUID id) {
        if (!load(tenant,id).state().equals("PENDING")) throw new ResponseStatusException(HttpStatus.CONFLICT);
        return jdbc.queryForObject("""
            select destination,challenge_hash,challenge_expires,verify_after from webhook_endpoint where organization_id=? and id=?
            """,(rs,row)->new Pending(rs.getString(1),rs.getBytes(2),instant(rs,"challenge_expires"),instant(rs,"verify_after")),tenant,id);
    }

    private static Endpoint endpoint(ResultSet rs,int row) throws SQLException {
        return new Endpoint(rs.getObject("id",UUID.class),rs.getString("destination"),rs.getString("state"),
            List.copyOf(Arrays.asList((String[])rs.getArray("subscriptions").getArray())),rs.getInt("key_version"),
            instant(rs,"created_at"),instant(rs,"verified_at"));
    }
    static Instant instant(ResultSet rs,String field) throws SQLException {
        var at=rs.getTimestamp(field);
        return at==null?null:at.toInstant();
    }
    private static String subscriptions(Set<WebhookOutbox.Event> events) {
        if (events==null || events.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Select at least one event");
        return String.join(",",events.stream().map(Enum::name).collect(java.util.stream.Collectors.toCollection(TreeSet::new)));
    }
    private Challenge challenge(UUID id, Instant now) { return new Challenge(challengePath(id),crypto.token(),now.plus(Duration.ofMinutes(30))); }
    private static String challengePath(UUID id) { return "/.well-known/custerra-webhook/"+id; }
    private byte[] hash(String value) { return crypto.digest(value.getBytes(StandardCharsets.US_ASCII)); }
}
