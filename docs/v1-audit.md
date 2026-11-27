# Milestone 21 — Custerra V1 audit, recovery and stability

Audit date: October 31, 2026. This report describes actual local inspection and verification; it is not live production acceptance or a penetration-test certification.

## Implemented

- Preserved the existing feature modules and migrations V1–V7. Added explicit backup/integrity/local restore tooling and a synthetic recovery drill.
- Fixed production database TLS validation: exact parsed parameters replace substring matching; duplicate parameters and certificate-verification overrides fail startup.
- Disabled automatic redirects across shared provider transport, USGS and Open-Meteo. An upstream redirect now fails visibly instead of accessing an unintended destination.
- Added authenticated aggregate workload diagnostics at `GET /api/internal/operations/workload`: active/due/degraded journeys, last-check age evidence, pending/due/failed/uncertain deliveries and expired leases, with worker enablement flags. Database failures propagate rather than returning fabricated healthy counts.
- Added the user-supplied original Custerra logo to the explorer masthead and site metadata, preserving its pixels; aligned primary ink to its navy color. Source attribution: logo supplied by the project owner, October 31, 2026.

## Architecture and preservation

`backend/` is feature-oriented Spring Boot 4 with Java 21, JPA/JDBC, PostgreSQL and Flyway. `frontend/` is Next.js 16/React 19 with runtime Zod validation, Leaflet and a bounded offline reader. `ml-service/` is a separate retrospective research service. Containers and Render templates exist in `infrastructure/` and the root Blueprint. Empty scaffold classes remain unimplemented placeholders, not competing active code.

No `.git` directory or applicable AGENTS.md exists in this workspace. Git status, unstaged changes and a local commit ID therefore cannot be determined. A pre-edit SHA-256 source inventory was saved outside source in `/tmp/custerra-m21-before.json`; no repository reset or initialization occurred. `.env` and `.env.push` are present with restrictive permissions and ignored; their values were neither inspected nor printed. No credentials were copied to source. Deployment record identifies hosted commit `88bfc649e5038e172e25d02da3db3daebbc4dcd1` and Render deployment `dep-dbiaeqbncjis73aq7rag`; that historical record does not establish that current local files match deployed source.

No new database migration or consumer API change in Milestone 21. New operational endpoint remains behind the separate operations token and is inaccessible through the frontend's `/api/v1` proxy.

## Findings

| Area / classification | Severity | Evidence and action |
| --- | --- | --- |
| Expiring free database — deployment-dependent, unresolved | High | Deployment documentation reports November 24 expiry and no managed backups. Local recovery tools tested; no authorized live export or independent durable copy exists in this work. |
| TLS configuration guard — security-sensitive, fixed | Medium | Previous `db.contains("sslmode=verify-full")` accepted misleading parameter values/duplicates. Exact validation and regression cases added; known JVM trust-store factory remains accepted. |
| Provider redirect behavior — security-sensitive, hardened | Medium | Default JDK-backed GET transport could follow redirects. Shared no-redirect factory now covers all adapters; regression checks the prepared connection. Provider base URLs remain trusted operator configuration, not user-supplied URLs. Egress allowlisting remains a deployment control. |
| Local package build — broken stale output, recovered | Medium | Ordinary package failed on `NaturalCalamitiesApplication 2` in generated classes. `mvn clean verify` removed stale build products and packaged successfully; no source deletion or entry-point workaround. |
| Sessions / CSRF / ownership — working and locally verified | High impact if regressed | Spring Security session fixation protection, BCrypt cost 12 and UTF-8 password bounds, CSRF on consumer mutations, owned journey/history/notification queries, secure production cookies. Database/API tests pass. Password recovery remains absent; restart invalidates in-memory sessions. |
| Web Push — working locally; live/device acceptance dependent | Medium | HTTPS endpoint allowlist, no redirects, owned subscriptions, logout/account-switch handling, bounded queue retries and UNCERTAIN outcomes after ambiguous sends. No real sends performed. Prior one-browser success does not imply delivery guarantees. |
| B2B — working locally, restricted foundation | Medium | Separate stateless security chain, random hashed credentials, expiry/revoke/rotate, organization row locks and atomic shared quotas. Existing DB tests pass. Endpoint family is the current fixed permission boundary; configurable per-key scopes are not implemented. |
| Provider adapters — fixture-verified; live acceptance incomplete | Medium | USGS/FIRMS/GDACS use bounded payloads/timeouts; parsing, source failure, revision and unknown semantics tested. FIRMS MAP_KEY live verification remains pending. Open-Meteo licensing and provider terms require continued review. |
| Journeys — partially implemented | Product gap | Manual routes persist and monitor; generated driving geometry is still separate at this milestone. No live GPS/progress model yet. Row locks and unique notice identities support deduplication; full route is monitored. |
| Reliability — locally verified with operational limits | Medium | Readiness includes DB; liveness remains separate. Existing provider latency/failure metrics and job counters preserved; new durable backlog snapshot fills diagnostics gap. No independent provider uptime probe or live collector/alert service configured. |
| Rate limiting / resources — working but limited | Medium | Public/auth peer limiters are bounded in-process; reverse proxy shares peer identity. Body limits, provider payload limits, query bounds and pool limit 10 exist. Historical tables need reviewed retention; aggregate workload queries need monitoring as data grows. |
| Research — experimental | Scientific | Retrospective Algerian fire-label classifier has geographic/time holdout, provenance, baseline and calibration artifacts. Three Python tests pass. No operational forecast/earthquake prediction; no live notification connection. |
| Deployment / CI — deployment-dependent / incomplete | Medium | Non-root image templates and private API architecture present; no `.github` CI pipeline or Git metadata locally. Free demo sleeps, background jobs are off, private metrics collection and managed recovery absent. Container rebuild and hosted acceptance not repeated for this milestone. |

