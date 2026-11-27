# Cycle 5 controlled staging acceptance

Approval is required for staging. The available verification targets are local Docker and disposable PostgreSQL. The historical free Render blueprints have an older branch and a 512 MiB combined plan. Use an independently authorized environment with sufficient capacity.

## Source and images

The tested web/API source is local commit `89fa48a`. Later Cycle 5 commits add SDKs, mobile, research and documentation outside the deployed runtime. The combined ARM64 image hash begins `sha256:f908962d02e1ef626cb093fd51ca4a6c9fe48a06b8101b96c84faa67df9ee27e`. This is the local Docker manifest-list identity. Save the delivered registry digest after copying to an approved staging registry. A build for a different architecture requires architecture-specific runtime verification. Preserve the existing Cycle 4 image and the pre-migration backup during rehearsal.

```sh
git worktree add --detach ../custerra-stage-build 89fa48a
cd ../custerra-stage-build
git rev-parse HEAD
docker build --platform linux/arm64 -f infrastructure/Dockerfile.demo -t custerra:cycle5-staging .
docker image inspect --format '{{.Id}} {{.Architecture}}' custerra:cycle5-staging
docker build --platform linux/arm64 -f infrastructure/Dockerfile.frontend -t custerra-web:cycle5-staging .
docker build --platform linux/arm64 -f infrastructure/Dockerfile.backend -t custerra-api:cycle5-staging .
docker build --platform linux/arm64 -f infrastructure/Dockerfile.ml -t custerra-research:cycle5-staging .
```

For deterministic rebuilds, record each base-image digest from the build log and retain or mirror those inputs and all resolved dependencies alongside the release. Repository Dockerfiles apply current distribution package updates. Rebuilds at another date can produce a different digest. Record SBOMs and rerun the image advisory gate on the exact registry artifact.

## Database and deployment configuration

1. Provision a dedicated PostgreSQL 17 staging database on the approved platform. Use the certificate DNS hostname. Supply JDBC `sslmode=verify-full` and a CA trust chain. Restrict its network to the authorized callers. A hosting provider's private hostname needs to match its usable certificate.
2. Use a dedicated staging migration role, runtime role, and read/export role. Only the migration role owns the schema and can run DDL. Restrict database access for staging roles and grant the runtime role the application DML it requires. Rotate credentials through the platform secret store.
3. Use V1–V26 without edits. Before deploying, take a checked encrypted archive and complete an isolated backup restoration. Validate Flyway checksums and verify every table and ownership scope. Use only synthetic accounts for application acceptance. The standard archive and authenticated envelope commands are documented in [database recovery](../backup-and-recovery.md).
4. Apply migrations with the candidate and migration identity while the route is private and workers are disabled. Stop that process once V26 validates. Start the live candidate with only the runtime identity and set `SPRING_FLYWAY_ENABLED=false`. Verify actual startup and denied DDL using the least-privileged role. Repeat this migration procedure separately on every upgrade.
5. Use a trusted HTTPS ingress endpoint with an exact origin, forwarded protocol handled by the platform, secure cookies and one API process until sessions are shared. The combined process exposes Next only. In the split architecture, point Next's server-side `BACKEND_INTERNAL_URL` at the private API. Keep the research service private and independent.

Treat the following as an operator-managed environment, with credentials injected from the secret store and the actual staging origin substituted.

```dotenv
SPRING_PROFILES_ACTIVE=production
SPRING_FLYWAY_ENABLED=false
SESSION_COOKIE_SECURE=true
CORS_ALLOWED_ORIGINS=https://STAGING_HOST
DB_URL=jdbc:postgresql://STAGING_DB_CERTIFICATE_HOST:5432/STAGING_DB?sslmode=verify-full&sslrootcert=/tls/root.crt
DB_USERNAME=runtime_role
DB_PASSWORD=provided_by_secret_store
OPS_TOKEN=provided_by_secret_store
MONITORING_ENABLED=false
NOTIFICATIONS_ENABLED=false
SAVED_LOCATION_MONITORING_ENABLED=false
CUSTERRA_ORGANIZATION_REPORTS_ENABLED=false
CUSTERRA_WEBHOOK_ENABLED=false
CUSTERRA_WEBHOOK_POLLING=false
CUSTERRA_SHARED_SOURCE_CACHE=true
SACHET_REPUBLICATION_APPROVED=false
CUSTERRA_CLIMATE_ARCHIVE_ENABLED=false
```

For example, on an already-authorized Docker staging host, run the recorded image digest in the approved network and use the existing HTTPS relay. Replace all placeholders first.

```sh
docker run -d --name custerra-cycle5-staging --network APPROVED_STAGING_NETWORK \
  --memory 2048m --cpus 1 --stop-timeout 40 --env-file /secure/staging.env \
  -v /secure/staging-db-ca.crt:/tls/root.crt:ro \
  -p 127.0.0.1:10000:10000 REGISTRY/CUSTERRA@sha256:VERIFIED_DIGEST
curl --fail --silent https://STAGING_HOST/health
```

The 2 GiB allocation met the measured local traffic and memory gates. The 1.5 GiB run had an unexpected exposure 503. Final sizing depends on the remaining cold-source, tenant worker and hosted capacity gates. When running PostgreSQL independently, account for RAM, caches, storage, I/O latency, maintenance connections and backup retention. Use the split smoke figures only to start sizing calculations.

## Verification and rollback

| Gate | Evidence required on the approved environment |
| --- | --- |
| Image, migration and ingress | Store source SHA, image manifest and platform digests, startup logs, V1–V26 checksum validation, real HTTPS readiness, secure-cookie attributes, scoped login and CSRF, private monitoring and no direct API exposure. |
| Resource sizing | Test both allocations with at least 1,800 seconds of steady traffic and a burst. Require zero unexpected 5xx, zero limit events and OOM kills, 15% peak headroom, local p95 below 500 ms and cold official-source p95 below 10 seconds from repeated independent cold samples. Add ingestion and notification concurrency and store a separate database budget. |
| Provider evidence | Use the checksum-verified NOAA catalog, authorized source credentials, throttling, provenance and explicit partial/stale coverage. Exercise upstream timeout, cache refresh and recovery. Confirm the separate NHC and CEMS research collectors have the intended source rights before expanding operational scope. |
| Sandbox, family and organization | Create synthetic users in different tenants. Verify key-environment isolation, reports and audit access, family acknowledgement, revocation and failure behavior. Compare browser delivery acceptance against an actual opted-in device. |
| Webhook receiver | Confirm the HTTPS host is approved, network access is restricted, ownership verifies, HMAC succeeds and rotation, replay and revocation work against the receiver's own durable ID store. Open the per-user controls only after this test. |
| Monitoring and backup | Confirm private Prometheus collection, queues and error/latency alerts. Pick an on-call owner and named escalation contact. Test a controlled database pause and application restart. Store an encrypted pre-release and recurring archive in an independent approved location with an operator-controlled recovery key and a tested restoration. |

If a gate fails, preserve counters and scoped logs, pause webhooks and outbound notifications, and stop worker pollers before replacing the candidate. Leave applied SQL intact. Use the previous image only after testing it against a V26 restored clone with outbound work disabled. If it cannot start against V26, restore the pre-migration archive into a separate instance and verify it before an approved cutover. Capture the duration and accepted data-loss window. The staging and privacy owners should sign off before enabling external traffic or restoring outbound work. [Incident response](../deployment.md#incident-response) · [Provider rights register](provider-licensing.md) · [Privacy review](privacy-review.md) · [Webhook setup](../webhooks.md)
