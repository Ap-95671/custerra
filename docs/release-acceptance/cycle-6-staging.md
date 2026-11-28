# Controlled Cycle 6 staging

28 November 2026

The split-service candidate runs Next.js, Spring Boot, PostgreSQL 17 and the separate research API. Continue to use the [Cycle 5 runbook](cycle-5-staging.md) and [encrypted recovery procedure](../backup-and-recovery.md) for TLS, database role setup, monitoring, backup envelopes, retention and incident escalation. New SQL migrations are V27–V31. Hosted acceptance needs an owner-approved target and synthetic test accounts.

## Source and images

- Build from application revision `032bf5326dc5929978e43b124a713d2f03396d76`. Subsequent verification, offline research and report commits leave that deployed application source intact. Export with `git archive <application-SHA>` into a clean build context. Record provenance, base digests, platform and build logs. The Dockerfiles use versioned tags and distribution updates, so new base and package resolutions may change the resulting digest.
- Build Linux ARM64 with `docker buildx build --platform linux/arm64 --load --label org.opencontainers.image.revision=<application-SHA> -f infrastructure/Dockerfile.backend -t custerra-api:cycle6 .`. Apply the same command with `Dockerfile.frontend` for `custerra-web:cycle6`. Use the existing `Dockerfile.ml` and the pinned, tested research image until a separate research rebuild is accepted. Build in an authorized registry only when publishing is approved.
- Local platform manifest identities for this build are API `sha256:927c7c94df06a8b18b0a6c200013bc4503cf10084366d6205a68f812d9c5b344` and web `sha256:df5e2ac72f6807e4a570b5ebc7c5369fbfeaacb56e5660d47186d8ee775b2f67`. The manifest-list digests are `sha256:eba543f24dfe3a27253976abc4b728df9ed4275f1a1f2519697a3edf4895358d` and `sha256:524a484840dcf75ccef474cec014a08a517c81d47d7a2c315daba0ccfaf7d24d`, respectively.
- The local ARM64 research and PostgreSQL 17 Alpine image identities are `sha256:c3d176f701f511e1115ad419c613edd0566edf4b2127063f09581c11cfb22ecc` and `sha256:d4bb0a8c1b7bb2e29f976d099e7bfb9a5d8858cffe9e46b35cd302cd1f1f8168`. Verify the resolved registry manifests and platform before deploying. The ARM64 rehearsal is the basis for local sizing evidence.
- Retain the Cycle 5 2 GiB combined image `sha256:f908962d02e1ef626cb093fd51ca4a6c9fe48a06b8101b96c84faa67df9ee27e` and its matching web/API rollback images. Keep the pre-migration backup and record the rollback revision and accepted recovery point.

## Configuration and sequence

1. Provision independent staging credentials, PostgreSQL and HTTPS ingress. Expose only Next.js through ingress. Set `BACKEND_INTERNAL_URL=http://custerra-api:8080` on Next.js using internal service DNS. Use the exact HTTPS staging origin in `CORS_ALLOWED_ORIGINS` and same-origin browser API requests. Expose Spring readiness and protected metrics only on the private network. Keep the research service private and separate from live warnings.
2. Set `DB_URL` to a PostgreSQL JDBC URL with `sslmode=verify-full` and the staging root CA, plus `DB_USERNAME` and `DB_PASSWORD`. Reuse the Cycle 5 migration and runtime role split. Verify that the runtime identity can use new V27–V31 application tables and cannot create or alter schema. Run migrations in a private startup with outbound work disabled. Verify all checksums and then run normal replicas with `SPRING_FLYWAY_ENABLED=false`.
3. Inventory environment values using [.env.example](../../.env.example). Keep `SACHET_REPUBLICATION_APPROVED`, `CUSTERRA_CLIMATE_ARCHIVE_ENABLED`, `CUSTERRA_WEBHOOK_ENABLED`, `NOTIFICATIONS_ENABLED`, `MONITORING_ENABLED` and `CUSTERRA_JOURNEY_AREA_MONITOR_ENABLED` false for the first isolated smoke. Use `CUSTERRA_NHC_ENABLED`, `CUSTERRA_HISTORICAL_FLOOD_ENABLED` and `CUSTERRA_NATIVE_SESSIONS_ENABLED` deliberately. Keep `CUSTERRA_ORGANIZATION_TRAVEL_ENABLED=false` until testing the travel queue with authorized journeys. Use a dedicated operations credential with no access from public ingress.
4. Verify staging-only certificate trust, host binding, cookies, CSRF, bearer rotation and revocation, request limits, provider attribution, cold fetch limits, tenant isolation, export restrictions, feature access and source freshness. Confirm NHC empty versus unavailable states and archived source labeling. Start one worker at a time and verify the database lease and retry semantics before increasing replicas.
5. Take an authenticated encrypted pre-migration archive to independently administered private storage. Restore into a separate destination and compare table content digests, role permissions and application smoke. Rehearse the previous version against a disposable restored V31 clone. If compatibility fails, use the previous image with a restored pre-migration database in a separate instance. Leave completed migration history intact on the candidate database.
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

During the migration startup disable outbound provider access at the network. For the first authorized multi-replica provider exercise, enable the PostgreSQL shared cache only for NWS and EONET. Track NHC separately and include audit evidence for any revised polling limits. The benchmark raises the public rate limit for its controlled loopback source. Use representative client identities when checking the staging ingress rate limit.

Private operational checks can use aggregate queue state from a read-only database session. Use a principal scoped to the relevant state and timing columns. A claimed travel or webhook job past its lease needs investigation. A family send becomes uncertain after the existing 60-second lease window.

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

Use the [provider and owner actions](cycle-6-provider-actions.md) to decide which integrations the approved staging exercise can enable. Obtain hosted acceptance before public beta.
