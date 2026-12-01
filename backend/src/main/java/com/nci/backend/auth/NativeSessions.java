package com.nci.backend.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class NativeSessions {
    static final String BASE="/api/v1/auth/native";
    static final String AUTHENTICATED_ATTRIBUTE=NativeSessions.class.getName()+".authenticated";
    private static final Duration ACCESS=Duration.ofMinutes(15);
    private static final Duration REFRESH=Duration.ofDays(30);
    private final JdbcTemplate jdbc;
    private final AccountRepository accounts;
    private final PasswordEncoder passwords;
    private final Clock clock;
    private final boolean enabled;
    private final SecureRandom random=new SecureRandom();
    private final String dummyHash;

    public record Tokens(String accessToken,String refreshToken,Instant accessUntil,Instant refreshUntil) {
        @Override public String toString() { return "Tokens[redacted]"; }
    }

    public NativeSessions(JdbcTemplate jdbc,AccountRepository accounts,PasswordEncoder passwords,Clock clock,
                          @Value("${custerra.native-sessions.enabled:true}") boolean enabled) {
        this.jdbc=jdbc;
        this.accounts=accounts;
        this.passwords=passwords;
        this.clock=clock;
        this.enabled=enabled;
        dummyHash=enabled ? passwords.encode(token("dummy_")) : "";
    }

    @Transactional
    public Tokens login(String username,String password) {
        requireEnabled();
        if (password.getBytes(StandardCharsets.UTF_8).length>72) throw denied();
        var candidate=accounts.find(username);
        boolean match=passwords.matches(password,candidate.map(AccountRepository.Account::passwordHash).orElse(dummyHash));
        if (!match || candidate.isEmpty()) throw denied();
        var id=candidate.get().id();
        if (jdbc.query("select id from user_account where id=? for no key update",(r,n)->r.getObject(1,UUID.class),id).isEmpty()) throw denied();
        var now=clock.instant();
        var result=issue(now,now.plus(REFRESH));
        jdbc.update("""
            delete from native_account_session where account_id=? and (refresh_until<=? or id in
                (select id from native_account_session where account_id=? order by created_at desc,id offset 7))
            """,id,stamp(now),id);
        jdbc.update("insert into native_account_session values (?,?,?,?,?,?,?)",
                UUID.randomUUID(),id,hash(result.accessToken()),hash(result.refreshToken()),stamp(now),stamp(result.accessUntil()),stamp(result.refreshUntil()));
        return result;
    }

    @Transactional
    public Tokens refresh(String supplied) {
        requireEnabled();
        if (!valid(supplied,"cmr_")) throw denied();
        var now=clock.instant();
        var expiration=jdbc.query("""
            select refresh_until from native_account_session where refresh_hash=? and refresh_until>? for update
            """,(r,n)->r.getTimestamp(1).toInstant(),hash(supplied),stamp(now)).stream().findFirst().orElseThrow(NativeSessions::denied);
        var next=issue(now,expiration);
        jdbc.update("update native_account_session set access_hash=?,refresh_hash=?,access_until=? where refresh_hash=?",
                hash(next.accessToken()),hash(next.refreshToken()),stamp(next.accessUntil()),hash(supplied));
        return next;
    }

    public void revoke(String refresh) {
        requireEnabled();
        if (valid(refresh,"cmr_")) jdbc.update("delete from native_account_session where refresh_hash=?",hash(refresh));
    }

    Optional<AccountPrincipal> authenticate(String access) {
        if (!enabled || !valid(access,"cma_")) return Optional.empty();
        return jdbc.query("""
            select a.id,a.username,a.password_hash from native_account_session s join user_account a on a.id=s.account_id
            where s.access_hash=? and s.access_until>?
            """,(r,n)->new AccountPrincipal(new AccountRepository.Account(r.getObject(1,UUID.class),r.getString(2),r.getString(3))),
            hash(access),stamp(clock.instant())).stream().findFirst();
    }

    @org.springframework.scheduling.annotation.Scheduled(initialDelay=90_000,fixedDelay=3_600_000)
    public void purge() {
        if (enabled) jdbc.update("delete from native_account_session where refresh_until<=?",stamp(clock.instant()));
    }

    private Tokens issue(Instant now,Instant expiry) {
        var accessUntil=now.plus(ACCESS);
        if (accessUntil.isAfter(expiry)) accessUntil=expiry;
        return new Tokens(token("cma_"),token("cmr_"),accessUntil,expiry);
    }

    private String token(String prefix) {
        var raw=new byte[32];
        random.nextBytes(raw);
        return prefix+Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    }

    private static boolean valid(String value,String prefix) {
        return value!=null && value.length()==47 && value.startsWith(prefix) && value.substring(4).matches("[A-Za-z0-9_-]{43}");
    }

    private static String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII))); }
        catch (NoSuchAlgorithmException failure) { throw new IllegalStateException(failure); }
    }

    private static Timestamp stamp(Instant at) { return Timestamp.from(at); }
    private void requireEnabled() { if (!enabled) throw new ResponseStatusException(HttpStatus.NOT_FOUND); }
    private static ResponseStatusException denied() { return new ResponseStatusException(HttpStatus.UNAUTHORIZED); }
}
