# Milestone 26 — Release hardening and readiness

Local engineering verification completed November 1, 2026. **Production acceptance is pending.** No deployed database, DNS, hosting plan, live secret, continuous polling or real notification settings changed.

## Implemented

- V11 adds per-key `nearby`, `location`, and `route` permissions. Scope failures are rejected before quota/provider work; rotation preserves permissions. Existing keys and omitted scopes preserve their previous three operations. Ownership, hashed credentials, expiration/revocation, organization-wide atomic quotas, accounting and provenance remain covered.
- Web `/health` now checks the API's database-aware readiness with a three-second timeout, no cache and minimal 200/503 bodies. An unconfigured/unreachable API or failed database cannot leave web readiness UP. API `/api/v1/health` remains process-only; use `/health` or `/actuator/health/readiness` for dependency readiness.
- Security patch updates: Spring Boot **4.0.9**, Next.js **16.4.3**, Zod **4.6.7**. These preserve the existing framework branches. Boot's supported dependency set updates Spring, Tomcat, JDBC, Jackson and logging libraries without individual conflicting overrides.
- Added `.github/workflows/verify.yml`: Java 21 compilation/tests, PostgreSQL 17 integration and V4→current migration/rollback checks, synthetic recovery, frontend lint/type/unit/build/browser, Python tests, three container builds and OSV reporting. No deployment job exists. PostgreSQL backup tools match the server major version. Workflow YAML parses; **no hosted CI run occurred**, because Git metadata/remote automation are unavailable in this workspace. The dependency job can flag the remaining development-tool findings; no clean hosted CI result is claimed.
- Bounded opt-in `LocalLoadTests`, notification dispatch load, isolated pool exhaustion/recovery and failed-migration rollback tests. Disposable container startup/security/outage/replacement rehearsal and a read-only dependency advisory lookup script are repeatable locally.

## Architecture / security

The existing Spring/Next/PostgreSQL architecture remains. No distributed queue, new production worker, paid service, billing system or disaster-prediction model was added. Existing durable SQL jobs/checkpoints and aggregate private worker/workload diagnostics remain the proportional choice for current usage. The free sleeping demo still cannot meet continuous-work objectives.

V11 is additive. OpenAPI adds 403 scope failures, and `docs/b2b-api.md` documents optional creation scopes, preserved rotation permissions and uncharged unsupported paths. Authentication mock tests now model a returned valid session cookie under the patched framework; the real HTTP test also verifies that the actual JSESSIONID changes on login. Production session/CSRF protection was not relaxed.

