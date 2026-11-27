package com.nci.backend.family;

import com.nci.backend.monitoring.dto.JourneyNotice;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FamilyNoticeService {
    record Preference(UUID contactId, boolean receive, boolean push) {}
    record Grant(UUID id, UUID contactId, UUID journeyId, Instant expiresAt) {}
    record Item(UUID id, UUID contactId, Instant createdAt, Instant acknowledgedAt, String hazard, String title, String source, String sourceUrl) {}
    record Delivery(Instant updatedAt, String state, int attempts) {}
    record Overview(List<Preference> preferences, List<Grant> grants, List<Item> inbox) {}
    private record Contact(UUID other) {}
    private static final Set<String> MATCHES=Set.of("NEW_MATCHING_OBSERVATION","UPDATED_MATCHING_EVIDENCE","MATCHING_EVIDENCE_RETURNED");
    private final JdbcTemplate jdbc;
    private final Clock clock;

    FamilyNoticeService(JdbcTemplate jdbc,Clock clock) { this.jdbc=jdbc; this.clock=clock; }

    @Transactional(readOnly=true)
    Overview overview(UUID actor) {
        Instant now=clock.instant();
        var preferences=jdbc.query("""
            select p.contact_id,p.receive,p.push from family_notice_preference p join family_contact c on c.id=p.contact_id
                where p.recipient_id=? and c.status='ACCEPTED' order by p.contact_id limit 100
            """,(rs,row)->new Preference(rs.getObject(1,UUID.class),rs.getBoolean(2),rs.getBoolean(3)),actor);
        var grants=jdbc.query("""
            select g.id,g.contact_id,g.journey_id,g.expires_at from family_notice_grant g join family_contact c on c.id=g.contact_id
                where g.owner_id=? and g.expires_at>? and c.status='ACCEPTED' order by g.expires_at,g.id limit 100
            """,(rs,row)->new Grant(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getObject(3,UUID.class),
            rs.getTimestamp(4).toInstant()),actor,at(now));
        var inbox=jdbc.query("""
            select i.id,g.contact_id,i.created_at,i.acknowledged_at,i.hazard,i.title,i.source,i.source_url
            from family_notice_item i join family_notice_grant g on g.id=i.grant_id join family_contact c on c.id=g.contact_id
            join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
            where g.recipient_id=? and g.expires_at>? and c.status='ACCEPTED' and p.receive and i.created_at>=p.enabled_at
            order by i.created_at desc,i.id limit 100
            """,(rs,row)->{
                var ack=rs.getTimestamp(4);
                return new Item(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getTimestamp(3).toInstant(),
                    ack==null?null:ack.toInstant(),rs.getString(5),rs.getString(6),rs.getString(7),rs.getString(8));
            },actor,at(now));
        return new Overview(preferences,grants,inbox);
    }

    @Transactional
    void prefer(UUID recipient,UUID contactId,boolean receive,boolean push) {
        if (push && !receive) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        contact(recipient,contactId);
        jdbc.update("""
            insert into family_notice_preference values (?,?,?,?,?,?) on conflict(contact_id,recipient_id)
                do update set receive=excluded.receive,push=excluded.push,
                    enabled_at=case when excluded.receive and not family_notice_preference.receive
                        then excluded.enabled_at else family_notice_preference.enabled_at end,
                    push_enabled_at=case when excluded.push and not family_notice_preference.push
                        then excluded.push_enabled_at else family_notice_preference.push_enabled_at end
            """,contactId,recipient,receive,push,at(clock.instant()),at(clock.instant()));
        if (!receive) {
            jdbc.update("""
                delete from family_notice_item i using family_notice_grant g
                where i.grant_id=g.id and g.contact_id=? and g.recipient_id=?
                """,contactId,recipient);
        } else if (!push) {
            jdbc.update("""
                update family_notice_delivery d set status='CANCELLED',updated_at=?
                from family_notice_item i join family_notice_grant g on g.id=i.grant_id
                where d.item_id=i.id and g.contact_id=? and g.recipient_id=? and d.status in ('PENDING','SENDING')
                """,at(clock.instant()),contactId,recipient);
        }
    }

    @Transactional
    Grant grant(UUID actor,UUID contactId,UUID journeyId,int minutes) {
        if (minutes<5 || minutes>1440) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        jdbc.queryForObject("select id from user_account where id=? for no key update",UUID.class,actor);
        var pair=contact(actor,contactId);
        Instant now=clock.instant();
        if (!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from monitored_journey where id=? and owner_id=?)",
            Boolean.class,journeyId,actor))) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        jdbc.update("delete from family_notice_grant where contact_id=? and owner_id=? and journey_id=?",contactId,actor,journeyId);
        int count=jdbc.queryForObject("select count(*)::int from family_notice_grant where owner_id=? and expires_at>?",
            Integer.class,actor,at(now));
        if(count>=20) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        UUID id=UUID.randomUUID();
        Instant expires=now.plus(Duration.ofMinutes(minutes));
        jdbc.update("insert into family_notice_grant values (?,?,?,?,?,?,?)",id,contactId,actor,pair.other(),journeyId,at(now),at(expires));
        return new Grant(id,contactId,journeyId,expires);
    }

    @Transactional
    void stop(UUID actor,UUID id) {
        UUID contactId=jdbc.query("select contact_id from family_notice_grant where id=? and owner_id=?",
            (rs,row)->rs.getObject(1,UUID.class),id,actor).stream().findFirst().orElseThrow(FamilyNoticeService::missing);
        contact(actor,contactId);
        jdbc.update("delete from family_notice_grant where owner_id=? and id=?",actor,id);
    }

    @Transactional
    void acknowledge(UUID actor,UUID id) {
        UUID contactId=recipientContact(actor,id);
        contact(actor,contactId);
        int updated=jdbc.update("""
            update family_notice_item i set acknowledged_at=coalesce(acknowledged_at,?)
            from family_notice_grant g join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
            where i.grant_id=g.id and i.id=? and g.recipient_id=? and g.expires_at>? and p.receive and i.created_at>=p.enabled_at
            """,at(clock.instant()),id,actor,at(clock.instant()));
        if (updated==0) throw missing();
    }

    @Transactional(readOnly=true)
    List<Delivery> history(UUID actor,UUID item) {
        recipientContact(actor,item);
        return jdbc.query("""
            select d.updated_at,d.status,d.attempts from family_notice_delivery d join family_notice_item i on i.id=d.item_id
            join family_notice_grant g on g.id=i.grant_id join family_contact c on c.id=g.contact_id
            join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
            where d.item_id=? and g.recipient_id=? and g.expires_at>? and c.status='ACCEPTED' and p.receive and i.created_at>=p.enabled_at
            order by d.updated_at desc,d.id limit 5
            """,(rs,row)->new Delivery(rs.getTimestamp(1).toInstant(),rs.getString(2),rs.getInt(3)),item,actor,at(clock.instant()));
    }

    private UUID recipientContact(UUID actor,UUID item) {
        return jdbc.query("""
            select g.contact_id from family_notice_item i join family_notice_grant g on g.id=i.grant_id
            join family_contact c on c.id=g.contact_id join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
            where i.id=? and g.recipient_id=? and g.expires_at>? and c.status='ACCEPTED' and p.receive and i.created_at>=p.enabled_at
            """,(rs,row)->rs.getObject(1,UUID.class),item,actor,at(clock.instant())).stream().findFirst().orElseThrow(FamilyNoticeService::missing);
    }

    @Transactional(propagation=Propagation.MANDATORY)
    public void record(JourneyNotice notice) {
        if (!MATCHES.contains(notice.type())) return;
        if (notice.evidence()==null || notice.evidence().event()==null) return;
        var event=notice.evidence().event();
        Instant now=clock.instant();
        var items=jdbc.query("""
            insert into family_notice_item(id,grant_id,journey_notice_id,created_at,hazard,title,source,source_url)
                select gen_random_uuid(),g.id,?,?,?,?,?,?
                from family_notice_grant g join monitored_journey j on j.id=g.journey_id and j.owner_id=g.owner_id
                join family_contact c on c.id=g.contact_id join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
                where j.id=? and j.status='ACTIVE' and c.status='ACCEPTED' and g.expires_at>? and g.created_at<=? and p.receive and p.enabled_at<=?
                on conflict (grant_id,journey_notice_id) do nothing returning id
            """,(rs,row)->rs.getObject(1,UUID.class),notice.id(),at(now),event.hazardType().name(),event.title(),event.source(),
            event.sourceUrl(),notice.journeyId(),at(now),at(notice.createdAt()),at(notice.createdAt()));
        for(UUID item:items) jdbc.update("""
            insert into family_notice_delivery(id,item_id,subscription_id,available_at,updated_at,status)
                select gen_random_uuid(),i.id,s.id,?,?,'PENDING'
                from family_notice_item i join family_notice_grant g on g.id=i.grant_id
                join family_notice_preference p on p.contact_id=g.contact_id and p.recipient_id=g.recipient_id
                join push_subscription s on s.owner_id=g.recipient_id where i.id=? and p.push and p.push_enabled_at<=?
                on conflict(item_id,subscription_id) do nothing
            """,at(now),at(now),item,at(notice.createdAt()));
    }

    @Scheduled(fixedDelay=60_000,initialDelay=60_000)
    @Transactional
    void expire() { jdbc.update("delete from family_notice_grant where expires_at<=?",at(clock.instant())); }

    private Contact contact(UUID actor,UUID contactId) {
        return jdbc.query("""
            select case when inviter_id=? then invitee_id else inviter_id end from family_contact
                where id=? and (inviter_id=? or invitee_id=?) and status='ACCEPTED' for update
            """,(rs,row)->new Contact(rs.getObject(1,UUID.class)),actor,contactId,actor,actor)
            .stream().findFirst().orElseThrow(FamilyNoticeService::missing);
    }
    private static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND); }
    static Timestamp at(Instant instant) { return Timestamp.from(instant); }
}
