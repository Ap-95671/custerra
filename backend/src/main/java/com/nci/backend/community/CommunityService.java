package com.nci.backend.community;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CommunityService {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private static final Duration IMAGE_RETENTION = Duration.ofDays(30);
    private static final Duration AUDIT_RETENTION = Duration.ofDays(180);
    private static final int PAGE_SIZE = 25;

    public CommunityService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    enum Category { FLOOD, WILDFIRE, EARTHQUAKE, LANDSLIDE, SEVERE_WEATHER, VOLCANO, OTHER }
    enum Review { VERIFIED, REJECTED }
    enum Abuse { PERSONAL_INFORMATION, MISLEADING, SPAM, OTHER }
    record Observation(@NotNull Category category, @NotNull @Min(-90) @Max(90) Double latitude,
                       @NotNull @Min(-180) @Max(180) Double longitude, @NotNull Instant observedAt,
                       @NotBlank @Size(min=10,max=1200) String description, @Size(max=700000) String photo,
                       Boolean removePhoto, Integer revision) {
        @Override public String toString() { return "Observation[private]"; }
    }
    record Resolution(@NotNull Review status, @Min(1) int revision, @NotBlank @Size(max=400) String reason) {
        @Override public String toString() { return "Resolution[private]"; }
    }
    record Report(UUID id, Category category, double latitude, double longitude, Instant observedAt,
                  String description, String status, int revision, Instant updatedAt, boolean photo,
                  long flags, long possibleDuplicates) {}
    record PublicObservation(UUID id, Category category, double latitude, double longitude, Instant observedAt) {}
    record Action(String action, int revision, Instant occurredAt, String reason) {}
    record Workload(int pending,int openConcerns,Instant oldestPendingAt) {}
    record Flag(String reason, Instant createdAt, boolean resolved) {}

    private static final String FULL = """
            select r.id,r.category,r.latitude,r.longitude,r.observed_at,r.description,r.status,r.revision,r.updated_at,
              exists(select 1 from community_attachment i where i.report_id=r.id and i.expires_at>?) as photo,
              (select count(*) from community_abuse f where f.report_id=r.id and f.resolved_at is null) as flags,
              (select count(*) from community_report n where n.id<>r.id and n.status in ('PENDING','VERIFIED')
                and n.category=r.category and n.public_latitude=r.public_latitude and n.public_longitude=r.public_longitude
                and n.observed_at between r.observed_at-interval '6 hours' and r.observed_at+interval '6 hours') as duplicates
            from community_report r
            """;

    @Transactional(readOnly=true)
    public List<Report> mine(UUID owner, int page) {
        return jdbc.query(FULL + "where r.owner_id=? order by r.created_at desc,r.id limit ? offset ?",
                CommunityService::report,stamp(clock.instant()),owner,PAGE_SIZE,offset(page));
    }

    @Transactional(readOnly=true)
    public List<PublicObservation> observations(int page,Category category) {
        return jdbc.query("""
                select id,category,public_latitude,public_longitude,observed_at
                from community_report where status='VERIFIED' and observed_at>=? and (?::text is null or category=?)
                order by observed_at desc,id limit ? offset ?
                """, (rs,row) -> new PublicObservation(uuid(rs,1),Category.valueOf(rs.getString(2)),rs.getDouble(3),rs.getDouble(4),time(rs,5)),
                stamp(clock.instant().minus(Duration.ofDays(30))),category==null ? null : category.name(),category==null ? null : category.name(),PAGE_SIZE,offset(page));
    }

    @Transactional(readOnly=true)
    public boolean moderator(UUID account) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from community_moderator where account_id=?)",Boolean.class,account));
    }

    @Transactional(readOnly=true)
    public Workload workload(UUID account) {
        requireModerator(account,false);
        return jdbc.queryForObject("""
            select (select count(*) from community_report where status='PENDING'),
                (select count(*) from community_abuse where resolved_at is null),
                (select min(created_at) from community_report where status='PENDING')
            """,(r,n) -> new Workload(r.getInt(1),r.getInt(2),r.getTimestamp(3)==null ? null : r.getTimestamp(3).toInstant()));
    }

    @Transactional(readOnly=true)
    public List<Report> queue(UUID account, int page) {
        requireModerator(account,false);
        return jdbc.query(FULL + """
                where r.status='PENDING' or exists(select 1 from community_abuse f where f.report_id=r.id and f.resolved_at is null)
                order by (r.status='PENDING'),r.updated_at,r.id limit ? offset ?
                """, CommunityService::report,stamp(clock.instant()),PAGE_SIZE,offset(page));
    }

    @Transactional
    public UUID submit(UUID owner, Observation input) {
        var now = clock.instant();
        validate(input,now);
        if (Boolean.TRUE.equals(input.removePhoto()) || input.revision() != null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        ownerBudget(owner,now,10,"SUBMITTED","EDITED");
        byte[] png = CommunityImage.sanitize(input.photo());
        var report = UUID.randomUUID();
        jdbc.update("""
                insert into community_report(id,owner_id,category,latitude,longitude,observed_at,description,status,created_at,updated_at)
                values (?,?,?,?,?,?,?,'PENDING',?,?)
                """,report,owner,input.category().name(),input.latitude(),input.longitude(),stamp(input.observedAt()),
                input.description().strip(),stamp(now),stamp(now));
        photo(report,png,now,false);
        audit(report,owner,"SUBMITTED",1,now,null);
        return report;
    }

    @Transactional
    public void edit(UUID owner, UUID id, Observation input) {
        var now = clock.instant();
        validate(input,now);
        if (input.revision() == null || input.revision() < 1 || (Boolean.TRUE.equals(input.removePhoto()) && input.photo()!=null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        ownerBudget(owner,now,10,"SUBMITTED","EDITED");
        var current = owned(owner,id,true);
        if (current.status().equals("WITHDRAWN") || current.revision()!=input.revision()) throw conflict();
        byte[] png = CommunityImage.sanitize(input.photo());
        jdbc.update("""
                update community_report set category=?,latitude=?,longitude=?,observed_at=?,description=?,status='PENDING',
                revision=revision+1,updated_at=? where id=? and owner_id=?
                """,input.category().name(),input.latitude(),input.longitude(),stamp(input.observedAt()),
                input.description().strip(),stamp(now),id,owner);
        photo(id,png,now,Boolean.TRUE.equals(input.removePhoto()));
        audit(id,owner,"EDITED",current.revision()+1,now,null);
    }

    @Transactional
    public void withdraw(UUID owner, UUID id) {
        var row = owned(owner,id,true);
        if (row.status().equals("WITHDRAWN")) return;
        var now = clock.instant();
        jdbc.update("update community_report set status='WITHDRAWN',updated_at=? where id=? and owner_id=?",stamp(now),id,owner);
        jdbc.update("delete from community_attachment where report_id=?",id);
        closeFlags(id,now);
        audit(id,owner,"WITHDRAWN",row.revision(),now,null);
    }

    @Transactional
    public void flag(UUID account, UUID id, Abuse reason) {
        var now = clock.instant();
        ownerBudget(account,now,20,"FLAGGED");
        var revision = one("""
                select revision from community_report where id=? and status='VERIFIED' and owner_id<>?
                and observed_at>=? for update
                """, (rs,row) -> rs.getInt(1),id,account,stamp(now.minus(Duration.ofDays(30))));
        if (jdbc.update("""
                insert into community_abuse(report_id,reporter_id,revision,reason,created_at)
                values (?,?,?,?,?) on conflict do nothing
                """,id,account,revision,reason.name(),stamp(now)) == 1) {
            audit(id,account,"FLAGGED",revision,now,null);
        }
    }

    @Transactional
    public void resolve(UUID moderator, UUID id, Resolution resolution) {
        requireModerator(moderator,true);
        var row = one("select status,revision,owner_id from community_report where id=? for update",CommunityService::current,id);
        if (row.owner().equals(moderator)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (row.revision()!=resolution.revision() || row.status().equals("WITHDRAWN")) throw conflict();
        if (!row.status().equals("PENDING") && !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from community_abuse where report_id=? and resolved_at is null)",Boolean.class,id))) throw conflict();
        var now = clock.instant();
        jdbc.update("update community_report set status=?,updated_at=? where id=?",resolution.status().name(),stamp(now),id);
        closeFlags(id,now);
        audit(id,moderator,resolution.status().name(),row.revision(),now,resolution.reason().strip());
    }

    @Transactional(readOnly=true)
    public List<Action> history(UUID account, UUID id, boolean moderation) {
        if (moderation) requireModerator(account,false);
        else owned(account,id,false);
        // Private moderator notes and abuse-bystander activity stay in the moderation interface.
        String filter = moderation ? "" : " and action<>'FLAGGED'";
        String reason = moderation ? "reason" : "null";
        return jdbc.query("select action,revision,occurred_at,"+reason+" from community_audit where report_id=?"
                + filter + " order by occurred_at desc,id limit 100",
                (rs,row) -> new Action(rs.getString(1),rs.getInt(2),time(rs,3),rs.getString(4)),id);
    }

    @Transactional(readOnly=true)
    public List<Flag> flags(UUID account, UUID id) {
        requireModerator(account,false);
        return jdbc.query("""
                select reason,created_at,resolved_at is not null from community_abuse
                where report_id=? order by created_at desc limit 100
                """,(rs,row) -> new Flag(rs.getString(1),time(rs,2),rs.getBoolean(3)),id);
    }

    @Transactional(readOnly=true)
    public byte[] image(UUID account, UUID id) {
        return one("""
                select i.png from community_attachment i join community_report r on r.id=i.report_id
                where i.report_id=? and i.expires_at>? and (r.owner_id=? or
                    exists(select 1 from community_moderator where account_id=?))
                """, (rs,row) -> rs.getBytes(1),id,stamp(clock.instant()),account,account);
    }

    @Scheduled(fixedDelay=3_600_000,initialDelay=60_000)
    @Transactional
    public void purge() {
        var now = clock.instant();
        jdbc.update("delete from community_attachment where expires_at<=?",stamp(now));
        jdbc.update("delete from community_moderator_change where changed_at<?",stamp(now.minus(AUDIT_RETENTION)));
        jdbc.update("delete from community_audit where occurred_at<?",stamp(now.minus(AUDIT_RETENTION)));
        jdbc.update("delete from community_report where status='WITHDRAWN' and updated_at<?",stamp(now.minus(AUDIT_RETENTION)));
    }

    private void ownerBudget(UUID owner, Instant now, int cap, String... actions) {
        one("select id from user_account where id=? for no key update", (rs,row) -> uuid(rs,1),owner);
        var total = jdbc.queryForObject("""
                select count(*) from community_audit where actor_id=? and occurred_at>=? and action in (?,?)
                """,Long.class,owner,stamp(now.minus(Duration.ofDays(1))),actions[0],actions[actions.length-1]);
        if (total != null && total>=cap) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    }

    private void photo(UUID id, byte[] data, Instant now, boolean remove) {
        if (remove) jdbc.update("delete from community_attachment where report_id=?",id);
        if (data == null) return;
        jdbc.update("""
                insert into community_attachment values (?,?,?) on conflict(report_id) do update
                  set png=excluded.png,expires_at=excluded.expires_at
                """,id,data,stamp(now.plus(IMAGE_RETENTION)));
    }

    private void closeFlags(UUID id, Instant now) {
        jdbc.update("update community_abuse set resolved_at=? where report_id=? and resolved_at is null",stamp(now),id);
    }

    private void audit(UUID report, UUID owner, String action, int revision, Instant now, String reason) {
        jdbc.update("insert into community_audit values (?,?,?,?,?,?,?)",UUID.randomUUID(),report,owner,action,revision,stamp(now),reason);
    }

    private record Current(String status, int revision, UUID owner) {}
    private static Current current(ResultSet rs, int row) throws SQLException { return new Current(rs.getString(1),rs.getInt(2),uuid(rs,3)); }
    private Current owned(UUID owner, UUID id, boolean lock) {
        return one("select status,revision,owner_id from community_report where id=? and owner_id=?" + (lock ? " for update" : ""),
                CommunityService::current,id,owner);
    }

    private void requireModerator(UUID account, boolean lock) {
        if (!lock && moderator(account)) return;
        if (lock && !jdbc.query("select account_id from community_moderator where account_id=? for key share",
                (rs,row) -> uuid(rs,1),account).isEmpty()) return;
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private static void validate(Observation input, Instant now) {
        if (!Double.isFinite(input.latitude()) || !Double.isFinite(input.longitude()) || input.description().strip().length()<10
                || input.observedAt().isBefore(now.minus(Duration.ofDays(30))) || input.observedAt().isAfter(now.plusSeconds(300))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
    }

    private static int offset(int page) {
        if (page<0 || page>100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return page*PAGE_SIZE;
    }

    private static Report report(ResultSet rs, int row) throws SQLException {
        return new Report(uuid(rs,1),Category.valueOf(rs.getString(2)),rs.getDouble(3),rs.getDouble(4),time(rs,5),
                rs.getString(6),rs.getString(7),rs.getInt(8),time(rs,9),rs.getBoolean(10),rs.getLong(11),rs.getLong(12));
    }
    private <T> T one(String sql, RowMapper<T> mapper, Object... args) {
        return jdbc.query(sql,mapper,args).stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
    private static UUID uuid(ResultSet rs,int index) throws SQLException { return rs.getObject(index,UUID.class); }
    private static Instant time(ResultSet rs,int index) throws SQLException { return rs.getTimestamp(index).toInstant(); }
    private static Timestamp stamp(Instant time) { return Timestamp.from(time); }
    private static ResponseStatusException conflict() { return new ResponseStatusException(HttpStatus.CONFLICT); }
}