The original npm audit found critical Next.js and high-severity Zod matches. Patched versions were selected from [the Next advisory](https://github.com/advisories/GHSA-2464-fhr4-w9xw) and [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Maven/Python advisory matching found eight affected packages before the Boot update. The supported [Boot 4.0.9 dependency set](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.0.9/spring-boot-dependencies-4.0.9.pom) resolves those matches.

Post-update: **zero production npm advisory matches**, **zero Maven/Python matches across 173 coordinates**; 12 moderate npm development-tool findings remain, propagated from minimatch through the lint stack. A forced, breaking toolchain downgrade/override was not applied. These are dated advisory lookups, not exploitability analysis, a container/base-OS scan or independent security acceptance. Reports: [npm](verification/npm-audit.json), [runtime npm](verification/npm-runtime-audit.json), [Maven/Python](verification/dependency-advisories.json). The [OSV workflow](https://google.github.io/osv-scanner/github-action/) reports remaining matches rather than hiding them.

## Verification

Final source-identical Java 21/Boot 4.0.9/PostgreSQL 17.10 run: **205 discovered, 202 passed, zero failed/errors, three skipped** (GDACS, FIRMS and real Web Push live smoke). Includes fresh V4→V11 upgrade, unchanged legacy data/ownership, repeat migration and deliberate V999 SQL failure rollback. Failed migration left no partial table or broken migration history. The complete suite's source snapshot was hashed and matched the workspace. Generated class duplicates repeatedly appeared in the synced Desktop build directory; the final clean run used `/tmp/custerra-v2-verification/backend`, with no source difference.

Frontend: lint, TypeScript, production build, **27 unit tests** and **26 Chromium tests** passed after the security updates. Python: **5 passed**. API, web and private research containers built successfully; the final API/web image pair passed actual HTTP registration/login/session/CSRF, owned inbox, API-key issuance/accounting/revocation and logout on a disposable database. No public provider was loaded or queried during load/recovery rehearsals.

### Controlled load results

Eight simultaneous MockMvc requests per category, one batch each, real PostgreSQL and security/filter chains, simulated provider observations. Route geometry and risk evaluation use the actual services. This measures in-process application handling, **not network latency, sustained throughput or a production SLO**. With only eight samples, p95 is effectively the maximum. Machine-readable measurements: [request load](verification/local-load-results.json), [dispatch load](verification/notification-load-results.json).

| Category | Requests / concurrency | p50 ms | p95 ms | Failures |
| --- | ---: | ---: | ---: | ---: |
| Nearby evidence | 8 / 8 | 10.69 | 10.89 | 0 |
| Route assessment | 8 / 8 | 7.69 | 7.76 | 0 |
| Location risk | 8 / 8 | 16.05 | 16.70 | 0 |
| Password login | 8 / 8 | 592.74 | 599.95 | 0 |
| Saved journey writes | 8 / 8 | 13.42 | 13.51 | 0 |
| Notification inbox | 8 / 8 | 4.34 | 4.38 | 0 |
| B2B evidence | 8 / 8 | 9.16 | 13.22 | 0 |

Twenty synthetic deliveries with four workers and a simulated 5 ms gateway completed in **47.95 ms**, with zero duplicates/failures. Existing tests cover quota-window exhaustion, simultaneous last-slot reservation, retries, stale leases, uncertain outcomes, multi-device expiry, preferences and provider failures. An isolated two-connection Hikari pool rejected its third checkout within the tested 200 ms–3 s bound at a configured 250 ms timeout; releasing connections restored successful acquisition. This does not certify the production ten-connection pool under sustained saturation.

### Recovery results

| Scenario | Actual local evidence | Limit |
| --- | --- | --- |
| Database unavailable | Final web readiness returned minimal 503; returned UP after DB restart; **1.225 s** stop-to-recovery in this small rehearsal | No hosted/network-scale outage evidence |
| Provider unavailable | Deterministic failure/partial/freshness/backoff tests pass | No real FIRMS outage/rate-limit test |
| Worker restart | Persisted execution/lease reconstruction tests; ambiguous send remains UNCERTAIN without blind resend | No always-on worker uptime evidence |
| Invalid migration | Transactional V999 failure rolled back; V11 history validates | Rollback is not editing/deleting applied migrations |
| Notification service failure | Simulated transient/expired/ambiguous outcomes and concurrency pass | No physical cross-device receipt matrix |
| Lost cache | Expired/missing/corrupt offline copies fail closed; disconnected reload verified; provider caches rebuild on demand | Browser storage can be removed by the browser |
| API container replacement | Final image pair recovered in **4.804 s**; synthetic account-row digest unchanged, zero observed account-row loss | Does not establish whole-database RPO or uptime |
| Verified archive restore | V11 all-table digest equality, source unchanged, corrupt/remote/populated refusals; **0.397 s** restore, **1.731 s** complete drill, zero observed row loss | Tiny synthetic data; no live export/encryption/upload/network transfer |
| Restored application | Additional **26 passed**, zero failed, one load-only case skipped, against restored V11 fixtures | Never run integration tests on a production-data restore |

Reports: [container rehearsal](verification/container-rehearsal.json), [recovery](verification/backup-recovery.json), [final test counts](verification/test-summary.json). All disposable container/network/volume resources were removed. Local archive artifacts are temporary inspection material, not an independent durable backup. The backup manifest's original pending flag is not rewritten; the separate verification report records synthetic application acceptance.

## Observability and proposed objectives

Private Prometheus HTTP/provider latency histograms, JVM/process/database pool signals and aggregate `/api/internal/operations/{providers,workload,workers}` are available. Workload includes active/due/degraded journeys, oldest successful check/creation, pending/due/failed/uncertain deliveries, expired leases and oldest pending time. Worker execution state survives restart. Owned `/api/v1/developer/usage` and SQL usage records expose quota reservation/status/duration. HTTP 429/5xx rates can be graphed from request metrics. No coordinate, raw provider payload, credential or push-endpoint label is needed for these dashboards. Restrict scrape credentials and network access.

Container restart counts and independent availability require host/platform telemetry; no external scrape, alert receiver, durable dashboard store or on-call notification was configured. Provider state is process-local and resets on restart. Logs use bounded event fields/request correlation; existing application logs are not a centralized JSON logging service. Metrics availability does not establish an operating monitoring program.

All following values are **proposed acceptance targets**, not achieved claims:

| Objective | Proposed measurement / target | Acceptance evidence still needed |
| --- | --- | --- |
| API availability | 99.5% of eligible, under-quota valid requests avoid 5xx/timeouts over rolling 30 days, plus independent dependency-readiness probes | Always-on hosting, external probes and 30-day observation |
| Request latency | p95 owned reads <500 ms; scoped external assessments <5 s over a week, tracked separately by operation | Sustained hosted measurements; request-wide deadlines/provider budgets need further work |
| Hazard retrieval freshness | 95% of eligible checks retrieve available sources within 15 minutes; preserve publication/retrieval age separately | Configured sources, source-specific budgets and outage reporting; no completeness guarantee |
| Monitoring delay | 95% of enabled active journeys checked within 10 minutes of due time | Durable always-on execution and backlog measurements |
| Notification dispatch | 95% of eligible queued notices reach a recorded first dispatch outcome within two minutes | Queue/gateway capacity and real operator monitoring; acceptance is not device receipt |
| Backup recovery | RPO ≤24 hours, RTO ≤4 hours on a representative isolated restore | Scheduled encrypted independent backups, full restore/key recovery and cutover rehearsal |

## Licensing and commercial acceptance

Current primary-source review is a release input, not legal approval. USGS observations remain the only B2B data scope. Every provider's linked resources/third-party content must retain its own rights review; data access is not a blanket resale right.

| Dependency | Current reviewed restrictions / attribution | Commercial/capacity gate |
| --- | --- | --- |
| USGS catalog | [Credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) distinguish USGS public-domain work from marked third-party material; bounded catalog access and provenance retained | Review third-party content, redistribution and operational request budget |
| NASA FIRMS | [Area API](https://firms.modaps.eosdis.nasa.gov/api/area/) uses MAP_KEY/product/date/bounds and transaction limits; thermal observations require proper source interpretation | Current complete NASA data-use page returned 403 during review; license/redistribution and real key acceptance pending |
| GDACS | [Terms](https://www.gdacs.org/About/termofuse.aspx) explain uncertain automated advisories and official-authority precedence | Review underlying linked-source rights, redistribution and recent-feed incompleteness |
| Open-Meteo weather/geocoding | [Terms](https://open-meteo.com/en/terms) limit the free API to non-commercial usage, require attribution and publish call budgets | Any commercial plan/cost requires separate approval; no subscription was purchased |
| FOSSGIS routing / OSM-derived route data | [Routing policy](https://routing.openstreetmap.de/about.html): attribution/identification and restricted request rate; OSM-derived data rights remain relevant | Shared multi-replica budget, commercial capacity and output-redistribution review |
| OpenStreetMap tiles | [Tile policy](https://operations.osmfoundation.org/policies/tiles/): visible attribution, normal browser caching/referrer, no bulk/offline prefetch; best-effort service | No tile download feature added; higher-scale hosting/provider arrangement pending |
| UCI research dataset | Provenance and CC BY 4.0 attribution in [methodology](../research/methodology.md) | Dataset license does not establish model validity or global incident coverage |

No payment processor, paid plan sale, DNS change, secret rotation or commercial entitlement was enabled.

## Readiness decision / next work

| Category | Decision |
| --- | --- |
| Local engineering implementation | Verified within the documented bounded fixture scope |
| Independent security review | Pending; moderate development advisories and base-image/OS review remain |
| Data provenance | Documented; current full FIRMS terms and linked-resource rights remain pending |
| Scientific limitations | Documented; model remains RESEARCH_ONLY |
| Operations/recovery | Locally exercised; no sustained hosted SLO, independent backup storage or on-call acceptance |
| External services/devices | FIRMS live/nonempty rows, current deployment/provider acceptance and physical push-device matrix pending |
| Hosted CI / deployment acceptance | Not executed; source publishing/authorized rollout and actual platform checks pending |
| Commercial/legal | Pending; no paid launch authorized |

Highest priority is an authorized encrypted export and restore verification of the reportedly expiring **November 24, 2026** free database. Next obtain deployment/always-on budget decisions, prove hosted CI, configure private observability/backups, validate external providers/devices, then review licensing and deploy under separate authorization. No additional milestone is represented as a fully accepted production launch.
