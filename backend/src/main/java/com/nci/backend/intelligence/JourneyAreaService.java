package com.nci.backend.intelligence;

import com.nci.backend.hazard.model.ConfidenceLevel;
import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.hazard.model.InformationType;
import com.nci.backend.hazard.model.SeverityLevel;
import com.nci.backend.monitoring.dto.JourneyNotice;
import com.nci.backend.monitoring.dto.MonitoringResponse;
import com.nci.backend.monitoring.repository.MonitoredTripRepository;
import com.nci.backend.monitoring.service.JourneyNoticeService;
import com.nci.backend.monitoring.service.JourneyProgressPolicy;
import com.nci.backend.provider.model.NormalizedHazardEvent;
import com.nci.backend.route.dto.RouteRiskResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class JourneyAreaService {
    public record SavedAreas(UUID journeyId,Instant lastAttemptAt,Integer fromSegment,
                             IntelligenceService.RouteExposure assessment,String error) {}
    public record Revision(Instant attemptedAt,String triggerType,SavedAreas evidence) {}

    private final MonitoredTripRepository journeys;
    private final JourneyProgressPolicy progress;
    private final IntelligenceService intelligence;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Clock clock;
    private final TransactionTemplate tx;
    private final JourneyNoticeService notices;

    public JourneyAreaService(MonitoredTripRepository journeys,JourneyProgressPolicy progress,IntelligenceService intelligence,
                              JdbcTemplate jdbc,ObjectMapper json,Clock clock,TransactionTemplate tx,JourneyNoticeService notices) {
        this.journeys=journeys;
        this.progress=progress;
        this.intelligence=intelligence;
        this.jdbc=jdbc;
        this.json=json;
        this.clock=clock;
        this.tx=tx;
        this.notices=notices;
    }

    public SavedAreas get(UUID id) {
        owned(id,false);
        return saved(id);
    }

    public List<Revision> history(UUID id) {
        owned(id,false);
        return jdbc.query("""
            select attempted_at,trigger_type,payload::text from journey_area_assessment_history
            where journey_id=? order by attempted_at desc,id limit 30
            """,(r,n)->new Revision(r.getTimestamp(1).toInstant(),r.getString(2),json.readValue(r.getString(3),SavedAreas.class)),id);
    }

    public SavedAreas manual(UUID id) {
        return check(owned(id,false),false);
    }

    public void monitor(UUID id) {
        journeys.findForMonitoring(id,false).filter(row -> row.status().equals("ACTIVE")).ifPresent(row -> {
            var previous=saved(id).lastAttemptAt();
            if (previous==null || previous.isBefore(clock.instant().minus(Duration.ofMinutes(5)))) check(row,true);
        });
    }

    private SavedAreas check(MonitoringResponse journey,boolean scheduled) {
        var id=journey.id();
        var began=clock.instant();
        var points=journey.route().points();
        int start=Math.min(points.size()-2, journey.status().equals("ACTIVE") ? progress.startSegment(journey.progress()) : 0);
        var result=intelligence.route(points.subList(start,points.size()));
        var matches=result.items().stream().map(item -> new IntelligenceService.RouteItem(item.event(),item.state(),
                new SpatialGeometry.RouteMatch(item.spatial().intersects(),item.spatial().lengthWithinKm(),
                        item.spatial().segmentIndices().stream().map(index -> index+start).toList(),item.spatial().method()))).toList();
        var assessment=new IntelligenceService.RouteExposure(result.assessedAt(),result.overallRisk(),result.coverageStatus(),
                matches,result.sources(),result.truncated(),result.limitations());
        return tx.execute(status -> {
            var latest=scheduled ? journeys.findForMonitoring(id,true).orElseThrow(JourneyAreaService::missing) : owned(id,true);
            var previous=saved(id);
            if (scheduled && !latest.status().equals("ACTIVE")) return previous;
            if (previous.lastAttemptAt()!=null && !previous.lastAttemptAt().isBefore(began)) return previous;
            if (scheduled && !java.util.Objects.equals(journey.progress(),latest.progress())) return previous;
            var now=clock.instant();
            var saved=result.coverageStatus().equals("UNAVAILABLE") && previous.assessment()!=null
                    ? new SavedAreas(id,now,previous.fromSegment(),previous.assessment(),"SOURCES_UNAVAILABLE_PREVIOUS_ASSESSMENT_RETAINED")
                    : new SavedAreas(id,now,start,assessment,null);
            jdbc.update("""
                insert into journey_area_evidence(journey_id,payload) values (?,?::jsonb)
                on conflict(journey_id) do update set payload=excluded.payload
                """,id,json.writeValueAsString(saved));
            jdbc.update("""
                insert into journey_area_assessment_history(journey_id,id,attempted_at,trigger_type,payload)
                values (?,?,?,?,?::jsonb)
                """,id,UUID.randomUUID(),Timestamp.from(now),scheduled ? "MONITORING" : "MANUAL",json.writeValueAsString(saved));
            jdbc.update("""
                delete from journey_area_assessment_history where journey_id=? and id in (
                  select id from journey_area_assessment_history where journey_id=?
                  order by attempted_at desc,id offset 30
                )
                """,id,id);
            if (scheduled && !result.coverageStatus().equals("UNAVAILABLE")) {
                jdbc.update("delete from journey_area_notice_seen where journey_id=? and expires_at<=?",id,Timestamp.from(now));
                for (var match:matches) shareOfficialMatch(id,journey,match,now);
            }
            return saved;
        });
    }

    private void shareOfficialMatch(UUID id,MonitoringResponse journey,IntelligenceService.RouteItem match,Instant now) {
        var event=match.event();
        if (!Set.of("NWS","SACHET").contains(event.source()) || !"OFFICIAL_WARNING".equals(event.informationType())
                || !"CURRENT".equals(event.stateAt(now)) || event.expiresAt()==null || event.issuedAt().isAfter(now)
                || event.retrievedAt().isBefore(now.minus(Duration.ofMinutes(10)))
                || !Boolean.TRUE.equals(match.spatial().intersects()) || match.spatial().segmentIndices().isEmpty()) return;
        HazardType hazard;
        try { hazard=HazardType.valueOf(event.hazardType()); }
        catch (IllegalArgumentException unsupported) { return; }
        String key=hash(event.source()+":"+event.id());
        if (jdbc.update("""
            insert into journey_area_notice_seen(journey_id,source,event_key,expires_at) values (?,?,?,?)
            on conflict do nothing
            """,id,event.source(),key,Timestamp.from(event.expiresAt()))!=1) return;
        int segment=match.spatial().segmentIndices().getFirst();
        var routeReference=journey.route().points().get(segment);
        var normalized=new NormalizedHazardEvent(key,hazard,event.title(),severity(event.severity()),InformationType.OFFICIAL_WARNING,
                routeReference.latitude(),routeReference.longitude(),null,event.issuedAt(),event.expiresAt(),event.source(),
                event.sourceUrl(),event.issuedAt(),event.updatedAt(),ConfidenceLevel.UNKNOWN,java.util.Map.of(),event.retrievedAt(),
                java.util.Map.of("locationMeaning","route segment reference"));
        notices.create(new JourneyNotice(UUID.randomUUID(),id,now,"NEW_MATCHING_OBSERVATION",
                new RouteRiskResponse.Match(normalized,0,segment),"An active official warning area intersects the checked route."));
    }

    private static SeverityLevel severity(String original) {
        return switch (original.toUpperCase(java.util.Locale.ROOT)) {
            case "EXTREME" -> SeverityLevel.CRITICAL;
            case "SEVERE" -> SeverityLevel.HIGH;
            case "MODERATE" -> SeverityLevel.MODERATE;
            case "MINOR" -> SeverityLevel.LOW;
            default -> SeverityLevel.UNKNOWN;
        };
    }

    private static String hash(String identity) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private MonitoringResponse owned(UUID id,boolean lock) {
        return journeys.find(id,lock).orElseThrow(JourneyAreaService::missing);
    }

    private SavedAreas saved(UUID id) {
        return jdbc.query("select payload::text from journey_area_evidence where journey_id=?",
                (r,n)->json.readValue(r.getString(1),SavedAreas.class),id).stream().findFirst().orElse(new SavedAreas(id,null,null,null,null));
    }

    private static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND); }
}
