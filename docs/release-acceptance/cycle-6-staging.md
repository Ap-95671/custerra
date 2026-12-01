# Controlled Cycle 6 staging

29 November 2026

The split-service candidate runs Next.js, Spring Boot, PostgreSQL 17 and the separate research API. Continue to use the [Cycle 5 runbook](cycle-5-staging.md) and [encrypted recovery procedure](../backup-and-recovery.md) for TLS, database role setup, monitoring, backup envelopes, retention and incident escalation. New SQL migrations are V27–V32. Hosted acceptance needs an owner-approved target and synthetic test accounts.

The split configuration is the primary Cycle 6 acceptance target. The combined image has a separate 2 GiB / one vCPU demo rehearsal. The legacy 512 MiB / 0.15 vCPU profile fails while initializing the full population catalogue. [Runtime measurements and reproduction](cycle-6-ci-corrections.md#runtime-acceptance)

## Source and images

- The API image label records reviewed source `c8d8baa296c745fde74a6e5daa8c6b1abf9d22d0`. From a public checkout, export its equivalent `71d78f01195d26afe968db5c468f5ff4be6a1b9f`. The web image source is `032bf5326dc5929978e43b124a713d2f03396d76`. Export each with `git archive <application-SHA>` into its own clean build context. Record provenance, base digests, platform and build logs. The Dockerfiles use versioned tags and distribution updates, so new base and package resolutions may change the resulting digest. [Publication revisions](../cycle-6-source-publication.md)
- Build Linux ARM64 with `docker buildx build --platform linux/arm64 --load --label org.opencontainers.image.revision=<application-SHA> -f infrastructure/Dockerfile.backend -t custerra-api:cycle6 .`. Apply the same command with `Dockerfile.frontend` and the web source SHA for `custerra-web:cycle6`. Use the existing `Dockerfile.ml` and the pinned, tested research image until a separate research rebuild is accepted. Build in an authorized registry only when publishing is approved.
- The recorded API base-image resolutions are Maven Temurin 21 `sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320` and Temurin 21 JRE `sha256:d77e090ae1f6970c047b443c6f0a6c1358b0426d44432bb5a7753408cd43de0d`. The web base is Node 24 Alpine `sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5`.
- Local platform manifest identities for this build are API `sha256:4119bed8812a1ad6d97320121930c38e848e1c8f50a43dc0244f8cb9f01c3605` and web `sha256:df5e2ac72f6807e4a570b5ebc7c5369fbfeaacb56e5660d47186d8ee775b2f67`. The manifest-list digests are `sha256:b90c44cff2863364c85452edbbccc5daf232c2270f1afd86b3ffa20b13f26341` and `sha256:524a484840dcf75ccef474cec014a08a517c81d47d7a2c315daba0ccfaf7d24d`, respectively.
- The recorded research and PostgreSQL 17 Alpine image-index identities are `sha256:c3d176f701f511e1115ad419c613edd0566edf4b2127063f09581c11cfb22ecc` and `sha256:d4bb0a8c1b7bb2e29f976d099e7bfb9a5d8858cffe9e46b35cd302cd1f1f8168`. Their ARM64 platform manifests in the archive are `sha256:0570890021486b2c2d1ca3af0657df71bb1ac8e9cd71d26791f978ce53c7d247` and `sha256:dfc2780980fe6ca2d158bfe4342660db5e4c6431fb969088e543430d09f8d0f2`. Verify each platform before deploying. The ARM64 rehearsal is the basis for local sizing evidence.
- Retain the Cycle 5 2 GiB combined image `sha256:f908962d02e1ef626cb093fd51ca4a6c9fe48a06b8101b96c84faa67df9ee27e` and its matching web/API rollback images. Keep the pre-migration backup and record the rollback revision and accepted recovery point.
- The split rollback API and web image-index identities are `sha256:51716dab614e53c9538c936d5beead3dbe23975d124487980509114ba0f193d2` and `sha256:4b22634485518de9420927f33213dfb57c8e399570f08a4ab45ff0b78b8d891d`. Their ARM64 platform manifests in the archive are `sha256:8c35fa24b7378475f792149a516957a3c962f8d237e1c2243d8f51690cabf0d9` and `sha256:91b54d1692ad760db4854a46e44c5e061235595f0759342bc1faa90be61d3243`. The rollback drill covered API startup and the legacy population request against the V32 clone. Rehearse both web and API through HTTPS on staging before approving a rollback.
- The private local `cycle-6-images.tar` package contains the candidate and rollback split images. Verify its SHA-256 before loading it. On an authorized ARM64 Docker host, use `docker image load --input cycle-6-images.tar` then confirm the platform digests above. Provision the database, ingress, credentials and approved staging network separately.

## Configuration and sequence

1. Provision independent staging credentials, PostgreSQL and HTTPS ingress. Expose only Next.js through ingress. Set `BACKEND_INTERNAL_URL=http://custerra-api:8080` on Next.js using internal service DNS. Use the exact HTTPS staging origin in `CORS_ALLOWED_ORIGINS` and same-origin browser API requests. Expose Spring readiness and protected metrics only on the private network. Keep the research service private and separate from live warnings.
2. Set `DB_URL` to a PostgreSQL JDBC URL with `sslmode=verify-full` and the staging root CA, plus `DB_USERNAME` and `DB_PASSWORD`. Reuse the Cycle 5 migration and runtime role split. Verify that the runtime identity can use the V27–V32 schema and cannot create or alter tables. Run migrations in a private startup with outbound work disabled. Verify all checksums and then run normal replicas with `SPRING_FLYWAY_ENABLED=false`.
3. Inventory environment values using [.env.example](../../.env.example). Keep `SACHET_REPUBLICATION_APPROVED`, `CUSTERRA_CLIMATE_ARCHIVE_ENABLED`, `CUSTERRA_WEBHOOK_ENABLED`, `NOTIFICATIONS_ENABLED`, `MONITORING_ENABLED` and `CUSTERRA_JOURNEY_AREA_MONITOR_ENABLED` false for the first isolated smoke. Use `CUSTERRA_NHC_ENABLED`, `CUSTERRA_HISTORICAL_FLOOD_ENABLED` and `CUSTERRA_NATIVE_SESSIONS_ENABLED` deliberately. Keep `CUSTERRA_ORGANIZATION_TRAVEL_ENABLED=false` until testing the travel queue with authorized journeys. Use a dedicated operations credential with no access from public ingress.
4. Verify staging-only certificate trust, host binding, cookies, CSRF, bearer rotation and revocation, request limits, provider attribution, cold fetch limits, tenant isolation, export restrictions, feature access and source freshness. Confirm NHC empty versus unavailable states and archived source labeling. Start one worker at a time and verify the database lease and retry semantics before increasing replicas.
5. Take an authenticated encrypted pre-migration archive to independently administered private storage. Restore into a separate destination and compare table content digests, role permissions and application smoke. Rehearse the previous version against a disposable restored V32 clone. If compatibility fails, use the previous image with a restored pre-migration database in a separate instance. Leave completed migration history intact on the candidate database.
6. Verify dashboards for unexpected API 5xx, memory and OOM events, provider quotas and latency, queued webhook/family/organization work, database connection saturation, lease expiry and notification status. Collect matching correlation IDs from Next.js and Spring. Set ownership and escalation for each alert. Run the full workload on approved staging before public access and record ingress, TLS, authorized external delivery and release acceptance.

For the private API runtime use the following staging values with the certificate mounted read-only. Supply database and operations credentials separately through the staging secret manager. The migration task uses the same profile and CA with its dedicated migration credentials and `SPRING_FLYWAY_ENABLED=true`.

```dotenv
SPRING_PROFILES_ACTIVE=production
SPRING_FLYWAY_ENABLED=false
SERVER_ADDRESS=0.0.0.0
SERVER_PORT=8080
SESSION_COOKIE_SECURE=true
CORS_ALLOWED_ORIGINS=https://STAGING_HOST
DB_URL=jdbc:postgresql://STAGING_DB_CERTIFICATE_HOST:5432/STAGING_DB?sslmode=verify-full&sslrootcert=/tls/root.crt
PUBLIC_REQUESTS_PER_MINUTE=120
MONITORING_ENABLED=false
NOTIFICATIONS_ENABLED=false
SAVED_LOCATION_MONITORING_ENABLED=false
CUSTERRA_ORGANIZATION_REPORTS_ENABLED=false
CUSTERRA_ORGANIZATION_TRAVEL_ENABLED=false
CUSTERRA_JOURNEY_AREA_MONITOR_ENABLED=false
CUSTERRA_WEBHOOK_ENABLED=false
CUSTERRA_WEBHOOK_POLLING=false
CUSTERRA_SHARED_SOURCE_CACHE=false
SACHET_REPUBLICATION_APPROVED=false
CUSTERRA_CLIMATE_ARCHIVE_ENABLED=false
CUSTERRA_HISTORICAL_FLOOD_ENABLED=true
CUSTERRA_NHC_ENABLED=true
CUSTERRA_NATIVE_SESSIONS_ENABLED=true
```

During the migration startup disable outbound provider access at the network. For the first authorized multi-replica provider exercise, enable the PostgreSQL shared cache only for NWS and EONET. NHC uses a separate per-process cache with a three-minute refresh on success and a 30-second retry interval on failure. Record the actual rate and source coverage before scaling replicas. The benchmark raises the public rate limit for its controlled loopback source. Use representative client identities when checking the staging ingress rate limit.

Use the protected `/api/internal/operations/workers` and `/api/internal/operations/workload` endpoints for worker execution and current workload. Private operational checks can also use aggregate queue state from a read-only database session. Use a principal scoped to the relevant state and timing columns. A claimed travel or webhook job past its lease needs investigation. A family send becomes uncertain after the existing 60-second lease window.

```sql
SELECT count(*) FILTER (WHERE next_run_at <= now() AND lease_until IS NULL) AS travel_due,
       count(*) FILTER (WHERE lease_until <= now()) AS travel_expired_lease
FROM organization_travel_portfolio;

SELECT count(*) FILTER (WHERE state = 'PENDING' AND available_at <= now()) AS webhook_due,
       count(*) FILTER (WHERE state = 'LEASED' AND lease_until <= now()) AS webhook_expired_lease
FROM webhook_delivery;

SELECT count(*) FILTER (WHERE status = 'PENDING' AND available_at <= now()) AS family_due,
       count(*) FILTER (WHERE status = 'SENDING' AND updated_at < now() - interval '60 seconds') AS family_expired_send,
       count(*) FILTER (WHERE status = 'UNCERTAIN' AND updated_at >= now() - interval '15 minutes') AS family_recent_uncertain
FROM family_notice_delivery;
```

## Acceptance measurements

Use `scripts/benchmark-split-services.py` and the previous combined-service harness. Record image digests, actual sustained elapsed time, rate, complete response histogram, local p95, cgroup events, and minimum headroom for each service. Exercise intentional outage and restoration separately from the unexpected-response gate. Publish at least 20 independent cold-provider measurements for each source and workload profile used in a beta performance claim, and disclose source coverage. Check candidate traffic together with seeded workers and authorized provider ingestion. The gate requires zero unexpected 5xx, zero OOM kills, zero memory-limit events, at least 15% headroom, local p95 below 500 ms and cold official-provider p95 below 10 seconds.

For the local ARM64 rehearsal, run the warmed workload with `--extended --seconds 1800 --burst 40`. That mode periodically adds synthetic travel jobs and exercises the queue across an API restart. Run the source sampler on a separate disposable preview with cold regional NWS keys and a loopback request limit adequate for the fixture. The following gate checks both records. These local checks preserve a separate hosted acceptance gate for the authorized configured sources and notification workers.

```sh
python3 scripts/benchmark-source-latency.py --origin http://127.0.0.1:STAGING_PREVIEW_PORT \
  --cold-nws cold-nws.jsonl --local-routes local-routes.json
python3 scripts/check-split-capacity.py --traffic split-traffic.json \
  --cold-nws cold-nws.jsonl --local-routes local-routes.json
```

Use the staged Prometheus rules and ensure `CusterraDatabasePoolWaiting` reaches the private on-call destination. It triggers when connection requests wait for at least two minutes while pool utilization is at least 90%. Check pending connections, active transactions and worker traffic before changing the pool size.

Use the [provider and owner actions](cycle-6-provider-actions.md) to decide which integrations the approved staging exercise can enable. Obtain hosted acceptance before public beta.
