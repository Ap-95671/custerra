package com.nci.backend.organization;

import com.nci.backend.webhook.WebhookOutbox;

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

@Service
public class OrganizationService {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final WebhookOutbox webhooks;

    public OrganizationService(JdbcTemplate jdbc, Clock clock, WebhookOutbox webhooks) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.webhooks = webhooks;
    }

    enum Role { OWNER, ADMIN, ANALYST, VIEWER }
    enum Decision { ACCEPT, DECLINE, CANCEL }
    record Org(UUID id, String name, Role role) {}
    record Member(UUID id, String username, Role role, boolean self) {}
    record Invitation(UUID id, String organization, String username, Role role, Instant expiresAt) {}
    record Asset(UUID id, String name, double latitude, double longitude, double radiusKm, Instant createdAt) {}
    record Audit(String action, String actor, Instant occurredAt) {}
    record Export(int version, String organization, Instant exportedAt, List<Asset> assets) {}
    record Overview(Org organization,List<Member> members,List<Asset> assets,List<Invitation> invitations) {}
    private record InviteTarget(UUID id, UUID tenant, UUID invitee, Role role, Instant expires) {}

    @Transactional(readOnly=true)
    public List<Org> list(UUID owner) {
        return jdbc.query("""
                select o.id,o.name,case when o.owner_id=? then 'OWNER' else m.role end
                from workspace_organization o left join organization_member m on m.organization_id=o.id and m.account_id=?
                where o.owner_id=? or m.account_id=? order by o.name,o.id limit 100
                """, OrganizationService::org,owner,owner,owner,owner);
    }

    @Transactional
    public Org create(UUID actor, String name) {
        one("select id from user_account where id=? for no key update",(rs,row) -> id(rs,1),actor);
        Integer count = jdbc.queryForObject("select count(*)::int from workspace_organization where owner_id=?",Integer.class,actor);
        if (count != null && count >= 10) throw conflict();
        var id = UUID.randomUUID();
        jdbc.update("insert into workspace_organization values (?,?,?,?)",id,actor,name.strip(),stamp(clock.instant()));
        audit(id,actor,"CREATED",id);
        return new Org(id,name.strip(),Role.OWNER);
    }

    @Transactional(readOnly=true)
    public Overview overview(UUID actor, UUID tenant) {
        var org = access(actor,tenant,false);
        var members = jdbc.query("""
                select a.id,a.username,case when o.owner_id=a.id then 'OWNER' else m.role end,a.id=?
                from workspace_organization o join user_account a on a.id=o.owner_id or exists
                  (select 1 from organization_member t where t.organization_id=o.id and t.account_id=a.id)
                left join organization_member m on m.organization_id=o.id and m.account_id=a.id
                where o.id=? order by a.username
                """,(rs,row) -> new Member(id(rs,1),rs.getString(2),Role.valueOf(rs.getString(3)),rs.getBoolean(4)),actor,tenant);
        var invites = org.role()==Role.OWNER || org.role()==Role.ADMIN ? jdbc.query("""
                select i.id,o.name,u.username,i.role,i.expires_at from organization_invitation i
                join workspace_organization o on o.id=i.organization_id join user_account u on u.id=i.invitee_id
                where i.organization_id=? and i.status='PENDING' and i.expires_at>? order by i.expires_at
                """,OrganizationService::invitation,tenant,stamp(clock.instant())) : List.<Invitation>of();
        return new Overview(org,members,assets(tenant),invites);
    }

    @Transactional
    public void rename(UUID actor, UUID tenant, String name) {
        require(access(actor,tenant,true),Role.OWNER,Role.ADMIN);
        jdbc.update("update workspace_organization set name=? where id=?",name.strip(),tenant);
        audit(tenant,actor,"RENAMED",tenant);
    }

    @Transactional
    public void delete(UUID actor, UUID tenant, String name) {
        var org = access(actor,tenant,true);
        require(org,Role.OWNER);
        if (!org.name().equals(name)) throw conflict();
        jdbc.update("delete from workspace_organization where id=? and owner_id=?",tenant,actor);
    }

    @Transactional(readOnly=true)
    public List<Invitation> received(UUID actor) {
        return jdbc.query("""
                select i.id,o.name,coalesce(u.username,'Former member'),i.role,i.expires_at
                from organization_invitation i join workspace_organization o on o.id=i.organization_id
                left join user_account u on u.id=i.inviter_id
                where i.invitee_id=? and i.status='PENDING' and expires_at>?
                order by i.expires_at limit 100
                """,OrganizationService::invitation,actor,stamp(clock.instant()));
    }

    @Transactional
    public void invite(UUID actor, UUID tenant, String username, Role role) {
        var organization = access(actor,tenant,true);
        require(organization,Role.OWNER,Role.ADMIN);
        requireAssignable(organization,role);
        var invitee = one("select id from user_account where username=?", (rs,row) -> id(rs,1),username.toLowerCase(Locale.ROOT));
        var now = clock.instant();
        if (Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from workspace_organization where id=? and owner_id=?
                    union all select 1 from organization_member where organization_id=? and account_id=?)
                """,Boolean.class,tenant,invitee,tenant,invitee))) throw conflict();
        jdbc.update("update organization_invitation set status='EXPIRED' where organization_id=? and status='PENDING' and expires_at<=?",
                tenant,stamp(now));
        Integer total = jdbc.queryForObject("""
                select count(*)::int from organization_member where organization_id=?
                """,Integer.class,tenant);
        Integer pending = jdbc.queryForObject("""
                select count(*)::int from organization_invitation where organization_id=? and status='PENDING'
                """,Integer.class,tenant);
        if (total != null && pending != null && total + pending >= 60) throw conflict();
        Integer budget = jdbc.queryForObject("""
                select count(*)::int from organization_audit where organization_id=? and action='INVITED' and occurred_at>?
                """,Integer.class,tenant,stamp(now.minus(Duration.ofDays(1))));
        if (budget != null && budget >= 20) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        var invitation = UUID.randomUUID();
        try {
            jdbc.update("""
                    insert into organization_invitation values (?,?,?,?,?,'PENDING',?)
                    """,invitation,tenant,actor,invitee,role.name(),stamp(now.plus(Duration.ofDays(7))));
        } catch (DuplicateKeyException duplicate) { throw conflict(); }
        audit(tenant,actor,"INVITED",invitation);
    }

    @Transactional
    public void respond(UUID actor, UUID invitation, Decision decision) {
        if (decision==Decision.CANCEL) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var tenant = one("select organization_id from organization_invitation where id=? and invitee_id=?",
                (rs,row) -> id(rs,1),invitation,actor);
        lockTenant(tenant);
        var target = one("""
                select id,organization_id,invitee_id,role,expires_at from organization_invitation
                where id=? and invitee_id=? and status='PENDING' for update
                """,OrganizationService::inviteTarget,invitation,actor);
        var now = clock.instant();
        if (!target.expires().isAfter(now)) throw conflict();
        if (decision == Decision.ACCEPT) {
            jdbc.update("""
                    insert into organization_member values (?,?,?,?) on conflict do nothing
                    """,tenant,actor,target.role().name(),stamp(now));
        }
        String outcome = decision==Decision.ACCEPT ? "ACCEPTED" : "DECLINED";
        jdbc.update("update organization_invitation set status=? where id=?",outcome,invitation);
        audit(tenant,actor,outcome,invitation);
    }

    @Transactional
    public void cancel(UUID actor, UUID tenant, UUID invitation) {
        var organization = access(actor,tenant,true);
        require(organization,Role.OWNER,Role.ADMIN);
        String role = one("select role from organization_invitation where id=? and organization_id=? and status='PENDING'",
                (rs,row) -> rs.getString(1),invitation,tenant);
        requireAssignable(organization,Role.valueOf(role));
        jdbc.update("update organization_invitation set status='CANCELLED' where id=? and organization_id=?",invitation,tenant);
        audit(tenant,actor,"CANCELLED",invitation);
    }

    @Transactional
    public void changeMember(UUID actor, UUID tenant, UUID member, Role role) {
        var organization = access(actor,tenant,true);
        require(organization,Role.OWNER,Role.ADMIN);
        if (actor.equals(member)) throw conflict();
        var old = one("select role from organization_member where organization_id=? and account_id=?",
                (rs,row) -> Role.valueOf(rs.getString(1)),tenant,member);
        requireAssignable(organization,old);
        if (role == null) {
            removeTravelConsent(tenant,member);
            jdbc.update("delete from organization_member where organization_id=? and account_id=?",tenant,member);
        } else {
            requireAssignable(organization,role);
            jdbc.update("update organization_member set role=? where organization_id=? and account_id=?",role.name(),tenant,member);
        }
        if (old == Role.ADMIN && role != Role.ADMIN) {
            revokeDelegatedKeys(tenant, member);
            webhooks.revokeDelegated(tenant,member);
        }
        audit(tenant,actor,role == null ? "MEMBER_REMOVED" : "ROLE_CHANGED",member);
    }

    @Transactional
    public void leave(UUID actor, UUID tenant) {
        var org = access(actor,tenant,true);
        if (org.role() == Role.OWNER) throw conflict();
        removeTravelConsent(tenant,actor);
        jdbc.update("delete from organization_member where organization_id=? and account_id=?",tenant,actor);
        if (org.role() == Role.ADMIN) {
            revokeDelegatedKeys(tenant, actor);
            webhooks.revokeDelegated(tenant,actor);
        }
        audit(tenant,actor,"LEFT",actor);
    }

    @Transactional
    public void transfer(UUID actor, UUID tenant, UUID member) {
        require(access(actor,tenant,true),Role.OWNER);
        one("select account_id from organization_member where organization_id=? and account_id=? for key share",
                (rs,row) -> id(rs,1),tenant,member);
        jdbc.update("delete from organization_member where organization_id=? and account_id=?",tenant,member);
        jdbc.update("update workspace_organization set owner_id=? where id=? and owner_id=?",member,tenant,actor);
        jdbc.update("insert into organization_member values (?,?,'ADMIN',?)",tenant,actor,stamp(clock.instant()));
        audit(tenant,actor,"OWNERSHIP_TRANSFERRED",member);
    }

    @Transactional
    public Asset saveAsset(UUID actor, UUID tenant, UUID asset, String name, double latitude, double longitude, double radius) {
        require(access(actor,tenant,true),Role.OWNER,Role.ADMIN,Role.ANALYST);
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude) || !Double.isFinite(radius)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (asset == null) {
            Integer count = jdbc.queryForObject("select count(*)::int from organization_asset where organization_id=?",Integer.class,tenant);
            if (count != null && count>=100) throw conflict();
            asset = UUID.randomUUID();
            jdbc.update("insert into organization_asset values (?,?,?,?,?,?,?)",asset,tenant,name.strip(),
                    latitude,longitude,radius,stamp(clock.instant()));
            audit(tenant,actor,"ASSET_CREATED",asset);
            webhooks.asset(tenant,WebhookOutbox.Event.ASSET_CREATED,asset);
        } else {
            int updated = jdbc.update("""
                    update organization_asset set name=?,latitude=?,longitude=?,radius_km=? where id=? and organization_id=?
                    """,name.strip(),latitude,longitude,radius,asset,tenant);
            if (updated == 0) throw notFound();
            audit(tenant,actor,"ASSET_UPDATED",asset);
            webhooks.asset(tenant,WebhookOutbox.Event.ASSET_UPDATED,asset);
        }
        return asset(tenant,asset);
    }

    @Transactional
    public void removeAsset(UUID actor, UUID tenant, UUID asset) {
        require(access(actor,tenant,true),Role.OWNER,Role.ADMIN,Role.ANALYST);
        if (jdbc.update("delete from organization_asset where id=? and organization_id=?",asset,tenant)==0) throw notFound();
        audit(tenant,actor,"ASSET_REMOVED",asset);
        webhooks.asset(tenant,WebhookOutbox.Event.ASSET_REMOVED,asset);
    }

    @Transactional(readOnly=true)
    public Asset checkedAsset(UUID actor, UUID tenant, UUID asset) {
        access(actor,tenant,false);
        return asset(tenant,asset);
    }

    @Transactional(readOnly=true)
    public List<Audit> activity(UUID actor, UUID tenant) {
        require(access(actor,tenant,false),Role.OWNER,Role.ADMIN);
        return jdbc.query("""
                select a.action,coalesce(u.username,'Former member'),a.occurred_at
                from organization_audit a left join user_account u on u.id=a.actor_id
                where a.organization_id=? and a.occurred_at>=? order by a.occurred_at desc,a.id limit 100
                """,(rs,row) -> new Audit(rs.getString(1),rs.getString(2),time(rs,3)),tenant,stamp(clock.instant().minus(Duration.ofDays(180))));
    }

    @Transactional(readOnly=true)
    public Export export(UUID actor, UUID tenant) {
        var org = access(actor,tenant,false);
        require(org,Role.OWNER,Role.ADMIN);
        return new Export(1,org.name(),clock.instant(),assets(tenant));
    }

    void requireTravelAccess(UUID actor,UUID tenant,boolean lock,boolean manage) {
        var org=access(actor,tenant,lock);
        if (manage) require(org,Role.OWNER,Role.ADMIN);
    }

    void recordTravelChange(UUID actor,UUID tenant,String action,UUID portfolio) {
        audit(tenant,actor,action,portfolio);
    }

    private void removeTravelConsent(UUID tenant,UUID member) {
        jdbc.update("""
            update organization_travel_portfolio p set assessment=null,lease_id=null,lease_until=null
            from organization_travel_share s where s.organization_id=p.organization_id and s.portfolio_id=p.id
             and s.organization_id=? and s.owner_id=?
            """,tenant,member);
        jdbc.update("delete from organization_travel_share where organization_id=? and owner_id=?",tenant,member);
    }

    public void requireDeveloperAccess(UUID actor, UUID tenant, boolean lock) {
        require(access(actor, tenant, lock), Role.OWNER, Role.ADMIN);
    }

    public void recordDeveloperChange(UUID actor, UUID tenant, String action, UUID credential) {
        audit(tenant, actor, action, credential);
    }

    private void revokeDelegatedKeys(UUID tenant, UUID member) {
        jdbc.update("""
            update api_client c set revoked_at=? from api_organization o
            where c.organization_id=o.id and o.workspace_id=? and c.issued_by=? and c.revoked_at is null
            """, stamp(clock.instant()), tenant, member);
        jdbc.update("""
            update sandbox_api_client c set revoked_at=? from api_organization o
            where c.organization_id=o.id and o.workspace_id=? and c.issued_by=? and c.revoked_at is null
            """, stamp(clock.instant()), tenant, member);
    }

    @Scheduled(fixedDelay=3_600_000,initialDelay=90_000)
    @Transactional
    public void purge() {
        var now = clock.instant();
        jdbc.update("delete from organization_audit where occurred_at<?",stamp(now.minus(Duration.ofDays(180))));
        jdbc.update("delete from organization_invitation where expires_at<?",stamp(now.minus(Duration.ofDays(30))));
    }

    private Org access(UUID actor, UUID tenant, boolean lock) {
        if (lock) {
            // Check membership before taking a lock scoped to the tenant.
            access(actor,tenant,false);
            lockTenant(tenant);
        }
        return one("""
                select o.id,o.name,case when o.owner_id=? then 'OWNER' else m.role end
                from workspace_organization o left join organization_member m on m.organization_id=o.id and m.account_id=?
                where o.id=? and (o.owner_id=? or m.account_id=?)
                """,OrganizationService::org,actor,actor,tenant,actor,actor);
    }

    private void lockTenant(UUID tenant) {
        one("select id from workspace_organization where id=? for no key update",(rs,row) -> id(rs,1),tenant);
    }

    List<Asset> assets(UUID tenant) {
        return jdbc.query("""
                select id,name,latitude,longitude,radius_km,created_at from organization_asset
                where organization_id=? order by name,id
                """,OrganizationService::asset,tenant);
    }

    private Asset asset(UUID tenant, UUID asset) {
        return one("""
                select id,name,latitude,longitude,radius_km,created_at from organization_asset where organization_id=? and id=?
                """,OrganizationService::asset,tenant,asset);
    }

    private static void require(Org org, Role... allowed) {
        if (!List.of(allowed).contains(org.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }
    private static void requireAssignable(Org org, Role role) {
        if (role == Role.OWNER || (role == Role.ADMIN && org.role()!=Role.OWNER)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }
    private void audit(UUID tenant, UUID actor, String action, UUID subject) {
        jdbc.update("insert into organization_audit values (?,?,?,?,?,?)",UUID.randomUUID(),tenant,actor,action,subject,stamp(clock.instant()));
    }
    private static Org org(ResultSet rs,int row) throws SQLException { return new Org(id(rs,1),rs.getString(2),Role.valueOf(rs.getString(3))); }
    private static Asset asset(ResultSet rs,int row) throws SQLException {
        return new Asset(id(rs,1),rs.getString(2),rs.getDouble(3),rs.getDouble(4),rs.getDouble(5),time(rs,6));
    }
    private static Invitation invitation(ResultSet rs,int row) throws SQLException {
        return new Invitation(id(rs,1),rs.getString(2),rs.getString(3),Role.valueOf(rs.getString(4)),time(rs,5));
    }
    private static InviteTarget inviteTarget(ResultSet rs,int row) throws SQLException {
        return new InviteTarget(id(rs,1),id(rs,2),id(rs,3),Role.valueOf(rs.getString(4)),time(rs,5));
    }
    private <T> T one(String sql,RowMapper<T> mapper,Object... params) {
        return jdbc.query(sql,mapper,params).stream().findFirst().orElseThrow(OrganizationService::notFound);
    }
    private static UUID id(ResultSet rs,int column) throws SQLException { return rs.getObject(column,UUID.class); }
    private static Instant time(ResultSet rs,int column) throws SQLException { return rs.getTimestamp(column).toInstant(); }
    private static Timestamp stamp(Instant value) { return Timestamp.from(value); }
    private static ResponseStatusException notFound() { return new ResponseStatusException(HttpStatus.NOT_FOUND); }
    private static ResponseStatusException conflict() { return new ResponseStatusException(HttpStatus.CONFLICT); }
}
