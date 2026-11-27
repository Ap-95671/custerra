# Isolated staging verification, monitoring and rollback package

Updated November 1, 2026. **Separate free staging is live; production acceptance remains blocked.** [Current deployment and checks](final-report.md#staging-and-providers).

## Approved isolated staging configuration

The prepared [staging Blueprint](staging-blueprint.yaml) describes the separately created `custerra-v2-staging` Docker web service in the confirmed Singapore workspace, manual deployment, source branch `acceptance/security-and-operations`, exact approved revision from the final report. Keep existing demo, main and production database unchanged.

The new service uses the existing combined application image, HTTPS Render URL, production profile, secure cookies, same-origin proxy and dependency-aware `/health`. It needs its **own empty PostgreSQL 17 database**, database role/password and verified TLS. Fresh OPS_TOKEN is generated; FIRMS/VAPID values remain blank and monitoring/dispatch disabled initially. No production accounts, session state, subscriptions or real journeys are copied. Use newly registered synthetic test accounts and public test coordinates only.

Render currently allows [only one free Postgres database per workspace](https://render.com/docs/free); the existing live database occupies that allowance. Therefore this proposal cannot assume a second free Render database. The owner selected a new **Neon Free project in Singapore**. It is independent of both the existing Render database and AbhiAI project. Render and Neon Free were confirmed; no paid plan/add-on/payment method was added. Never reuse the live DB or drop/upgrade it to make staging fit.

A free web staging service shares workspace instance hours/build/bandwidth allowances and sleeps on idle. It is suitable for bounded interactive acceptance, not continuous worker/notification reliability. Any additional spending, dedicated always-on compute or external account configuration needs authorization before creation. Staging creation was explicitly authorized; no further infrastructure beyond that scope is authorized by this file.

Current [Blueprint reference](https://render.com/docs/blueprint-spec), [health checks](https://render.com/docs/health-checks), [deploys](https://render.com/docs/deploys) and [rollback documentation](https://render.com/docs/rollbacks) were retrieved through their HTML versions after Markdown retrieval was unsupported. Syntax/schema validation and actual deployment are recorded separately. Free-plan availability is not an operational uptime guarantee.

## Actual HTTPS acceptance record

Render Free `srv-dbjnfis9v7es73akgs50`, live deploy `dep-dbjnfj49v7es73akgtdg`, source `9d044676b7abda01b68024ba9b12aadc9e323596`. URL [custerra-v2-staging.onrender.com](https://custerra-v2-staging.onrender.com). Neon Free project `icy-base-04799922`, independent PostgreSQL 17 database. [Sanitized provisioning/migrations](evidence/staging-provisioning.json), [41 HTTP checks](evidence/staging-http.json), [focused remaining-route check](evidence/staging-remaining-route.json), [browser evidence](evidence/staging-browser.json).

| Workflow | Actual staging result | Remaining limitation |
| --- | --- | --- |
| Identity/readiness | PASS: exact deploy revision, V1–V11 checksums/success, HTTPS readiness/liveness, private diagnostics denied | No retained immutable release/rollback image |
| Authentication | PASS: two synthetic accounts, login/logout, cookie flags/session rotation, CSRF denial, cross-account journey/history denial | Actual elapsed idle expiry/account-switch matrix incomplete |
| Location | PASS: live geocoder, public USGS map/evidence, partial/unavailable source states and attribution | Weather FAIL: upstream 502; FIRMS unconfigured; GDACS can report busy |
| Routes | PASS: real Berlin/Potsdam lookup, OSRM route, full saved geometry and UNKNOWN exposure | No safe-travel or affected-area validation |
| Journeys | PASS: save, activate, synthetic progress, exact remaining suffix, manual repeated checks, pause/resume, complete/cancel | Checks had no notices; positive-event generation/dedup remains unverified; worker disabled |
| History/API/notification prefs | PASS: owned history, preference roundtrip, scoped key denial, quota/revocation | No real notification delivery |
| Offline browser | PASS: 906 vertices retained, saved copy readable, seven-day expiry displayed, sign-out clears copies | Viewer tested online; actual disconnection/elapsed expiry not run |
| Device push | NOT PERFORMED: provider, device receipt and native display | No VAPID/subscription or permission change |
| Recovery | NOT PERFORMED on actual staging | Same-image disposable fixture recovery is not compatible cross-version rollback |

HTTP suite total **40 passed / 1 failed**; additional focused geometry and browser checks passed. Public coordinates and synthetic accounts only; no production rows, subscriptions or private journeys were copied. Existing production deploy remains unchanged. No screenshots/reports were uploaded publicly.

## Prepared monitoring

[Private scrape configuration](../../infrastructure/monitoring/prometheus.yml), [six rules](../../infrastructure/monitoring/alerts.yml) and [behavior fixtures](../../infrastructure/monitoring/alerts.test.yml) cover private metrics availability, excessive API 5xx ratio (minimum traffic), repeated provider unavailability, worker exceptions, failed/retried/uncertain push dispatch and sustained JVM heap pressure. Promtool checks run without network access inside a read-only container with bounded temporary storage. Results in final report.

No receiver is configured and no operational notification has been sent. Keep the collector private/loopback-bound and its operations token in a protected mounted file; use HTTPS with verified certificates for any remote scrape. The sample `backend:8080` target is the private Docker Compose network, not a public Render address. **It does not scrape the combined free Render demo**, whose API is loopback-only and whose public proxy deliberately rejects internal/actuator paths. Do not expose metrics publicly to make this template work.

Hosted verification [41329770686](https://github.com/Ap-95671/custerra/actions/runs/41329770686) completed successfully on the final candidate: six rules pass syntax checks and four behavior scenarios exercise delays, healthy/idle sources, provider/dispatch failures, API errors, worker exceptions and heap pressure. This does not verify the receiver or any real hosted incident.

Further hosted operations need an authorized private connectivity design, collector storage/retention and receiver/on-call recipient. Add public frontend/root and dependency-readiness probes outside the service; a failed readiness probe does not identify DB failure by itself. Use protected worker/workload diagnostics for stale heartbeat, overdue journeys, queue age/leases and disabled-worker state. No metric for queue age/worker heartbeat is invented here. Host CPU/RAM/disk/DB-capacity alerts require Render/collector integration; JVM heap pressure is not total-container memory monitoring.

Current read-only Render metrics returned empty CPU/memory/request series. The control plane reports the existing old deploy live; neither result proves actual V2 application health, alert delivery or uptime. No alert subscription or existing production-service configuration changed. Bounded on-demand public-provider requests were made against the new staging service only.

## Database preservation and compatible rollback

Metadata confirms live free PostgreSQL expiry **November 24, 2026, 23:20 IST**. Free Render Postgres has no managed backups per the current free-tier documentation. No usable independent encrypted live backup has been demonstrated. The prior user deferral remains effective: no private live export, real key generation, storage transfer or restore was performed.

Existing authenticated-encryption/tamper tests pass with synthetic inputs. Hosted synthetic restore/all-table digests are evidence only for that fixture; see [recovery tooling](../backup-and-recovery.md) and Phase 27 reports. Before production, resume backup with explicit source/export authorization, independently stored encrypted archive, approved access/key custody, checksum verification and an isolated actual-data restore/application review. Do not put live private exports in Git or CI artifacts.

Rollback needs **two retained V11-compatible V2 images**, exact digest/source identities and verified migration compatibility. The old public V1 image is not an accepted rollback for generated routes/new journey states. No reverse SQL or destructive Flyway rollback. Existing ephemeral CI image IDs do not prove retrievable deployment images; retention/storage authorization remains open.

Approved staging drill: deploy baseline V2, create synthetic accounts/journeys and record migration/record digests; deploy candidate without destructive schema changes; exercise actual HTTP auth/ownership/journey paths; roll application back to retained baseline against unchanged V11 database; verify readiness, records, key revocation/quotas and sign-in. In-memory sessions may require reauthentication after replacement; do not promise uninterrupted sessions. Record elapsed times and recovery outcome. An application failure uses a compatible prior image or approved forward fix, never restore-over-live automatically.

## Production proposal status

**BLOCKED; no production rollout requested for execution.** Required before a deployment approval proposal: strict security decisions, successful hosted checks, actual HTTPS staging, live backup/key recovery, compatible rollback image/drill, bounded provider/device acceptance, operational alerts and required independent signoffs. Candidate has no new migrations. Any later proposal must name exact image/revision, environment, V1→V11 effects where applicable, rollback target and unresolved limitations; obtain explicit production approval before action.
