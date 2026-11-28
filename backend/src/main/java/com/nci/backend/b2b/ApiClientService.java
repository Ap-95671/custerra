package com.nci.backend.b2b;
import com.nci.backend.organization.OrganizationService;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.security.*;
import java.nio.charset.StandardCharsets;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
@Service
public class ApiClientService {
    public enum Environment {
        LIVE("api_client","api_usage_bucket","api_usage_record","cst_"),
        SANDBOX("sandbox_api_client","sandbox_api_usage_bucket","sandbox_api_usage_record","cst_sbx_");
        private final String clients,buckets,records,prefix;
        Environment(String clients,String buckets,String records,String prefix) {
            this.clients=clients;this.buckets=buckets;this.records=records;this.prefix=prefix;
        }
    }
    public record Client(UUID id,String name,String suffix,Instant createdAt,Instant expiresAt,Instant revokedAt,Instant lastUsedAt,Set<String> scopes) {}
    public record Issued(UUID id,String apiKey,Instant expiresAt) { @Override public String toString(){return "Issued[id="+id+",apiKey=redacted]";} }
    public record Admission(UUID requestId,UUID clientId,UUID organizationId,Environment environment) {}
    public static class QuotaExceeded extends ResponseStatusException {
        public final long retrySeconds;
        public QuotaExceeded(long retrySeconds){super(HttpStatus.TOO_MANY_REQUESTS);this.retrySeconds=retrySeconds;}
    }
    public record Usage(UUID organizationId,String plan,int dailyLimit,int minuteLimit,int requestsToday) {}
    public record RequestUsage(UUID id,Instant admittedAt,String operation,Integer status,Long durationMs,String keySuffix) {}
    private final JdbcTemplate jdbc;private final Clock clock;private final SecureRandom random=new SecureRandom();
    private final OrganizationService workspaces;
    private final BillingEntitlements billing;
    public ApiClientService(JdbcTemplate jdbc,Clock clock,OrganizationService workspaces,BillingEntitlements billing){this.jdbc=jdbc;this.clock=clock;this.workspaces=workspaces;this.billing=billing;}
    private java.sql.Timestamp stamp(Instant value){return java.sql.Timestamp.from(value);}
    private Instant instant(java.sql.ResultSet rs,String name)throws java.sql.SQLException{var value=rs.getTimestamp(name);return value==null?null:value.toInstant();}
    private String hash(String key){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8)));}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
    private UUID organization(UUID owner){
        jdbc.queryForObject("select id from user_account where id=? for update",UUID.class,owner);
        jdbc.update("insert into api_organization(id,owner_id,created_at) values (?,?,?) on conflict(owner_id) do nothing",UUID.randomUUID(),owner,stamp(clock.instant()));
        return jdbc.queryForObject("select id from api_organization where owner_id=?",UUID.class,owner);
    }
    private static final Set<String> SCOPES=Set.of("nearby","location","route");
    @Transactional public Issued create(UUID owner,String name){return create(owner,name,null);}
    @Transactional public Issued create(UUID owner,String name,Set<String> scopes){
        var rights=granted(scopes);
        return issue(organization(owner),name,rights,null,Environment.LIVE);
    }
    private Set<String> granted(Set<String> scopes) {
        var granted=scopes==null?SCOPES:scopes;
        if(granted.isEmpty() || !SCOPES.containsAll(granted))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return granted;
    }
    private Issued issue(UUID organization,String name,Set<String> scopes,UUID issuer,Environment environment){
        var now=clock.instant();
        if(jdbc.queryForObject("select count(*) from "+environment.clients+" where organization_id=? and revoked_at is null and expires_at>?",Integer.class,organization,stamp(now))>=5)throw new ResponseStatusException(HttpStatus.CONFLICT);
        byte[] bytes=new byte[32];random.nextBytes(bytes);String key=environment.prefix+Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);UUID id=UUID.randomUUID();Instant expires=now.plus(90,ChronoUnit.DAYS);
        jdbc.update("insert into "+environment.clients+"(id,organization_id,name,key_hash,key_suffix,created_at,expires_at,scopes,issued_by) values (?,?,?,?,?,?,?,?,?)",id,organization,name,hash(key),key.substring(key.length()-8),stamp(now),stamp(expires),String.join(",",new TreeSet<>(scopes)),issuer);
        return new Issued(id,key,expires);
    }
    public List<Client> list(UUID owner){return list("owner_id",owner,Environment.LIVE);}
    private List<Client> list(String ownerColumn, UUID owner,Environment environment){return jdbc.query("select c.* from "+environment.clients+" c join api_organization o on c.organization_id=o.id where o."+ownerColumn+"=? order by c.created_at desc,c.id limit 100",(r,n)->new Client(r.getObject("id",UUID.class),r.getString("name"),r.getString("key_suffix"),instant(r,"created_at"),instant(r,"expires_at"),instant(r,"revoked_at"),instant(r,"last_used_at"),Set.of(r.getString("scopes").split(","))),owner);}
    @Transactional public void revoke(UUID owner,UUID id){
        if(jdbc.update("update api_client c set revoked_at=coalesce(revoked_at,?) from api_organization o where c.organization_id=o.id and o.owner_id=? and c.id=?",stamp(clock.instant()),owner,id)!=1)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    @Transactional public Issued rotate(UUID owner,UUID id){
        return rotateClient(organization(owner),id,null,Environment.LIVE);
    }
    private Issued rotateClient(UUID org,UUID id,UUID issuer,Environment environment){
        var names=jdbc.query("select name,scopes from "+environment.clients+" where id=? and organization_id=? and revoked_at is null for update",(r,n)->Map.entry(r.getString(1),Set.of(r.getString(2).split(","))),id,org);
        if(names.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        revokeClient(org,id,environment);return issue(org,names.getFirst().getKey(),names.getFirst().getValue(),issuer,environment);
    }

    private boolean revokeClient(UUID organization,UUID id,Environment environment) {
        var states = jdbc.query("select revoked_at from "+environment.clients+" where organization_id=? and id=? for update",
            (r,n) -> r.getTimestamp(1) != null, organization,id);
        if (states.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return !states.getFirst() && jdbc.update("update "+environment.clients+" set revoked_at=? where id=? and organization_id=?",
            stamp(clock.instant()),id,organization) == 1;
    }

    private UUID workspacePlan(UUID tenant, boolean create) {
        if (create) jdbc.update("insert into api_organization(id,workspace_id,created_at) values (?,?,?) on conflict(workspace_id) do nothing",
            UUID.randomUUID(),tenant,stamp(clock.instant()));
        return jdbc.query("select id from api_organization where workspace_id=? for update",(r,n)->r.getObject(1,UUID.class),tenant)
            .stream().findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Transactional public Issued createForWorkspace(UUID actor,UUID tenant,String name,Set<String> scopes,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        var issued=issue(workspacePlan(tenant,true),name,granted(scopes),actor,environment);
        workspaces.recordDeveloperChange(actor,tenant,auditName(environment,"CREATED"),issued.id());
        return issued;
    }

    @Transactional public Issued rotateForWorkspace(UUID actor,UUID tenant,UUID id,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        var issued=rotateClient(workspacePlan(tenant,false),id,actor,environment);
        workspaces.recordDeveloperChange(actor,tenant,auditName(environment,"REVOKED"),id);
        workspaces.recordDeveloperChange(actor,tenant,auditName(environment,"ROTATED"),issued.id());
        return issued;
    }

    @Transactional public void revokeForWorkspace(UUID actor,UUID tenant,UUID id,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        if (revokeClient(workspacePlan(tenant,false),id,environment)) workspaces.recordDeveloperChange(actor,tenant,auditName(environment,"REVOKED"),id);
    }

    @Transactional public List<Client> listForWorkspace(UUID actor,UUID tenant,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        return list("workspace_id",tenant,environment);
    }
    private String auditName(Environment environment,String action) { return (environment==Environment.LIVE?"API_KEY_":"SANDBOX_KEY_")+action; }
    private int count(UUID org,Instant start,String kind,Environment environment){return jdbc.queryForObject("select coalesce(sum(requests),0) from "+environment.buckets+" where organization_id=? and window_start=? and window_kind=?",Integer.class,org,stamp(start),kind);}
    private void increment(UUID org,Instant start,String kind,Environment environment){jdbc.update("insert into "+environment.buckets+" as b (organization_id,window_start,window_kind,requests) values (?,?,?,1) on conflict(organization_id,window_start,window_kind) do update set requests=b.requests+1",org,stamp(start),kind);}
    @Transactional public Admission admit(String key,String endpoint){return admit(key,endpoint,Environment.LIVE);}
    @Transactional public Admission admit(String key,String endpoint,Environment environment){
        if(key==null||!key.matches(environment.prefix+"[A-Za-z0-9_-]{43}"))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var now=clock.instant();
        // Lock the shared organization before reserving either quota: multiple keys cannot bypass it.
        var rows=jdbc.query("""
            select c.id,c.organization_id,o.plan,c.scopes from %s c join api_organization o on o.id=c.organization_id
            where c.key_hash=? and c.revoked_at is null and c.expires_at>? and
              (o.workspace_id is null or exists (
                select 1 from workspace_organization w where w.id=o.workspace_id and (w.owner_id=c.issued_by or exists (
                  select 1 from organization_member m where m.organization_id=w.id and m.account_id=c.issued_by and m.role='ADMIN'
                ))
              )) for update of o,c
            """.formatted(environment.clients),
            (r,n)->new Object[]{r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getString(3),r.getString(4)},hash(key),stamp(now));
        if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        var row=rows.getFirst();UUID id=(UUID)row[0],org=(UUID)row[1];String plan=(String)row[2];
        if(!Set.of(((String)row[3]).split(",")).contains(endpoint))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var entitlement=billing.plan(plan,environment);
        if (!billing.subscription(org,environment).equals("ACTIVE") || !entitlement.features().contains(endpoint)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        var day=now.truncatedTo(ChronoUnit.DAYS);var minute=now.truncatedTo(ChronoUnit.MINUTES);
        if(count(org,day,"DAY",environment)>=entitlement.dailyLimit())throw new QuotaExceeded(Math.max(1,Duration.between(now,day.plus(1,ChronoUnit.DAYS)).toSeconds()+1));
        if(count(org,minute,"MINUTE",environment)>=entitlement.minuteLimit())throw new QuotaExceeded(Math.max(1,Duration.between(now,minute.plusSeconds(60)).toSeconds()+1));
        increment(org,day,"DAY",environment);increment(org,minute,"MINUTE",environment);
        UUID request=UUID.randomUUID();jdbc.update("insert into "+environment.records+"(id,client_id,started_at,endpoint) values (?,?,?,?)",request,id,stamp(now),endpoint);
        jdbc.update("update "+environment.clients+" set last_used_at=? where id=?",stamp(now),id);
        return new Admission(request,id,org,environment);
    }
    public void finish(Admission request,int status,long millis){jdbc.update("update "+request.environment().records+" set status=?,duration_ms=? where id=?",status,millis,request.requestId());}
    public Usage usage(UUID owner){
        return usage("owner_id",owner,null,Environment.LIVE);
    }
    @Transactional public Usage usageForWorkspace(UUID actor,UUID tenant) { return usageForWorkspace(actor,tenant,Environment.LIVE); }
    @Transactional public Usage usageForWorkspace(UUID actor,UUID tenant,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        return usage("workspace_id",tenant,tenant,environment);
    }
    private Usage usage(String ownerColumn,UUID owner,UUID workspace,Environment environment){
        var rows=jdbc.query("select id,plan from api_organization where "+ownerColumn+"=?",(r,n)->Map.entry(r.getObject(1,UUID.class),r.getString(2)),owner);
        String plan=environment==Environment.SANDBOX?"SANDBOX":rows.isEmpty()?"DEVELOPMENT":rows.getFirst().getValue();
        var entitlement=billing.plan(plan,environment);
        int daily=entitlement.dailyLimit(),minute=entitlement.minuteLimit();
        if(rows.isEmpty())return new Usage(workspace,plan,daily,minute,0);
        var org=rows.getFirst();return new Usage(workspace==null?org.getKey():workspace,plan,daily,minute,count(org.getKey(),clock.instant().truncatedTo(ChronoUnit.DAYS),"DAY",environment));
    }

    @Transactional public List<RequestUsage> history(UUID actor,UUID tenant,Environment environment) {
        workspaces.requireDeveloperAccess(actor,tenant,true);
        return jdbc.query("""
            select r.id,r.started_at,r.endpoint,r.status,r.duration_ms,c.key_suffix
            from %s r join %s c on r.client_id=c.id join api_organization o on c.organization_id=o.id
            where o.workspace_id=? and r.started_at>?
            order by r.started_at desc,r.id limit 100
            """.formatted(environment.records,environment.clients),(rs,row)->new RequestUsage(
                rs.getObject(1,UUID.class),instant(rs,"started_at"),rs.getString(3),rs.getObject(4,Integer.class),
                rs.getObject(5,Long.class),rs.getString(6)),tenant,stamp(clock.instant().minus(Duration.ofDays(30))));
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay=3_600_000,initialDelay=300_000)
    @Transactional public void pruneSandboxHistory() {
        var cutoff=stamp(clock.instant().minus(Duration.ofDays(30)));
        jdbc.update("delete from sandbox_api_usage_record where started_at<?",cutoff);
        jdbc.update("delete from sandbox_api_usage_bucket where window_start<?",cutoff);
    }
    public void plan(UUID org,String plan){billing.changePlan(org,plan);}
}