## Security and safety review

Reviewed active security chains, current-account lookup, owned JDBC queries, CSRF and cookie settings, API-key admission/usage transactions, push validation/dispatch, public request limiting, proxy header/body boundaries, provider URL configuration and exception handling. User input does not choose provider base URLs. Push targets are restricted to supported HTTPS services and validated again before dispatch. Raw provider response errors and credentials are not returned by the normal exception contract. Database connection startup logs may identify infrastructure; access to runtime logs must remain private.

Production TLS changes are defense against operator misconfiguration; they are not a claim that an unauthenticated user could alter deployment environment variables. No other high-impact authorization bypass was confirmed in this scoped review. This is not evidence that all vulnerabilities are absent. Distributed session/rate-limit design, dependency vulnerability review, privacy retention and independent security review remain broader release work.

UNKNOWN remains distinct from LOW. Thermal observations are not promoted to confirmed wildfires. Earthquake indicators remain retrospective activity context; provider failures and incomplete evidence remain visible. Research output is not connected to operational notifications.

## Verification

- Initial clean baseline: 178 backend tests discovered, 131 passed and 47 skipped without database opt-in. Database-enabled baseline: 176 passed, two explicit live checks skipped, zero failed.
- After changes, the database-enabled suite on the restored synthetic database: 179 passed, zero failed, three skipped (the separately run fresh-database upgrade test and two live checks) on **Java 21**. The upgrade test separately passed once on Java 21 in a fresh isolated database. Combined local coverage: **180 passed**, two live checks not run. The same complete suite including upgrade also passed on the host-default Java 26; Java 21 is the supported runtime.
- Frontend: lint, TypeScript/build checks, 24 unit/service tests and production build passed. All 24 Chromium browser tests passed, including mobile, sessions, offline reader, planning and notification fixtures. Missing temporary browser binaries were restored before successful execution; failed launch attempts were environment failures, not passing tests.
- Research: three tests passed in a fresh temporary environment installed from pinned requirements. One upstream Starlette test-client deprecation warning remains. The old temporary virtual environment was incomplete and was not treated as proof of a code defect.
- Recovery: eight synthetic drill checks passed, every restored public table matched source content digests, and application tests passed against the restore. V4-to-V7 migration preserves legacy records with null ownership and paused monitoring; migration validation and repeat execution pass. Packaged Java 21 API readiness returned UP/200, DOWN/503 while the isolated database was stopped, then UP/200 after restart.
- Live verification: none performed; live Web Push and downloaded-GDACS smoke tests intentionally skipped. FIRMS and production backup remain unaccepted. No production rows, secrets, DNS, infrastructure or notification settings changed.

## Documentation and next milestone

Added this audit, [backup and recovery](backup-and-recovery.md), and [V2 roadmap](v2-roadmap.md); updated README and deployment notes. The next implementation scope is Milestone 22: generated-route persistence with full geometry, owned opt-in progress and conservative remaining-route monitoring. The live preservation action stays outstanding independently of local engineering completion.
