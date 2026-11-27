November 1 V11 synthetic recovery: eight integrity/safety checks passed, followed by 26 restored-application checks. Timings and acceptance limits are in [Milestone 26](milestone-26.md) and [the recovery report](verification/backup-recovery.json). Live encrypted independent preservation remains pending.

# Database preservation and recovery

## Immediate deployment action

The deployment record reports that the free Render PostgreSQL database expires **November 24, 2026**. This has not been independently rechecked with the host. No live backup was taken in this milestone. **The live database is not yet demonstrated to be protected.** Arrange an authorized export before expiry, store an encrypted copy outside Render, and complete an isolated restore and application acceptance drill. Do not wait for the expiry day.

## Export

Use PostgreSQL 17 client tools for the documented PostgreSQL 17 deployment. `scripts/database-backup.py` uses a consistent custom-format `pg_dump`, verifies archive readability, and writes a SHA-256/size manifest only after successful completion. It refuses an existing output directory, rejects dump warnings, sets restrictive permissions, and never logs raw database output or credentials. SHA-256 detects corruption; it is not encryption or proof of authenticity. Obtain archives from trusted operators only: restored SQL can execute database code.

Supply an operator-managed `PGPASSFILE` with mode 0600, outside the repository. Its format is `host:port:database:username:password`, with libpq escaping. Do not paste its contents into chat, shell history or logs. The script accepts ordinary libpq environment variables and explicitly requires the database, host and user; service-file overrides are removed. Remote sources require verified TLS and an appropriate trust root. Use a dedicated authorized read/export account with access to every application table; validate privileges before relying on the backup.

```sh
export PGHOST='authorized-database-host'
export PGPORT='5432'
export PGDATABASE='database_name'
export PGUSER='backup_role'
export PGPASSFILE='/secure/operator-managed/pgpass'
export PGSSLMODE='verify-full'
export PGSSLROOTCERT='/secure/operator-managed/root.crt'
python3 scripts/database-backup.py backup /secure/backups/custerra-20261031
python3 scripts/database-backup.py verify /secure/backups/custerra-20261031
```

The script does not purchase storage, contact production automatically, schedule polling, or delete old backups. Failed runs may leave an incomplete private directory without a manifest; investigate and retry into a new directory. Raw `pg_dump` diagnostics, if needed, must be reviewed privately by an operator because they can contain database/connection details.

## Isolated restore and acceptance

Create a NEW local database named `custerra_restore_<unique_suffix>`. The restore command requires loopback both in configuration and the actual database connection, refuses populated schemas, and uses `--single-transaction --exit-on-error --no-owner --no-acl`. It never uses `--clean`, creates/drops production databases, or restores grants. Reserve the destination for the drill, without concurrent writers. The restore role should be restricted to this isolated instance. Recreate reviewed runtime/migration privileges separately before any production cutover.

```sh
export PGHOST=127.0.0.1 PGPORT=55421 PGUSER=custerra_test
export PGDATABASE=custerra_restore_new_drill
createdb --no-password "$PGDATABASE"
python3 scripts/database-backup.py restore /secure/backups/custerra-20261031
```

Restore creates a separate JSON report containing archive hash, elapsed time, Flyway history/checksums, and table counts. It intentionally labels application acceptance pending. Before accepting:

1. Compare counts and representative owned records with a consistent source snapshot/export inventory; no private contents in reports.
2. Start the matching application revision on the isolated restore with notifications and monitoring **disabled**. Flyway validation and Hibernate validation must succeed. Never point integration tests at a production-data restore: tests are for synthetic databases only.
3. Check readiness, login/session behavior using an authorized test account, owned journeys/history and cross-account denial. Confirm notification queue state without dispatching it. Preserve API-key revocation/expiry state.
4. Record archive digest, source revision, PostgreSQL/client versions, database size, restore and application recovery times, observed data loss, and reviewer acceptance. A successful dump or `pg_restore --list` alone is insufficient.
5. Store encrypted backup and manifest in an independent destination with access control and a tested decryption key recovery process. Verify the uploaded copy's digest. Do not call local `/tmp` artifacts durable backups.

## Local synthetic drill

`scripts/verify-database-recovery.py` accepts only a loopback `custerra_*_test` database. It creates a uniquely named restore database and checks every public table's row content digest, preserved source data, archive corruption rejection, unchanged populated-destination refusal, remote-destination refusal, and failed-dump manifest refusal. It leaves the isolated artifacts for inspection; no automatic deletion or real data is involved.

```sh
PGHOST=127.0.0.1 PGPORT=55421 PGUSER=custerra_test \
  PGDATABASE=custerra_m21_test python3 scripts/verify-database-recovery.py
```

On October 31, 2026, all eight drill checks passed on PostgreSQL 17. The full database-enabled backend suite subsequently passed against the restored synthetic database. A separate migration test applied V1–V4, inserted legacy unowned ACTIVE journey/history fixtures, then migrated to V7: records survived, the journey became PAUSED, and neither record was assigned to a new user. Flyway validation and repeat migration succeeded. Exact current results appear in [the audit](v1-audit.md).

## Storage, retention and recovery objectives

Provision encrypted storage for at least the measured compressed archive size multiplied by retention count, plus a full restore and working headroom. Measure actual database/index sizes; compression ratios cannot be assumed. Proposed retention is seven daily plus four weekly copies, with an additional pre-migration copy, adjusted to privacy requirements and budget. Automate pruning only after a separately reviewed policy; no pruning is enabled here. Backups contain private journey data, password hashes, push endpoints/secrets, API-key hashes and usage records and need the same privacy protections as the database.

Proposed objectives are RPO 24 hours and RTO four hours, **not achieved production guarantees**. A one-time export protects only data present in that snapshot. The local fixture drill does not measure real deployment size, network transfer, key recovery or host provisioning. Restore to a new database, validate, then obtain deployment authorization for cutover. Application rollback uses the prior schema-compatible image; migrations are repaired forward, never by editing applied SQL.

References: PostgreSQL [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) and [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html).
