package com.nci.backend.intelligence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class ProviderSnapshotStore {
    record Document(byte[] bytes, String etag, Instant retrievedAt) {}
    private final JdbcTemplate jdbc;

    ProviderSnapshotStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Document get(String scope, Instant now) {
        return jdbc.query("""
                select payload,etag,retrieved_at from provider_snapshot_cache
                where scope=? and retrieved_at>=?
                """,(rs,row) -> new Document(rs.getBytes(1),rs.getString(2),rs.getTimestamp(3).toInstant()),
                scope,stamp(now.minusSeconds(86_400))).stream().findFirst().orElse(null);
    }

    boolean claim(String scope, UUID lease, Instant now) {
        return jdbc.update("""
                insert into provider_snapshot_cache(scope,lease_id,lease_until) values (?,?,?)
                on conflict(scope) do update set lease_id=excluded.lease_id,lease_until=excluded.lease_until
                where (provider_snapshot_cache.lease_until is null or provider_snapshot_cache.lease_until<=?)
                and (provider_snapshot_cache.retrieved_at is null or provider_snapshot_cache.retrieved_at<=?)
                """,scope,lease,stamp(now.plusSeconds(40)),stamp(now),stamp(now.minusSeconds(60)))==1;
    }

    boolean permit(String provider, Instant now) {
        long seconds = provider.equals("NWS") ? 1 : 5;
        return jdbc.update("""
                insert into provider_request_budget values (?,?)
                on conflict(source) do update set next_allowed_at=excluded.next_allowed_at where provider_request_budget.next_allowed_at<=?
                """,provider,stamp(now.plusSeconds(seconds)),stamp(now))==1;
    }

    boolean publish(String scope, UUID lease, Document document) {
        return jdbc.update("""
                update provider_snapshot_cache set payload=?,etag=?,retrieved_at=?,lease_id=null,lease_until=null
                where scope=? and lease_id=? and lease_until>?
                """,document.bytes(),document.etag(),stamp(document.retrievedAt()),scope,lease,stamp(document.retrievedAt()))==1;
    }

    void defer(String scope, UUID lease, Instant until) {
        jdbc.update("update provider_snapshot_cache set lease_until=? where scope=? and lease_id=?",stamp(until),scope,lease);
    }

    void release(String scope, UUID lease) {
        jdbc.update("update provider_snapshot_cache set lease_id=null,lease_until=null where scope=? and lease_id=?",scope,lease);
    }

    private static Timestamp stamp(Instant instant) { return Timestamp.from(instant); }
}
