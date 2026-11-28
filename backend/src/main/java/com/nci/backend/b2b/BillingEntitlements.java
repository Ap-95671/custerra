package com.nci.backend.b2b;

import com.nci.backend.organization.OrganizationService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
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
public class BillingEntitlements {
    record Plan(String code,String environment,String name,int dailyLimit,int minuteLimit,Set<String> features) {}
    record UsageDay(LocalDate day,int admittedRequests) {}
    record Overview(Plan plan,String subscriptionStatus,List<UsageDay> closedUsage) {}
    record Invoice(UUID id,String environment,LocalDate start,LocalDate end,long admittedRequests) {}
    private static final Set<String> OPERATIONS=Set.of("nearby","location","route");

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final Clock clock;
    private final OrganizationService organizations;

    public BillingEntitlements(JdbcTemplate jdbc,ObjectMapper json,Clock clock,OrganizationService organizations) {
        this.jdbc=jdbc;
        this.json=json;
        this.clock=clock;
        this.organizations=organizations;
    }

    Plan plan(String livePlan,ApiClientService.Environment environment) {
        var code=environment==ApiClientService.Environment.SANDBOX ? "SANDBOX" : livePlan;
        return jdbc.query("""
            select p.code,p.environment,p.name,p.requests_per_day,p.requests_per_minute,
                   array(select f.operation from api_plan_feature f where f.plan_code=p.code and f.enabled order by f.operation)
            from api_billing_plan p where p.code=? and p.environment=?
            """,(r,n) -> new Plan(r.getString(1),r.getString(2),r.getString(3),r.getInt(4),r.getInt(5),
                Set.of((String[])r.getArray(6).getArray())),code,environment.name()).stream().findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE));
    }

    String subscription(UUID id,ApiClientService.Environment environment) {
        return jdbc.query("select status from api_subscription_state where organization_id=? and environment=?",
                (r,n) -> r.getString(1),id,environment.name()).stream().findFirst().orElse("ACTIVE");
    }

    @Transactional
    public Overview overview(UUID actor,UUID tenant,ApiClientService.Environment environment) {
        organizations.requireDeveloperAccess(actor,tenant,true);
        var account=jdbc.query("select id,plan from api_organization where workspace_id=?",
                (r,n)->new Account(r.getObject(1,UUID.class),r.getString(2)),tenant).stream().findFirst().orElse(null);
        if (account==null) return new Overview(plan("DEVELOPMENT",environment),"ACTIVE",List.of());
        // Keep the existing metering table authoritative for usage that has not been finalized.
        var rows=jdbc.query("""
            select usage_date,admitted_requests from api_billing_ledger where organization_id=? and environment=?
            order by usage_date desc limit 31
            """,(r,n)->new UsageDay(r.getObject(1,LocalDate.class),r.getInt(2)),account.id(),environment.name());
        return new Overview(plan(account.plan(),environment),subscription(account.id(),environment),rows);
    }

    @Transactional
    public void changePlan(UUID id,String next) {
        var account=account(id);
        if (account.plan().equals(next)) return;
        plan(next,ApiClientService.Environment.LIVE);
        jdbc.update("update api_organization set plan=? where id=?",next,id);
        audit(id,next,ApiClientService.Environment.LIVE,"PLAN_CHANGED",account.plan(),next);
    }

    @Transactional
    public void configure(String code,int daily,int minute,Set<String> enabled) {
        var type="SANDBOX".equals(code) ? ApiClientService.Environment.SANDBOX : ApiClientService.Environment.LIVE;
        if (enabled==null || !OPERATIONS.containsAll(enabled) || daily<1 || daily>100_000 || minute<1 || minute>1_000 || minute>daily) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (jdbc.query("select code from api_billing_plan where code=? for update",(r,n)->r.getString(1),code).isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var before=plan(code,type);
        jdbc.update("update api_billing_plan set requests_per_day=?,requests_per_minute=? where code=?",daily,minute,code);
        for (var feature:OPERATIONS) jdbc.update("update api_plan_feature set enabled=? where plan_code=? and operation=?",enabled.contains(feature),code,feature);
        audit(null,code,type,"PLAN_POLICY_CHANGED",before,plan(code,type));
    }

    @Transactional
    public void changeSubscription(UUID id,ApiClientService.Environment environment,String status) {
        if (!Set.of("ACTIVE","SUSPENDED","ENDED").contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var account=account(id);
        var before=subscription(id,environment);
        if (before.equals(status)) return;
        jdbc.update("""
            insert into api_subscription_state(organization_id,environment,status,changed_at) values (?,?,?,?)
            on conflict (organization_id,environment) do update set status=excluded.status,changed_at=excluded.changed_at
            """,id,environment.name(),status,stamp());
        audit(id,environment==ApiClientService.Environment.LIVE ? account.plan() : "SANDBOX",environment,"SUBSCRIPTION_CHANGED",before,status);
    }

    @Transactional
    public Invoice draft(UUID id,ApiClientService.Environment environment,LocalDate start,LocalDate end) {
        var today=LocalDate.now(clock.withZone(ZoneOffset.UTC));
        if (start==null || end==null || !end.isAfter(start) || end.isAfter(today)
                || start.isBefore(today.minusDays(30))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        account(id);
        String buckets=environment==ApiClientService.Environment.LIVE ? "api_usage_bucket" : "sandbox_api_usage_bucket";
        jdbc.update("""
            insert into api_billing_ledger(organization_id,environment,usage_date,admitted_requests,recorded_at)
            select organization_id,?,(window_start at time zone 'UTC')::date,requests,? from %s
            where organization_id=? and window_kind='DAY' and window_start>=? and window_start<?
            and requests>0 on conflict do nothing
            """.formatted(buckets),environment.name(),stamp(),id,
            Timestamp.from(start.atStartOfDay().toInstant(ZoneOffset.UTC)),Timestamp.from(end.atStartOfDay().toInstant(ZoneOffset.UTC)));
        jdbc.update("""
            insert into api_invoice_draft(id,organization_id,environment,period_start,period_end,admitted_requests,created_at)
            select ?,?,?,?, ?,coalesce(sum(admitted_requests),0),? from api_billing_ledger
            where organization_id=? and environment=? and usage_date>=? and usage_date<?
            on conflict (organization_id,environment,period_start,period_end) do nothing
            """,UUID.randomUUID(),id,environment.name(),start,end,stamp(),id,environment.name(),start,end);
        return jdbc.queryForObject("""
            select id,environment,period_start,period_end,admitted_requests from api_invoice_draft
            where organization_id=? and environment=? and period_start=? and period_end=?
            """,(r,n) -> new Invoice(r.getObject(1,UUID.class),r.getString(2),r.getObject(3,LocalDate.class),r.getObject(4,LocalDate.class),r.getLong(5)),
            id,environment.name(),start,end);
    }

    @org.springframework.scheduling.annotation.Scheduled(cron="0 5 0 * * *",zone="UTC")
    @Transactional
    public void closeUsageDays() {
        var today=LocalDate.now(clock.withZone(ZoneOffset.UTC));
        for (var environment : ApiClientService.Environment.values()) {
            String buckets=environment==ApiClientService.Environment.LIVE ? "api_usage_bucket" : "sandbox_api_usage_bucket";
            jdbc.update("""
                insert into api_billing_ledger(organization_id,environment,usage_date,admitted_requests,recorded_at)
                select organization_id,?,(window_start at time zone 'UTC')::date,requests,? from %s
                where window_kind='DAY' and window_start>=? and window_start<? and requests>0
                on conflict do nothing
                """.formatted(buckets),environment.name(),stamp(),
                Timestamp.from(today.minusDays(30).atStartOfDay().toInstant(ZoneOffset.UTC)),
                Timestamp.from(today.atStartOfDay().toInstant(ZoneOffset.UTC)));
        }
    }

    private record Account(UUID id,String plan) {}
    private Account account(UUID id) {
        return jdbc.query("select id,plan from api_organization where id=? for update",
                (r,n)->new Account(r.getObject(1,UUID.class),r.getString(2)),id).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
    private Timestamp stamp() { return Timestamp.from(clock.instant()); }
    private void audit(UUID id,String plan,ApiClientService.Environment environment,String action,Object before,Object after) {
        jdbc.update("insert into api_entitlement_audit values (?,?,?,?,?,?,?::jsonb,?::jsonb)",
                UUID.randomUUID(),id,plan,environment.name(),stamp(),action,json.writeValueAsString(before),json.writeValueAsString(after));
    }
}
