package com.nci.backend.family;

import com.nci.backend.alert.dto.AlertResponse;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
public class FamilyService {
    private static final Duration INVITATION_LIFETIME = Duration.ofDays(3);
    private static final Duration AUDIT_RETENTION = Duration.ofDays(90);
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final ObjectMapper json;

    public FamilyService(JdbcTemplate jdbc, Clock clock, ObjectMapper json) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.json = json;
    }

    enum Kind { LOCATION, JOURNEY, CHECK_IN, ALERT }
    enum Decision { ACCEPT, REJECT, REVOKE }
    enum CheckIn { OK, PLEASE_CONTACT_ME }
    record Contact(UUID id, String username, boolean incoming, String status, Instant createdAt, Instant expiresAt) {}
    record Share(UUID id, UUID contactId, boolean sent, Kind kind, Instant createdAt, Instant expiresAt, Instant acknowledgedAt) {}
    record Activity(String action, boolean yours, Kind kind, Instant time, Instant expiresAt) {}
    record Sharing(UUID contactId, Kind kind, int minutes, UUID journeyId, UUID notificationId,
                   Double latitude, Double longitude, CheckIn checkIn) {
        @Override public String toString() { return "Sharing[private]"; }
    }
    record Content(Share grant, Object data) {}
    record Position(double latitude, double longitude) {}
    record Journey(String name, String status, JsonNode route) {}
    record Alert(String title, String source, String sourceUrl, Instant issuedAt, Instant expiresAt) {}
    private record Pair(UUID id, UUID inviter, UUID invitee, String status, Instant expiresAt) {
        boolean accepted() { return status.equals("ACCEPTED"); }
    }

    @Transactional(readOnly = true)
    public List<Contact> contacts(UUID owner) {
        return jdbc.query("""
                select c.id, u.username, c.invitee_id=?, case when c.status='PENDING' and c.expires_at<=?
                  then 'EXPIRED' else c.status end, c.created_at,c.expires_at
                from family_contact c join user_account u on u.id=case when c.inviter_id=? then c.invitee_id else c.inviter_id end
                where c.inviter_id=? or c.invitee_id=?
                order by (c.status in ('ACCEPTED','PENDING') and (c.status='ACCEPTED' or c.expires_at>?)) desc,
                  c.created_at desc, c.id limit 200
                """, (rs, row) -> new Contact(id(rs,1),rs.getString(2),rs.getBoolean(3),rs.getString(4),time(rs,5),time(rs,6)),
                owner, stamp(clock.instant()), owner, owner, owner, stamp(clock.instant()));
    }

    @Transactional
    public UUID invite(UUID owner, String username) {
        var now = clock.instant();
        lockOwner(owner);
        budget(owner, "INVITED", now.minus(Duration.ofDays(1)), 12);
        var targets = jdbc.query("select id from user_account where username=?", (rs,row) -> id(rs,1), username.toLowerCase(Locale.ROOT));
        if (targets.isEmpty() || owner.equals(targets.getFirst())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var recipient = targets.getFirst();
        // Update only this pair so unrelated invitations can proceed independently.
        jdbc.update("""
                update family_contact set status='EXPIRED' where status='PENDING' and expires_at<=?
                and least(inviter_id,invitee_id)=least(?::uuid,?::uuid)
                and greatest(inviter_id,invitee_id)=greatest(?::uuid,?::uuid)
                """, stamp(now), owner, recipient, owner, recipient);
        Integer active = jdbc.queryForObject("""
                select count(*)::int from family_contact where (inviter_id=? or invitee_id=?)
                and (status='ACCEPTED' or status='PENDING' and expires_at>?)
                """, Integer.class, owner, owner, stamp(now));
        if (active != null && active >= 50) throw new ResponseStatusException(HttpStatus.CONFLICT);
        var invitation = UUID.randomUUID();
        try {
            jdbc.update("insert into family_contact values (?,?,?,'PENDING',?,?)",
                    invitation,owner,recipient,stamp(now),stamp(now.plus(INVITATION_LIFETIME)));
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        audit(invitation,owner,"INVITED",null,null,now,null);
        return invitation;
    }

    @Transactional
    public void decide(UUID owner, UUID id, Decision decision) {
        var contact = pair(owner,id,true);
        var now = clock.instant();
        String status;
        if (decision == Decision.REVOKE) {
            if (!contact.accepted() && !contact.status().equals("PENDING")) return;
            status = "REVOKED";
            jdbc.update("delete from family_share where contact_id=?",id);
            jdbc.update("delete from family_notice_grant where contact_id=?",id);
            jdbc.update("delete from family_notice_preference where contact_id=?",id);
        } else {
            if (!owner.equals(contact.invitee())) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            if (!contact.status().equals("PENDING") || !contact.expiresAt().isAfter(now)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT);
            }
            status = decision == Decision.ACCEPT ? "ACCEPTED" : "REJECTED";
        }
        jdbc.update("update family_contact set status=? where id=?",status,id);
        audit(id,owner,status,null,null,now,null);
    }

    @Transactional(readOnly = true)
    public List<Share> shares(UUID owner) {
        return jdbc.query("""
                select s.id,s.contact_id,s.owner_id=?,s.kind,s.created_at,s.expires_at,s.acknowledged_at
                from family_share s join family_contact c on c.id=s.contact_id
                where (c.inviter_id=? or c.invitee_id=?) and c.status='ACCEPTED' and s.expires_at>?
                order by s.created_at desc,s.id limit 500
                """, share(),owner,owner,owner,stamp(clock.instant()));
    }

    @Transactional
    public UUID share(UUID owner, Sharing request) {
        lockOwner(owner);
        var contact = pair(owner,request.contactId(),true);
        if (!contact.accepted()) throw new ResponseStatusException(HttpStatus.CONFLICT);
        if (!valid(request)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var now = clock.instant();
        budget(owner, "SHARED", now.minus(Duration.ofHours(1)), 30);
        if (request.kind() == Kind.JOURNEY) {
            one("select id from monitored_journey where id=? and owner_id=? for key share", (rs,row) -> id(rs,1),
                    request.journeyId(),owner);
        }
        if (request.kind() == Kind.ALERT) {
            var alert = sourceAlert(owner, request.notificationId());
            if (alert.expiresAt() != null && !alert.expiresAt().isAfter(now)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT);
            }
        }
        // A replacement location discards the previous coordinates immediately.
        if (request.kind() == Kind.LOCATION) {
            jdbc.update("delete from family_share where contact_id=? and owner_id=? and kind='LOCATION'",contact.id(),owner);
        }
        var id = UUID.randomUUID();
        var expires = now.plus(Duration.ofMinutes(request.minutes()));
        jdbc.update("""
                insert into family_share(id,contact_id,owner_id,kind,created_at,expires_at,journey_id,notification_id,
                    latitude,longitude,check_in) values (?,?,?,?,?,?,?,?,?,?,?)
                """, id,contact.id(),owner,request.kind().name(),stamp(now),stamp(expires),
                request.journeyId(),request.notificationId(),request.latitude(),request.longitude(),
                request.checkIn() == null ? null : request.checkIn().name());
        audit(contact.id(),owner,"SHARED",id,request.kind(),now,expires);
        return id;
    }

    @Transactional
    public Content read(UUID owner, UUID id) {
        lockOwner(owner);
        var grant = lockedShare(owner,id);
        var now = clock.instant();
        if (!grant.sent()) budget(owner, "OPENED", now.minus(Duration.ofHours(1)), 180);
        Object content = switch (grant.kind()) {
            case LOCATION -> one("select latitude,longitude from family_share where id=?",
                    (rs,row) -> new Position(rs.getDouble(1),rs.getDouble(2)), id);
            case JOURNEY -> one("""
                    select j.name,j.status,j.route from family_share s join monitored_journey j
                      on j.id=s.journey_id and j.owner_id=s.owner_id where s.id=?
                    """, (rs,row) -> new Journey(rs.getString(1),rs.getString(2),json.readTree(rs.getString(3))), id);
            case CHECK_IN -> one("select check_in from family_share where id=?", (rs,row) -> CheckIn.valueOf(rs.getString(1)), id);
            case ALERT -> {
                UUID notification = one("select notification_id from family_share where id=?", (rs,row) -> id(rs,1), id);
                UUID sender = one("select owner_id from family_share where id=?", (rs,row) -> id(rs,1),id);
                var alert = sourceAlert(sender,notification);
                if (alert.expiresAt() != null && !alert.expiresAt().isAfter(now)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
                yield alert;
            }
        };
        if (!grant.sent()) audit(grant.contactId(),owner,"OPENED",id,grant.kind(),now,grant.expiresAt());
        return new Content(grant,content);
    }

    @Transactional
    public void acknowledge(UUID owner, UUID id) {
        var grant = lockedShare(owner,id);
        if (grant.sent() || grant.kind() != Kind.CHECK_IN) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var now = clock.instant();
        if (jdbc.update("update family_share set acknowledged_at=? where id=? and acknowledged_at is null",stamp(now),id) == 1) {
            audit(grant.contactId(),owner,"ACKNOWLEDGED",id,grant.kind(),now,grant.expiresAt());
        }
    }

    @Transactional
    public void stop(UUID owner, UUID id) {
        var grant = lockedShare(owner,id);
        if (!grant.sent()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        jdbc.update("delete from family_share where id=? and owner_id=?",id,owner);
        audit(grant.contactId(),owner,"STOPPED",id,grant.kind(),clock.instant(),grant.expiresAt());
    }

    @Transactional(readOnly = true)
    public List<Activity> history(UUID owner, UUID id) {
        pair(owner,id,false);
        return jdbc.query("""
                select action,actor_id=?,kind,occurred_at,share_expires_at from family_activity
                where contact_id=? and occurred_at>=? order by occurred_at desc,id limit 100
                """, (rs,row) -> new Activity(rs.getString(1),rs.getBoolean(2),
                rs.getString(3) == null ? null : Kind.valueOf(rs.getString(3)),time(rs,4),time(rs,5)),
                owner,id,stamp(clock.instant().minus(AUDIT_RETENTION)));
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    @Transactional
    public void purge() {
        var now = clock.instant();
        jdbc.update("delete from family_share where expires_at<=?",stamp(now));
        jdbc.update("delete from family_activity where occurred_at<?",stamp(now.minus(AUDIT_RETENTION)));
        jdbc.update("""
                delete from family_contact where status<>'ACCEPTED' and expires_at<?
                and not exists(select 1 from family_activity a where a.contact_id=family_contact.id)
                """,stamp(now.minus(AUDIT_RETENTION)));
    }

    private void lockOwner(UUID owner) {
        one("select id from user_account where id=? for no key update", (rs,row) -> id(rs,1),owner);
    }

    private void budget(UUID owner, String action, Instant since, int count) {
        Integer total = jdbc.queryForObject("""
                select count(*)::int from family_activity where actor_id=? and action=? and occurred_at>?
                """,Integer.class,owner,action,stamp(since));
        if (total != null && total >= count) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    }

    private Pair pair(UUID owner, UUID id, boolean lock) {
        return one("""
                select id,inviter_id,invitee_id,status,expires_at from family_contact
                where id=? and (inviter_id=? or invitee_id=?)
                """ + (lock ? " for update" : ""),
                (rs,row) -> new Pair(id(rs,1),id(rs,2),id(rs,3),rs.getString(4),time(rs,5)),id,owner,owner);
    }

    private Share lockedShare(UUID owner, UUID id) {
        UUID contactId = one("""
                select s.contact_id from family_share s join family_contact c on c.id=s.contact_id
                where s.id=? and (c.inviter_id=? or c.invitee_id=?)
                """, (rs,row) -> id(rs,1),id,owner,owner);
        if (!pair(owner,contactId,true).accepted()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return one("""
                select id,contact_id,owner_id=?,kind,created_at,expires_at,acknowledged_at
                from family_share where id=? and expires_at>? for update
                """, share(),owner,id,stamp(clock.instant()));
    }

    private static RowMapper<Share> share() {
        return (rs,row) -> new Share(id(rs,1),id(rs,2),rs.getBoolean(3),Kind.valueOf(rs.getString(4)),time(rs,5),time(rs,6),time(rs,7));
    }

    private Alert sourceAlert(UUID owner, UUID notification) {
        var stored = one("select payload from notification_item where id=? and owner_id=? and created_at>=?",
                (rs,row) -> json.readValue(rs.getString(1),AlertResponse.class),notification,owner,stamp(clock.instant().minus(Duration.ofDays(7))));
        if (stored.locationNotice() != null) {
            var notice = stored.locationNotice();
            return new Alert(notice.title(),notice.source(),notice.sourceUrl(),notice.issuedAt(),notice.expiresAt());
        }
        var notice = stored.notice();
        if (notice == null || notice.evidence() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var event = notice.evidence().event();
        return new Alert(event.title(),event.source(),event.sourceUrl(),event.startedAt(),event.endedAt());
    }

    private static boolean valid(Sharing s) {
        if (s.kind() == null || s.contactId() == null || s.minutes() < 5 || s.minutes() > 1440) return false;
        if ((s.kind() == Kind.JOURNEY) != (s.journeyId() != null)) return false;
        if ((s.kind() == Kind.ALERT) != (s.notificationId() != null)) return false;
        if ((s.kind() == Kind.CHECK_IN) != (s.checkIn() != null)) return false;
        if (s.kind() == Kind.LOCATION) {
            return s.minutes() <= 60 && s.latitude() != null && s.longitude() != null
                    && Math.abs(s.latitude()) <= 90 && Math.abs(s.longitude()) <= 180;
        }
        return s.latitude() == null && s.longitude() == null;
    }

    private void audit(UUID contact, UUID actor, String action, UUID share, Kind kind, Instant at, Instant expires) {
        jdbc.update("insert into family_activity values (?,?,?,?,?,?,?,?)", UUID.randomUUID(),contact,actor,
                action,share,kind == null ? null : kind.name(),stamp(at),stamp(expires));
    }

    private <T> T one(String sql, RowMapper<T> mapper, Object... args) {
        return jdbc.query(sql, mapper,args).stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private static UUID id(ResultSet rs, int index) throws SQLException { return rs.getObject(index,UUID.class); }
    private static Timestamp stamp(Instant value) { return value == null ? null : Timestamp.from(value); }
    private static Instant time(ResultSet rs, int index) throws SQLException {
        var value = rs.getTimestamp(index);
        return value == null ? null : value.toInstant();
    }
}
