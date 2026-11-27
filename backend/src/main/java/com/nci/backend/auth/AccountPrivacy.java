package com.nci.backend.auth;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.ObjectMapper;

@Service
public class AccountPrivacy {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final ObjectMapper json;

    public AccountPrivacy(JdbcTemplate jdbc, PasswordEncoder passwords, ObjectMapper json) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.json = json;
    }

    @Transactional
    public void delete(UUID owner, String password) {
        var hashes = jdbc.query("select password_hash from user_account where id=? for no key update",
                (rs, row) -> rs.getString(1), owner);
        if (hashes.isEmpty()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (password.getBytes(StandardCharsets.UTF_8).length > 72 || !passwords.matches(password, hashes.getFirst())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        jdbc.update("delete from history_snapshot where owner_id=?", owner);
        jdbc.update("delete from monitored_journey where owner_id=?", owner);
        jdbc.update("delete from saved_location where owner_id=?", owner);
        jdbc.update("delete from api_organization where owner_id=?", owner);
        jdbc.update("delete from user_account where id=?", owner);
    }

    @Transactional
    public void clearLocationHistory(UUID owner) {
        jdbc.query("select id from user_account where id=? for no key update", (rs, row) -> rs.getObject(1,UUID.class), owner);
        jdbc.update("update monitored_journey set progress=null, progress_at=null where owner_id=? and progress_at is not null", owner);
        jdbc.update("""
                delete from saved_location_check c using saved_location l
                where c.location_id=l.id and l.owner_id=?
                """, owner);
        jdbc.update("""
                with removed as (
                    delete from family_share where owner_id=? and kind='LOCATION'
                    returning id,contact_id,owner_id,kind,expires_at
                )
                insert into family_activity(id,contact_id,actor_id,action,share_id,kind,occurred_at,share_expires_at)
                select gen_random_uuid(),contact_id,owner_id,'HISTORY_CLEARED',id,kind,now(),expires_at from removed
                """, owner);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public void export(UUID owner, OutputStream output) throws IOException {
        try (var generator = json.createGenerator(output)) {
            generator.writeStartObject();
            generator.writeNumberProperty("formatVersion", 1);
            rows(generator, "account", """
                    select id, username, created_at from user_account where id=?
                    """, owner);
            rows(generator, "journeys", "select * from monitored_journey where owner_id=? order by id", owner);
            rows(generator, "journeyNotices", """
                    select n.* from journey_notice n join monitored_journey j on j.id=n.journey_id
                    where j.owner_id=? order by n.id
                    """, owner);
            rows(generator, "journeyEvidence", """
                    select r.* from journey_evidence_revision r join monitored_journey j on j.id=r.journey_id
                    where j.owner_id=? order by r.journey_id
                    """, owner);
            rows(generator, "savedSearches", "select * from history_snapshot where owner_id=? order by id", owner);
            rows(generator, "savedPlaces", "select * from saved_location where owner_id=? order by id", owner);
            rows(generator, "placeChecks", """
                    select c.* from saved_location_check c join saved_location l on l.id=c.location_id
                    where l.owner_id=? order by c.id
                    """, owner);
            rows(generator, "notificationPreferences", "select * from notification_preference where owner_id=?", owner);
            rows(generator, "inbox", "select * from notification_item where owner_id=? order by id", owner);
            rows(generator, "developerPlan", "select * from api_organization where owner_id=?", owner);
            rows(generator, "developerKeys", """
                    select c.id,c.name,c.key_suffix,c.created_at,c.expires_at,c.revoked_at,c.last_used_at,c.scopes
                    from api_client c join api_organization o on o.id=c.organization_id
                    where o.owner_id=? order by c.id
                    """, owner);
            rows(generator, "trustedContacts", """
                    select id, inviter_id, invitee_id, status, created_at, expires_at from family_contact
                    where inviter_id=? or invitee_id=?
                    order by id
                    """, owner,owner);
            rows(generator, "familySharing", """
                    select * from family_share where owner_id=? and expires_at>now() order by id
                    """, owner);
            rows(generator, "familyActivity", """
                    select a.contact_id,a.actor_id,a.action,a.share_id,a.kind,a.occurred_at,a.share_expires_at
                    from family_activity a join family_contact c on c.id=a.contact_id
                    where c.inviter_id=? or c.invitee_id=? order by a.occurred_at,a.id
                    """, owner,owner);
            rows(generator, "communityReports", """
                    select id,category,latitude,longitude,observed_at,description,status,revision,created_at,updated_at
                    from community_report where owner_id=? order by id
                    """, owner);
            rows(generator, "communityAttachments", """
                    select a.report_id,a.expires_at,encode(a.png,'base64') as png_base64
                    from community_attachment a join community_report r on r.id=a.report_id
                    where r.owner_id=? and a.expires_at>now() order by a.report_id
                    """, owner);
            rows(generator, "communityFlags", """
                    select report_id,revision,reason,created_at,resolved_at from community_abuse
                    where reporter_id=? order by report_id,revision
                    """, owner);
            rows(generator, "organizationsOwned", """
                    select id,name,created_at from workspace_organization where owner_id=? order by id
                    """, owner);
            rows(generator, "organizationMemberships", """
                    select m.organization_id,o.name,m.role,m.joined_at from organization_member m
                    join workspace_organization o on o.id=m.organization_id where m.account_id=? order by o.id
                    """, owner);
            generator.writeEndObject();
        } catch (UncheckedIOException error) {
            throw error.getCause();
        }
    }

    private void rows(JsonGenerator generator, String key, String query, UUID... owners) {
        generator.writeName(key);
        generator.writeStartArray();
        jdbc.query(connection -> {
            var statement = connection.prepareStatement("select row_to_json(t)::text from (" + query + ") t");
            statement.setFetchSize(50);
            for (int i = 0; i < owners.length; i++) statement.setObject(i + 1, owners[i]);
            return statement;
        }, rs -> {
            generator.writeRawValue(rs.getString(1));
        });
        generator.writeEndArray();
    }
}
