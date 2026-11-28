package com.nci.backend.organization;

import com.nci.backend.hazard.model.HazardType;
import com.nci.backend.intelligence.IntelligenceService;
import com.nci.backend.monitoring.repository.MonitoredTripRepository;
import com.nci.backend.route.dto.RoutePoint;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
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
public class OrganizationTravel {
    private static final int SHARES_PER_PORTFOLIO = 25;
    private static final String AUTHORIZED = """
            from organization_travel_share s
            join workspace_organization w on w.id=s.organization_id
            join monitored_journey j on j.id=s.journey_id and j.owner_id=s.owner_id
            where s.organization_id=? and s.portfolio_id=? and s.expires_at>?
              and j.status in ('PLANNED','ACTIVE','PAUSED')
              and (w.owner_id=s.owner_id or exists (select 1 from organization_member m
                   where m.organization_id=s.organization_id and m.account_id=s.owner_id))
            """;

    record Summary(Instant assessedAt,int registeredJourneys,int intersectingJourneys,int incompleteJourneys,
                   List<String> sourceCoverage,List<String> hazardTypes) {}
    record StoredSummary(Summary evidence,List<UUID> scope) {}
    record Portfolio(UUID id,String name,int cadenceHours,List<String> hazardTypes,boolean notifyInWorkspace,
                     Instant nextRunAt,Summary assessment,boolean needsReview,String lastError) {}
    record Share(UUID journeyId,Instant expiresAt) {}
    record Snapshot(int version,Instant exportedAt,Portfolio portfolio) {}
    record Lease(UUID tenant,UUID id,UUID token,List<String> hazards,List<UUID> scope) {}
    private record StoredPortfolio(UUID id,String name,int cadence,List<String> hazards,boolean notifyInWorkspace,
                                   Instant next,StoredSummary report,String error) {}

    private final JdbcTemplate jdbc;
    private final OrganizationService organizations;
    private final MonitoredTripRepository journeys;
    private final IntelligenceService intelligence;
    private final ObjectMapper json;
    private final Clock clock;

    public OrganizationTravel(JdbcTemplate jdbc,OrganizationService organizations,MonitoredTripRepository journeys,
                              IntelligenceService intelligence,ObjectMapper json,Clock clock) {
        this.jdbc=jdbc;
        this.organizations=organizations;
        this.journeys=journeys;
        this.intelligence=intelligence;
        this.json=json;
        this.clock=clock;
    }

    @Transactional
    public List<Portfolio> list(UUID actor,UUID tenant) {
        organizations.requireTravelAccess(actor,tenant,true,false);
        return jdbc.query("""
            select id,name,cadence_hours,hazards,notify_in_workspace,next_run_at,assessment::text,last_error
            from organization_travel_portfolio where organization_id=? order by name,id limit 25
            """,this::portfolio,tenant).stream().map(row -> view(tenant,row)).toList();
    }

