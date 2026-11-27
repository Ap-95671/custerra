package com.nci.backend.alert.repository;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;
import com.nci.backend.alert.dto.*;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.hazard.model.SeverityLevel;
import com.nci.backend.monitoring.dto.JourneyNotice;
@Repository
public class AlertRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public AlertRepository(JdbcTemplate jdbc,ObjectMapper json) { this.jdbc=jdbc;this.json=json; }
    public NotificationPreference preferences(UUID owner) {
        return jdbc.query("select * from notification_preference where owner_id=?",(rs,row)->new NotificationPreference(rs.getBoolean("enabled"),rs.getBoolean("push_enabled"),
                Set.of(json.readValue(rs.getString("hazard_types"),com.nci.backend.hazard.model.HazardType[].class)),
                com.nci.backend.hazard.model.SeverityLevel.valueOf(rs.getString("minimum_severity")),rs.getBoolean("include_unknown")),owner).stream().findFirst().orElse(NotificationPreference.defaults());
    }
    public void preferences(UUID owner,NotificationPreference p) {
        jdbc.update("insert into notification_preference(owner_id,enabled,push_enabled,hazard_types,minimum_severity,include_unknown) values (?,?,?,?,?,?) "
                + "on conflict(owner_id) do update set enabled=excluded.enabled,push_enabled=excluded.push_enabled,hazard_types=excluded.hazard_types,minimum_severity=excluded.minimum_severity,include_unknown=excluded.include_unknown",
                owner,p.enabled(),p.pushEnabled(),json.writeValueAsString(p.hazardTypes()),p.minimumSeverity().name(),p.includeUnknown());
    }
    public record JourneyOwner(UUID owner,String name) {}
    public boolean active(UUID journey) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from monitored_journey where id=? and status='ACTIVE' and owner_id is not null)",Boolean.class,journey));
    }
    public Optional<JourneyOwner> owner(UUID journey) {
        return jdbc.query("select owner_id,name from monitored_journey where id=? and owner_id is not null",(rs,row)->new JourneyOwner(rs.getObject(1,UUID.class),rs.getString(2)),journey).stream().findFirst();
    }
    public void record(UUID owner,String journeyName,JourneyNotice notice,boolean push) {
        int inserted=jdbc.update("insert into notification_item(id,owner_id,journey_id,created_at,payload) values (?,?,?,?,?) on conflict do nothing",
                notice.id(),owner,notice.journeyId(),java.sql.Timestamp.from(notice.createdAt()),json.writeValueAsString(new AlertResponse(notice.id(),journeyName,notice,null,List.of())));
        if(inserted==1 && push) queue(owner,notice.id(),notice.createdAt());
    }
    public void recordLocation(UUID owner, AlertResponse.LocationNotice notice, boolean push) {
        var id = UUID.randomUUID();
        int inserted = jdbc.update("""
                INSERT INTO notification_item(id,owner_id,location_id,created_at,payload)
                SELECT ?,owner_id,id,?,? FROM saved_location WHERE id=? AND owner_id=?
                """, id, java.sql.Timestamp.from(notice.createdAt()),
                json.writeValueAsString(new AlertResponse(id, null, null, null, List.of(), notice)), notice.locationId(), owner);
        if (inserted == 1 && push) queue(owner, id, notice.createdAt());
    }
    private void queue(UUID owner, UUID notification, Instant createdAt) {
        jdbc.update("insert into notification_delivery(id,notification_id,subscription_id,status,next_attempt_at) "
                + "select gen_random_uuid(),?,id,'PENDING',? from push_subscription where owner_id=? on conflict do nothing",
                notification,java.sql.Timestamp.from(createdAt),owner);
    }

    public String locationPushCancellation(UUID owner, AlertResponse.LocationNotice notice, Instant now) {
        var settings = jdbc.query("""
                SELECT push_preferences, notification_hazards, notification_minimum_severity, watch_area_version
                FROM saved_location
                WHERE id=? AND owner_id=? AND notifications_opt_in AND monitoring_opt_in
                """, (row, index) -> new PlaceDeliverySettings(
                        json.readValue(row.getString(1), PlacePushPreferences.class),
                        Set.of(json.readValue(row.getString(2), HazardType[].class)),
                        SeverityLevel.valueOf(row.getString(3)), row.getLong(4)), notice.locationId(), owner)
                .stream().findFirst().orElse(null);
        if (settings == null || !Boolean.TRUE.equals(settings.push().enabled())
                || (!settings.hazards().isEmpty() && !settings.hazards().contains(notice.hazardType()))
                || settings.minimumSeverity().ordinal() > notice.severity().ordinal()) return "PREFERENCE_DISABLED";
        if (settings.areaVersion() != notice.watchAreaVersion()) return "WATCH_AREA_CHANGED";
        if (settings.push().mutedAt(now, notice.severity())) return "QUIET_HOURS";
        if (notice.eventId() == null) return null;
        var state = jdbc.query("""
                SELECT item->>'state'
                FROM saved_location_check AS checks
                CROSS JOIN LATERAL jsonb_array_elements(checks.payload->'evidence'->'items') AS item
                WHERE checks.location_id=? AND checks.checked_at>? AND item->'event'->>'source'=? AND item->'event'->>'id'=?
                ORDER BY checks.checked_at DESC, checks.id DESC LIMIT 1
                """, (row, index) -> row.getString(1), notice.locationId(), java.sql.Timestamp.from(notice.createdAt()),
                notice.source(), notice.eventId()).stream().findFirst();
        return state.filter(value -> !"CURRENT".equals(value)).isPresent() ? "WARNING_NO_LONGER_CURRENT" : null;
    }
    private record PlaceDeliverySettings(PlacePushPreferences push, Set<HazardType> hazards,
            SeverityLevel minimumSeverity, long areaVersion) {}
    private AlertResponse read(java.sql.ResultSet rs) throws java.sql.SQLException {
        var stored=json.readValue(rs.getString("payload"),AlertResponse.class);
        var read=rs.getTimestamp("read_at");
        var deliveries=jdbc.query("select status,attempts,last_error from notification_delivery where notification_id=? order by id",
                (r,row)->new AlertResponse.Delivery("WEB_PUSH",r.getString(1),r.getInt(2),r.getString(3)),stored.id());
        return new AlertResponse(stored.id(),stored.journeyName(),stored.notice(),read==null?null:read.toInstant(),deliveries,stored.locationNotice());
    }
    public List<AlertResponse> list(UUID owner,int offset) {
        return list(owner, offset, false);
    }
    public List<AlertResponse> list(UUID owner,int offset,boolean includePlaces) {
        return jdbc.query("select * from notification_item where owner_id=? and (? or location_id is null) order by created_at desc,id limit 50 offset ?",
                (rs,row)->read(rs),owner,includePlaces,offset);
    }
    public Optional<AlertResponse> find(UUID owner,UUID id) {
        return jdbc.query("select * from notification_item where id=? and owner_id=?",(rs,row)->read(rs),id,owner).stream().findFirst();
    }
    public boolean markRead(UUID owner,UUID id,Instant now) {
        return jdbc.update("update notification_item set read_at=coalesce(read_at,?) where id=? and owner_id=?",java.sql.Timestamp.from(now),id,owner)==1;
    }
}
