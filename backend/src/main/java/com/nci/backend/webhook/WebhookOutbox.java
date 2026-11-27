package com.nci.backend.webhook;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Component
public class WebhookOutbox {
    public enum Event { ASSET_CREATED, ASSET_UPDATED, ASSET_REMOVED }

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final ObjectMapper json;

    public WebhookOutbox(JdbcTemplate jdbc, Clock clock, ObjectMapper json) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.json = json;
    }

    @Transactional(propagation=Propagation.MANDATORY)
    public void asset(UUID tenant, Event event, UUID asset) {
        var endpoints = jdbc.query("""
            select id from webhook_endpoint
            where organization_id=? and state='VERIFIED' and ?=any(subscriptions)
            """,(rs,row)->rs.getObject(1,UUID.class),tenant,event.name());
        if (endpoints.isEmpty()) return;
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        for (UUID endpoint : endpoints) insert(tenant, endpoint, id, event.name(), now, Map.of("assetId", asset), false);
    }

    UUID test(UUID tenant, UUID endpoint, UUID requestId) {
        return insert(tenant,endpoint,requestId,"TEST",clock.instant(),Map.of("synthetic",true),true);
    }

    private UUID insert(UUID tenant, UUID endpoint, UUID event, String type, Instant now, Map<String,?> data, boolean test) {
        UUID delivery = UUID.randomUUID();
        String body = json.writeValueAsString(Map.of("schemaVersion",1,"eventId",event,"eventType",type,"organizationId",tenant,
            "occurredAt",now.toString(),"data",data));
        var existing = jdbc.query("select id,event_type from webhook_delivery where endpoint_id=? and event_id=?",
            (rs,row)->Map.entry(rs.getObject(1,UUID.class),rs.getString(2)),endpoint,event);
        if (!existing.isEmpty()) {
            if (!existing.getFirst().getValue().equals(type)) throw new ResponseStatusException(HttpStatus.CONFLICT);
            return existing.getFirst().getKey();
        }
        int backlog = jdbc.queryForObject("""
            select count(*)::int from webhook_delivery where organization_id=? and state in ('PENDING','LEASED')
            """,Integer.class,tenant);
        if (backlog >= 1000 && test) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        if (backlog >= 1000) {
            // Preserve asset edits when telemetry exceeds the bounded backlog. Record the dropped event in tenant audit.
            jdbc.update("insert into organization_audit values (?,?,null,'WEBHOOK_QUEUE_CAPACITY',?,?)",
                UUID.randomUUID(),tenant,event,stamp(now));
            return delivery;
        }
        jdbc.update("""
            insert into webhook_delivery (id,organization_id,endpoint_id,event_id,event_type,body,state,available_at,created_at)
            values (?,?,?,?,?,?,'PENDING',?,?)
            """,delivery,tenant,endpoint,event,type,body,stamp(now),stamp(now));
        return delivery;
    }

    static boolean issuerAuthorized(JdbcTemplate jdbc, UUID tenant, UUID issuer) {
        if (issuer == null) return false;
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from workspace_organization w where w.id=? and
                (w.owner_id=? or exists(select 1 from organization_member m
                 where m.organization_id=w.id and m.account_id=? and m.role='ADMIN')))
            """,Boolean.class,tenant,issuer,issuer));
    }

    static void cancel(JdbcTemplate jdbc, UUID endpoint, Instant now) {
        jdbc.update("""
            update webhook_delivery set state='CANCELLED',claim_id=null,lease_until=null,finished_at=?
                where endpoint_id=? and state in ('PENDING','LEASED')
            """,stamp(now),endpoint);
        jdbc.update("""
            update webhook_attempt a set result='CANCELLED',finished_at=? from webhook_delivery d
                where a.delivery_id=d.id and d.endpoint_id=? and a.result='STARTED'
            """,stamp(now),endpoint);
    }

    @Transactional(propagation=Propagation.MANDATORY)
    public void revokeDelegated(UUID tenant, UUID actor) {
        var endpoints = jdbc.query("""
            update webhook_endpoint set state='REVOKED',wrapped_secret=null,challenge_hash=null,challenge_expires=null
                where organization_id=? and issued_by=? and state<>'REVOKED' returning id
            """,(rs,row)->rs.getObject(1,UUID.class),tenant,actor);
        for (UUID endpoint : endpoints) cancel(jdbc,endpoint,clock.instant());
    }

    static Timestamp stamp(Instant at) { return Timestamp.from(at); }
}
