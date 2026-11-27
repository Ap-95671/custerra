CREATE INDEX history_snapshot_owner_time_idx ON history_snapshot(owner_id, fetched_at DESC, id);
