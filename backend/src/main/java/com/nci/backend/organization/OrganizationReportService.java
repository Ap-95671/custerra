package com.nci.backend.organization;

import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.intelligence.IntelligenceService;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
class OrganizationReportService {
    record Schedule(int cadenceHours, Instant nextRunAt, List<String> hazardTypes) {}
    record Entry(UUID id, String status, String trigger, Instant receivedAt, Instant finishedAt) {}
    record Overview(Schedule schedule, List<Entry> reports) {}
    record Source(String source, String coverage, Instant retrievedAt, List<String> limitations) {}
    record Match(String title, String source, String sourceUrl, String hazard, String evidenceType, String state, Instant updatedAt) {}
    record Result(UUID assetId, String name, double radiusKm, String coverage, int matchedRecords, List<Match> examples) {}
    record Report(int version, UUID id, Instant assessedAt, List<String> hazardTypes, List<Source> sources, List<Result> assets) {}
    record Job(UUID id, UUID tenant, UUID lease, List<String> hazards, List<OrganizationService.Asset> assets) {}

    private final JdbcTemplate jdbc;
    private final OrganizationService organizations;
    private final Clock clock;
    private final ObjectMapper json;

    OrganizationReportService(JdbcTemplate jdbc, OrganizationService organizations, Clock clock, ObjectMapper json) {
        this.jdbc = jdbc;
        this.organizations = organizations;
        this.clock = clock;
        this.json = json;
    }

