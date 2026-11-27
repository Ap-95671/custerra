package com.nci.backend.history;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;
@Repository
public class HistoryRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final com.nci.backend.auth.CurrentAccount current;
    public HistoryRepository(JdbcTemplate jdbc, ObjectMapper json, com.nci.backend.auth.CurrentAccount current) { this.jdbc = jdbc; this.json = json; this.current=current; }
    public void save(HistorySnapshot snapshot) {
        jdbc.update("insert into history_snapshot(id, fetched_at, payload, owner_id) values (?, ?, ?, ?)",
                snapshot.id(), java.sql.Timestamp.from(snapshot.fetchedAt()), json.writeValueAsString(snapshot), current.id());
    }
    public Optional<HistorySnapshot> find(UUID id) {
        return jdbc.query("select payload from history_snapshot where id = ? and owner_id = ?",
                (rs, row) -> json.readValue(rs.getString(1), HistorySnapshot.class), id, current.id()).stream().findFirst();
    }

    public List<HistoryService.Summary> recent(int offset, int limit) {
        return jdbc.query("""
                SELECT id, fetched_at, data->'query' AS query,
                       (data->>'eventCount')::integer AS event_count, (data->>'truncated')::boolean AS truncated
                FROM (
                    SELECT id, fetched_at, payload::jsonb AS data FROM history_snapshot
                    WHERE owner_id = ? ORDER BY fetched_at DESC, id LIMIT ? OFFSET ?
                ) AS recent ORDER BY fetched_at DESC, id
                """, (rs, row) -> new HistoryService.Summary(rs.getObject("id", UUID.class),
                json.readValue(rs.getString("query"), HistoryQuery.class), rs.getTimestamp("fetched_at").toInstant(),
                rs.getInt("event_count"), rs.getBoolean("truncated")), current.id(), limit, offset);
    }
}
