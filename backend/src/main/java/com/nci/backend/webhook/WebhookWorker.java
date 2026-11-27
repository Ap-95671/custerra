package com.nci.backend.webhook;

import static com.nci.backend.webhook.WebhookOutbox.stamp;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Component
class WebhookWorker {
    private record Claim(UUID delivery, UUID tenant, UUID endpoint, UUID fence) {}
    private record Lease(int attempts, int roundAttempts, Instant createdAt, String body) {}
    private record Target(UUID actor, String state, String url, int version, byte[] secret) {}
    private record Locked(Lease lease, Target target) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final WebhookSettings settings;
    private final WebhookCrypto crypto;
    private final WebhookTransport transport;

    WebhookWorker(JdbcTemplate jdbc, TransactionTemplate tx, Clock clock, WebhookSettings settings,
                  WebhookCrypto crypto, WebhookTransport transport) {
        this.jdbc=jdbc; this.tx=tx; this.clock=clock; this.settings=settings; this.crypto=crypto; this.transport=transport;
    }

    @Scheduled(fixedDelayString="${CUSTERRA_WEBHOOK_POLL_MS:1500}", initialDelay=10000, scheduler="webhookTaskScheduler")
    void poll() { if (settings.polling()) runOne(); }

    boolean runOne() {
        if (!settings.enabled()) return false;
        Claim claim = tx.execute(status -> claim());
        if (claim == null) return false;
        if (Boolean.TRUE.equals(tx.execute(status -> reserve(claim)))) tx.executeWithoutResult(status -> send(claim));
        return true;
    }

    private Claim claim() {
        Instant now = clock.instant();
        UUID fence = UUID.randomUUID();
        return jdbc.query("""
            with candidate as (
                select id from webhook_delivery
                 where (state='PENDING' and available_at<=?) or (state='LEASED' and lease_until<=?)
                 order by case when state='PENDING' then available_at else lease_until end,id
                 limit 1 for update skip locked
            )
            update webhook_delivery d set state='LEASED',claim_id=?,lease_until=?
              from candidate where d.id=candidate.id returning d.id,d.organization_id,d.endpoint_id
            """,(rs,row)->new Claim(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getObject(3,UUID.class),fence),
            stamp(now),stamp(now),fence,stamp(now.plusSeconds(30))).stream().findFirst().orElse(null);
    }

    private Locked lock(Claim claim) {
        // Use the same lock as endpoint mutations and membership changes.
        if (jdbc.query("select id from workspace_organization where id=? for no key update",
            (rs,row)->rs.getObject(1,UUID.class),claim.tenant()).isEmpty()) return null;
        var targets=jdbc.query("""
            select issued_by,state,destination,key_version,wrapped_secret from webhook_endpoint
                where id=? and organization_id=? for update
            """,(rs,row)->new Target(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getInt(4),rs.getBytes(5)),
            claim.endpoint(),claim.tenant());
        if (targets.isEmpty()) return null;
        var leases=jdbc.query("""
            select attempts,round_attempts,created_at,body from webhook_delivery where id=? and state='LEASED'
                and claim_id=? and lease_until>? for update
            """,(rs,row)->new Lease(rs.getInt(1),rs.getInt(2),rs.getTimestamp(3).toInstant(),rs.getString(4)),
            claim.delivery(),claim.fence(),stamp(clock.instant()));
        if (leases.isEmpty()) return null;
        var target=targets.getFirst();
        if (!target.state().equals("VERIFIED") || !WebhookOutbox.issuerAuthorized(jdbc,claim.tenant(),target.actor())) {
            jdbc.update("""
                update webhook_endpoint set state='REVOKED',wrapped_secret=null,challenge_hash=null,challenge_expires=null
                    where id=? and state<>'REVOKED'
                """,claim.endpoint());
            WebhookOutbox.cancel(jdbc,claim.endpoint(),clock.instant());
            return null;
        }
        return new Locked(leases.getFirst(),target);
    }