    @Transactional
    public Portfolio create(UUID actor,UUID tenant,String name) {
        organizations.requireTravelAccess(actor,tenant,true,true);
        if (name==null || name.strip().length()<3 || name.strip().length()>100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if (jdbc.queryForObject("select count(*) from organization_travel_portfolio where organization_id=?",Integer.class,tenant)>=25) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        var id=UUID.randomUUID();
        jdbc.update("insert into organization_travel_portfolio(organization_id,id,name,created_at) values (?,?,?,?)",
                tenant,id,name.strip(),stamp(clock.instant()));
        organizations.recordTravelChange(actor,tenant,"TRAVEL_PORTFOLIO_CREATED",id);
        return view(tenant,required(tenant,id));
    }

    @Transactional
    public void configure(UUID actor,UUID tenant,UUID id,int cadence,Set<HazardType> hazards,boolean notify) {
        organizations.requireTravelAccess(actor,tenant,true,true);
        if (!Set.of(0,6,12,24).contains(cadence) || hazards==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var names=hazards.stream().map(Enum::name).sorted().toList();
        var changed=jdbc.update("""
            update organization_travel_portfolio set cadence_hours=?,hazards=coalesce(string_to_array(nullif(?,''),','),'{}'),
              notify_in_workspace=?,next_run_at=?,assessment=null,lease_id=null,lease_until=null,last_error=null
            where organization_id=? and id=?
            """,
            cadence,String.join(",",names),notify,cadence==0 ? null : stamp(clock.instant()),tenant,id);
        if (changed!=1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        organizations.recordTravelChange(actor,tenant,"TRAVEL_POLICY_CHANGED",id);
    }

    @Transactional
    public void queue(UUID actor,UUID tenant,UUID id) {
        organizations.requireTravelAccess(actor,tenant,true,true);
        var now=clock.instant();
        int changed=jdbc.update("""
            update organization_travel_portfolio set next_run_at=?,last_error=null
            where organization_id=? and id=? and (lease_id is null or lease_until<=?)
            """,stamp(now),tenant,id,stamp(now));
        if (changed!=1) {
            required(tenant,id);
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        organizations.recordTravelChange(actor,tenant,"TRAVEL_ASSESSMENT_QUEUED",id);
    }

    @Transactional
    public List<Share> shares(UUID actor,UUID tenant,UUID id) {
        organizations.requireTravelAccess(actor,tenant,true,false);
        required(tenant,id);
        return jdbc.query("""
            select journey_id,expires_at from organization_travel_share where organization_id=? and portfolio_id=?
             and owner_id=? and expires_at>? order by expires_at,journey_id
            """,(rs,n) -> new Share(rs.getObject(1,UUID.class),rs.getTimestamp(2).toInstant()),tenant,id,actor,stamp(clock.instant()));
    }

    @Transactional
    public void share(UUID actor,UUID tenant,UUID id,UUID journey,Instant expiresAt) {
        organizations.requireTravelAccess(actor,tenant,true,false);
        var now=clock.instant();
        if (expiresAt==null || !expiresAt.isAfter(now) || expiresAt.isAfter(now.plus(Duration.ofDays(30)))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        required(tenant,id);
        jdbc.update("delete from organization_travel_share where organization_id=? and portfolio_id=? and expires_at<=?",tenant,id,stamp(now));
        if (jdbc.queryForObject("select count(*) from organization_travel_share where organization_id=? and portfolio_id=? and journey_id<>?",
                Integer.class,tenant,id,journey)>=SHARES_PER_PORTFOLIO) throw new ResponseStatusException(HttpStatus.CONFLICT);
        var updated=jdbc.update("""
            insert into organization_travel_share(organization_id,portfolio_id,journey_id,owner_id,consented_at,expires_at)
            select ?,?,id,owner_id,?,? from monitored_journey where id=? and owner_id=? and status in ('ACTIVE','PLANNED','PAUSED')
            on conflict (organization_id,portfolio_id,journey_id) do update set
            consented_at=excluded.consented_at,expires_at=excluded.expires_at
            where organization_travel_share.owner_id=excluded.owner_id
            """,tenant,id,stamp(now),stamp(expiresAt),journey,actor);
        if (updated!=1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        organizations.recordTravelChange(actor,tenant,"TRAVEL_CONSENT_GRANTED",id);
    }

    @Transactional
    public void revoke(UUID actor,UUID tenant,UUID id,UUID journey) {
        organizations.requireTravelAccess(actor,tenant,true,false);
        required(tenant,id);
        int removed=jdbc.update("delete from organization_travel_share where organization_id=? and portfolio_id=? and journey_id=? and owner_id=?",
                tenant,id,journey,actor);
        if (removed!=1) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        // Once revoked, a later grant must always be assessed afresh.
        jdbc.update("update organization_travel_portfolio set assessment=null,lease_id=null,lease_until=null where organization_id=? and id=?",tenant,id);
        organizations.recordTravelChange(actor,tenant,"TRAVEL_CONSENT_REVOKED",id);
    }

    @Transactional
    public Snapshot export(UUID actor,UUID tenant,UUID id) {
        organizations.requireTravelAccess(actor,tenant,true,true);
        return new Snapshot(1,clock.instant(),view(tenant,required(tenant,id)));
    }

    @Transactional
    public Lease claim() {
        var now=clock.instant();
        return jdbc.query("""
            select organization_id,id,hazards from organization_travel_portfolio
            where next_run_at<=? and (lease_until is null or lease_until<=?)
            order by next_run_at,organization_id,id limit 1 for update skip locked
            """,(rs,n) -> new Lease(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),UUID.randomUUID(),
                List.of((String[]) rs.getArray(3).getArray()),List.of()),stamp(now),stamp(now)).stream().findFirst().map(lease -> {
            jdbc.update("update organization_travel_portfolio set lease_id=?,lease_until=? where organization_id=? and id=?",
                    lease.token(),stamp(now.plusSeconds(180)),lease.tenant(),lease.id());
            return new Lease(lease.tenant(),lease.id(),lease.token(),lease.hazards(),scope(lease.tenant(),lease.id()));
        }).orElse(null);
    }

    Summary evaluate(Lease job) {
        var inputs=new ArrayList<List<RoutePoint>>();
        int incomplete=0, matched=0;
        var sourceCoverage=new java.util.TreeSet<String>();
        for (var journey : job.scope()) {
            var row=journeys.findForMonitoring(journey,false);
            if (row.isPresent()) inputs.add(row.get().route().points());
            else incomplete++;
        }
        var sources=inputs.isEmpty() ? List.<com.nci.backend.intelligence.IntelligenceFeed.Snapshot>of() : intelligence.snapshots();
        for (var points : inputs) {
            var result=intelligence.route(points,sources);
            if (!result.coverageStatus().equals("COMPLETE") || result.truncated()) incomplete++;
            for (var source : result.sources()) sourceCoverage.add(source.source()+": "+source.coverageStatus());
            if (result.items().stream().anyMatch(item -> Boolean.TRUE.equals(item.spatial().intersects())
                    && (job.hazards().isEmpty() || job.hazards().contains(item.event().hazardType())))) matched++;
        }
        return new Summary(clock.instant(),job.scope().size(),matched,incomplete,List.copyOf(sourceCoverage),job.hazards());
    }

    @Transactional
    public void finish(Lease job,Summary summary) {
        var now=clock.instant();
        var cadence=jdbc.query("""
            select cadence_hours from organization_travel_portfolio where organization_id=? and id=?
              and lease_id=? and lease_until>? for update
            """,(rs,n) -> rs.getInt(1),job.tenant(),job.id(),job.token(),stamp(now)).stream().findFirst();
        if (cadence.isEmpty()) return;
        var scope=scope(job.tenant(),job.id());
        var report=summary!=null && job.scope().equals(scope) ? json.writeValueAsString(new StoredSummary(summary,scope)) : null;
        Instant next=cadence.get()==0 ? null : now.plus(Duration.ofHours(cadence.get()));
        jdbc.update("""
            update organization_travel_portfolio set lease_id=null,lease_until=null,next_run_at=?,assessment=?::jsonb,last_error=?
            where organization_id=? and id=? and lease_id=?
            """,next==null ? null : stamp(next),report,report==null ? "ASSESSMENT_UNAVAILABLE" : null,job.tenant(),job.id(),job.token());
    }

    @Transactional
    public void purge() {
        jdbc.update("delete from organization_travel_share where expires_at<=?",stamp(clock.instant()));
        jdbc.update("""
            update organization_travel_portfolio set assessment=null
            where (assessment->'evidence'->>'assessedAt')::timestamptz<?
            """,stamp(clock.instant().minus(Duration.ofDays(30))));
    }

    private StoredPortfolio required(UUID tenant,UUID id) {
        return jdbc.query("""
            select id,name,cadence_hours,hazards,notify_in_workspace,next_run_at,assessment::text,last_error
            from organization_travel_portfolio where organization_id=? and id=?
            """,this::portfolio,tenant,id).stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private StoredPortfolio portfolio(java.sql.ResultSet rs,int row) throws java.sql.SQLException {
        var next=rs.getTimestamp(6);
        var raw=rs.getString(7);
        return new StoredPortfolio(rs.getObject(1,UUID.class),rs.getString(2),rs.getInt(3),List.of((String[]) rs.getArray(4).getArray()),
                rs.getBoolean(5),next==null ? null : next.toInstant(),raw==null ? null : json.readValue(raw,StoredSummary.class),rs.getString(8));
    }

    private Portfolio view(UUID tenant,StoredPortfolio row) {
        Summary evidence=row.report()!=null && row.report().scope().equals(scope(tenant,row.id())) ? row.report().evidence() : null;
        return new Portfolio(row.id(),row.name(),row.cadence(),row.hazards(),row.notifyInWorkspace(),row.next(),evidence,
                row.notifyInWorkspace() && evidence!=null && evidence.intersectingJourneys()>0,row.error());
    }

    private List<UUID> scope(UUID tenant,UUID id) {
        return jdbc.query("select s.journey_id "+AUTHORIZED+" order by s.journey_id",
                (rs,n) -> rs.getObject(1,UUID.class),tenant,id,stamp(clock.instant()));
    }

    private static Timestamp stamp(Instant at) { return Timestamp.from(at); }
}