    @Transactional(readOnly=true)
    Overview overview(UUID actor, UUID tenant) {
        organizations.requireDeveloperAccess(actor,tenant,false);
        var rows = jdbc.query("""
            select id,status,trigger_type,received_at,finished_at from organization_asset_report
            where organization_id=? order by received_at desc,id limit 30
            """, (rs,row) -> new Entry(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),
            instant(rs.getTimestamp(4)),instant(rs.getTimestamp(5))),tenant);
        return new Overview(schedule(tenant),rows);
    }

    @Transactional
    void configure(UUID actor, UUID tenant, int cadence, Set<HazardType> hazards) {
        organizations.requireDeveloperAccess(actor,tenant,true);
        if (!Set.of(0,6,12,24).contains(cadence)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var next = cadence==0 ? null : stamp(clock.instant().plus(Duration.ofHours(cadence)));
        jdbc.update("""
            insert into organization_report_schedule(organization_id,cadence_hours,next_run_at,hazard_types)
            values (?,?,?,string_to_array(?,','))
            on conflict (organization_id) do update set cadence_hours=excluded.cadence_hours,
                next_run_at=excluded.next_run_at,hazard_types=excluded.hazard_types
            """,tenant,cadence,next,String.join(",",hazards.stream().map(Enum::name).sorted().toList()));
        organizations.recordDeveloperChange(actor,tenant,"REPORT_SCHEDULE_SET",tenant);
    }

    @Transactional
    UUID enqueue(UUID actor, UUID tenant) {
        organizations.requireDeveloperAccess(actor,tenant,true);
        var existing = active(tenant);
        if (existing != null) return existing;
        Instant now = clock.instant();
        int recent = jdbc.queryForObject("""
            select count(*)::int from organization_asset_report where organization_id=? and received_at>?
            """,Integer.class,tenant,stamp(now.minus(Duration.ofHours(1))));
        if (recent>=2) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        UUID id = insert(tenant,now,schedule(tenant).hazardTypes(),"ON_DEMAND");
        organizations.recordDeveloperChange(actor,tenant,"REPORT_REQUESTED",id);
        return id;
    }

    @Transactional(readOnly=true)
    Report download(UUID actor, UUID tenant, UUID report) {
        organizations.requireDeveloperAccess(actor,tenant,false);
        return jdbc.query("""
            select report from organization_asset_report where id=? and organization_id=? and status='READY'
            """,(rs,row) -> json.readValue(rs.getString(1),Report.class),report,tenant).stream().findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Transactional
    void scheduleDue() {
        var now = clock.instant();
        var tenants = jdbc.query("""
            select o.id from organization_report_schedule s join workspace_organization o on o.id=s.organization_id
            where s.next_run_at<=? order by s.next_run_at,o.id limit 4 for no key update of o skip locked
            """,(rs,row) -> rs.getObject(1,UUID.class),stamp(now));
        for (var tenant : tenants) {
            var schedule = schedule(tenant);
            if (schedule.nextRunAt()==null || schedule.nextRunAt().isAfter(now)) continue;
            if (active(tenant)==null) insert(tenant,now,schedule.hazardTypes(),"SCHEDULED");
            jdbc.update("update organization_report_schedule set next_run_at=? where organization_id=?",
                stamp(now.plus(Duration.ofHours(schedule.cadenceHours()))),tenant);
        }
    }

    @Transactional
    Job claim() {
        var now = clock.instant();
        jdbc.update("""
            update organization_asset_report set status='FAILED',lease_id=null,lease_until=null,finished_at=?
            where status='RUNNING' and lease_until<=? and attempts=3
            """,stamp(now),stamp(now));
        var candidate = jdbc.query("""
            select id,organization_id,hazard_types from organization_asset_report
            where status='QUEUED' or (status='RUNNING' and lease_until<=? and attempts<3)
            order by received_at,id limit 1 for update skip locked
            """,(rs,row) -> new Job(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),UUID.randomUUID(),
            strings(rs.getArray(3)),List.of()),stamp(now)).stream().findFirst().orElse(null);
        if (candidate==null) return null;
        jdbc.update("update organization_asset_report set status='RUNNING',lease_id=?,lease_until=?,attempts=attempts+1 where id=?",
            candidate.lease(),stamp(now.plus(Duration.ofMinutes(5))),candidate.id());
        return new Job(candidate.id(),candidate.tenant(),candidate.lease(),candidate.hazards(),organizations.assets(candidate.tenant()));
    }

    @Transactional
    void finish(Job job, Report report) {
        boolean tenantExists = !jdbc.query("select id from workspace_organization where id=? for no key update",
            (rs,row) -> rs.getObject(1,UUID.class),job.tenant()).isEmpty();
        if (!tenantExists) return;
        String result = report!=null && organizations.assets(job.tenant()).equals(job.assets()) ? json.writeValueAsString(report) : null;
        jdbc.update("""
            update organization_asset_report set status=?,finished_at=?,lease_id=null,lease_until=null,report=?
            where id=? and organization_id=? and lease_id=? and lease_until>?
            """,result==null?"FAILED":"READY",stamp(clock.instant()),result,job.id(),job.tenant(),job.lease(),stamp(clock.instant()));
    }

    @Transactional
    void purge() {
        jdbc.update("""
            delete from organization_asset_report where finished_at<? or (finished_at is not null and exists (
                select 1 from lateral (select 1 from organization_asset_report r where r.organization_id=organization_asset_report.organization_id
                    and (r.received_at,r.id)>(organization_asset_report.received_at,organization_asset_report.id) offset 29 limit 1) newer
            ))
            """,stamp(clock.instant().minus(Duration.ofDays(30))));
    }

    Report assess(Job job, IntelligenceService intelligence) {
        var snapshots = job.assets().isEmpty() ? List.<com.nci.backend.intelligence.IntelligenceFeed.Snapshot>of() : intelligence.snapshots();
        var sources = snapshots.stream().map(source -> new Source(source.source(),source.coverageStatus(),source.retrievedAt(),source.limitations())).toList();
        var results = job.assets().stream().map(asset -> {
            var assessment = intelligence.nearby(snapshots,asset.latitude(),asset.longitude(),asset.radiusKm(),7);
            var matches = assessment.items().stream().filter(item -> job.hazards().isEmpty() || job.hazards().contains(item.event().hazardType())).toList();
            var examples = matches.stream().limit(5).map(item -> {
                var event = item.event();
                return new Match(event.title(),event.source(),event.sourceUrl(),event.hazardType(),event.informationType(),item.state(),event.updatedAt());
            }).toList();
            return new Result(asset.id(),asset.name(),asset.radiusKm(),assessment.coverageStatus(),matches.size(),examples);
        }).toList();
        return new Report(1,job.id(),clock.instant(),job.hazards(),sources,results);
    }

    private Schedule schedule(UUID tenant) {
        return jdbc.query("""
            select cadence_hours,next_run_at,hazard_types from organization_report_schedule where organization_id=?
            """,(rs,row) -> new Schedule(rs.getInt(1),instant(rs.getTimestamp(2)),strings(rs.getArray(3))),tenant)
            .stream().findFirst().orElse(new Schedule(0,null,List.of()));
    }

    private UUID active(UUID tenant) {
        return jdbc.query("select id from organization_asset_report where organization_id=? and status in ('QUEUED','RUNNING')",
            (rs,row) -> rs.getObject(1,UUID.class),tenant).stream().findFirst().orElse(null);
    }

    private UUID insert(UUID tenant, Instant time, List<String> hazards, String source) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            insert into organization_asset_report(id,organization_id,received_at,status,trigger_type,hazard_types)
            values (?,?,?,'QUEUED',?,string_to_array(?,','))
            """,id,tenant,stamp(time),source,String.join(",",hazards));
        return id;
    }

    private static List<String> strings(java.sql.Array array) throws SQLException {
        try { return List.copyOf(Arrays.asList((String[])array.getArray())); }
        finally { array.free(); }
    }
    private static Instant instant(Timestamp time) { return time==null ? null : time.toInstant(); }
    private static Timestamp stamp(Instant time) { return Timestamp.from(time); }
}