    private boolean reserve(Claim claim) {
        Locked current=lock(claim);
        if (current==null) return false;
        Instant now=clock.instant();
        jdbc.update("""
            update webhook_attempt set result='OUTCOME_UNKNOWN',finished_at=?
                where delivery_id=? and result='STARTED'
            """,stamp(now),claim.delivery());
        if (current.lease().roundAttempts() >= 6 || !current.lease().createdAt().plus(Duration.ofDays(7)).isAfter(now)) {
            finish(claim,"DEAD",now);
            return false;
        }
        var day=now.atOffset(ZoneOffset.UTC).toLocalDate();
        boolean budget = jdbc.update("""
            insert into webhook_daily_budget values (?,?,1)
                on conflict (organization_id,day) do update set attempts=webhook_daily_budget.attempts+1
                  where webhook_daily_budget.attempts<120
            """,claim.tenant(),day)==1;
        if (!budget) {
            reschedule(claim,day.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC));
            return false;
        }
        jdbc.update("""
            update webhook_delivery set attempts=attempts+1,round_attempts=round_attempts+1,lease_until=? where id=? and claim_id=?
            """,stamp(now.plusSeconds(30)),claim.delivery(),claim.fence());
        jdbc.update("insert into webhook_attempt values (?,?,?,null,'STARTED',null)",
            claim.delivery(),current.lease().attempts()+1,stamp(now));
        return true;
    }

    private void send(Claim claim) {
        Locked current=lock(claim);
        if (current==null) return;
        var lease=current.lease();
        var target=current.target();
        byte[] body=lease.body().getBytes(StandardCharsets.UTF_8);
        Integer status=null;
        boolean temporary=false;
        String result;
        try {
            var uri=settings.destination(target.url());
            var now=clock.instant();
            var secret=crypto.unwrap(claim.tenant(),claim.endpoint(),target.version(),target.secret());
            var response=transport.exchange(uri,Map.of(
                "Custerra-Delivery",claim.delivery().toString(),
                "Custerra-Timestamp",Long.toString(now.getEpochSecond()),
                "Custerra-Key-Version",Integer.toString(target.version()),
                "Custerra-Signature",WebhookCrypto.sign(secret,now,claim.delivery(),target.version(),body)),body);
            status=response.status();
            temporary=status>=500 || status==429 || status==408;
            result=status>=200 && status<300 ? "DELIVERED" : temporary ? "TEMPORARY_HTTP" : "HTTP_REJECTED";
        } catch (IOException unavailable) {
            temporary=true;
            result="NETWORK_FAILED";
        } catch (ResponseStatusException blocked) {
            result="DESTINATION_BLOCKED";
        } catch (IllegalStateException keyUnavailable) {
            result="KEY_UNAVAILABLE";
        }
        Instant now=clock.instant();
        jdbc.update("""
            update webhook_attempt set result=?,http_status=?,finished_at=? where delivery_id=? and attempt=?
            """,result,status,stamp(now),claim.delivery(),lease.attempts());
        if (temporary && lease.roundAttempts()<6)
            reschedule(claim,now.plusSeconds(15L << (lease.roundAttempts()-1)));
        else finish(claim,result.equals("DELIVERED")?"DELIVERED":"DEAD",now);
    }

    private void reschedule(Claim claim, Instant next) {
        jdbc.update("""
            update webhook_delivery set state='PENDING',claim_id=null,lease_until=null,available_at=? where id=? and claim_id=?
            """,stamp(next),claim.delivery(),claim.fence());
    }

    private void finish(Claim claim, String state, Instant now) {
        jdbc.update("""
            update webhook_delivery set state=?,claim_id=null,lease_until=null,finished_at=? where id=? and claim_id=?
            """,state,stamp(now),claim.delivery(),claim.fence());
    }

    @Scheduled(fixedDelay=3_600_000,initialDelay=240_000)
    void prune() {
        Instant now=clock.instant();
        tx.executeWithoutResult(status -> {
            jdbc.update("delete from webhook_delivery where finished_at<?",stamp(now.minus(Duration.ofDays(30))));
            jdbc.update("delete from webhook_daily_budget where day<?",now.atOffset(ZoneOffset.UTC).toLocalDate().minusDays(30));
            jdbc.update("""
                delete from webhook_endpoint e where state='REVOKED' and created_at<? and not exists
                    (select 1 from webhook_delivery d where d.endpoint_id=e.id)
                """,stamp(now.minus(Duration.ofDays(30))));
        });
    }
}
