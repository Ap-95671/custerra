package com.nci.backend.family;

import static com.nci.backend.family.FamilyNoticeService.at;

import com.nci.backend.alert.provider.PushGateway;
import com.nci.backend.alert.repository.AlertRepository;
import com.nci.backend.alert.repository.PushSubscriptionRepository.Subscription;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

@Service
class FamilyNoticePush {
    private record Candidate(UUID id, UUID contactId) {}
    private record Job(UUID itemId, Instant deadline, int attempts, Subscription subscription) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final Clock clock;
    private final AlertRepository alerts;
    private final PushGateway gateway;
    private final ObjectMapper json;
    private final boolean enabled;

    FamilyNoticePush(JdbcTemplate jdbc, TransactionTemplate transactions, Clock clock, AlertRepository alerts,
                     PushGateway gateway, ObjectMapper json, @Value("${custerra.notifications.enabled:false}") boolean enabled) {
        this.jdbc = jdbc;
        this.transactions = transactions;
        this.clock = clock;
        this.alerts = alerts;
        this.gateway = gateway;
        this.json = json;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelay = 5000, initialDelay = 30000)
    void poll() { if (enabled) dispatch(); }

    void dispatch() {
        var now = clock.instant();
        jdbc.update("""
            update family_notice_delivery set status='UNCERTAIN',updated_at=?
            where status='SENDING' and updated_at<?
            """, at(now), at(now.minusSeconds(60)));
        if (!gateway.configured()) return;
        var candidates = jdbc.query("""
            select d.id,g.contact_id from family_notice_delivery d
            join family_notice_item i on i.id=d.item_id join family_notice_grant g on g.id=i.grant_id
            where d.status='PENDING' and d.available_at<=? order by d.available_at,d.id limit 8
            """, (rs,row) -> new Candidate(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class)), at(now));
        for (var candidate : candidates) {
            int reserved = jdbc.update("""
                update family_notice_delivery set status='SENDING',updated_at=?
                where id=? and status='PENDING' and available_at<=?
                """, at(now), candidate.id(), at(now));
            if (reserved == 1) transactions.executeWithoutResult(status -> send(candidate));
        }
    }

    private void send(Candidate candidate) {
        var locked = jdbc.query("select 1 from family_contact where id=? and status='ACCEPTED' for update",
            (rs,row) -> rs.getInt(1), candidate.contactId());
        if (locked.isEmpty()) {
            complete(candidate.id(), "CANCELLED", 0, clock.instant());
            return;
        }
        var job = jdbc.query("""
            select i.id,least(g.expires_at,i.created_at+interval '15 minutes'),d.attempts,
                s.id,s.owner_id,s.endpoint,s.p256dh,s.auth_secret
            from family_notice_delivery d join family_notice_item i on i.id=d.item_id
            join family_notice_grant g on g.id=i.grant_id join monitored_journey j on j.id=g.journey_id
            join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
            join push_subscription s on s.id=d.subscription_id and s.owner_id=g.recipient_id
            where d.id=? and d.status='SENDING' and j.status='ACTIVE' and p.receive and p.push
                and i.created_at>=p.enabled_at and i.created_at>=p.push_enabled_at
            for no key update of d
            """, (rs,row) -> new Job(rs.getObject(1,UUID.class),rs.getTimestamp(2).toInstant(),rs.getInt(3),
            new Subscription(rs.getObject(4,UUID.class),rs.getObject(5,UUID.class),rs.getString(6),rs.getString(7),rs.getString(8))),
            candidate.id()).stream().findFirst().orElse(null);
        Instant now = clock.instant();
        long ttl = job==null ? 0 : Duration.between(now,job.deadline()).toSeconds();
        if (ttl<1 || !alerts.preferences(job.subscription().owner()).pushEnabled()) {
            complete(candidate.id(), "CANCELLED", 0, now);
            return;
        }
        String id = job.itemId().toString();
        String payload = json.writeValueAsString(Map.of("id",id,"title","Custerra update",
            "body","Open Custerra to review a trusted contact update.","channel","family","expiresAt",job.deadline().toString()));
        String outcome;
        try {
            outcome = gateway.send(job.subscription(),payload,id.replace("-",""),(int)ttl).outcome();
        } catch (RuntimeException failure) {
            outcome = "UNCERTAIN";
        }
        int attempt = job.attempts()+1;
        String state = switch (outcome) {
            case "SENT","UNCERTAIN" -> outcome;
            case "RETRY" -> attempt<3 ? "PENDING" : "FAILED";
            default -> "FAILED";
        };
        complete(candidate.id(), state, 1, clock.instant().plusSeconds(15L*attempt));
    }

    private void complete(UUID id, String state, int attempted, Instant next) {
        jdbc.update("""
            update family_notice_delivery set status=?,attempts=attempts+?,updated_at=?,available_at=?
            where id=? and status='SENDING'
            """, state, attempted, at(clock.instant()), at(next), id);
    }
}
