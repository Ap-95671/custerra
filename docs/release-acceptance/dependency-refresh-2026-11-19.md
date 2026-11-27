# Custerra acceptance refresh — 19 November 2026

Updated 20 November 2026. Application/dependency verification passed; image security acceptance remains FAILED. A single combined-image retry overcame Maven Central HTTP 429 and passed its runtime checks; its image security gate still failed. Production acceptance remains blocked. Backup remains deferred by the user.

This record continues the V2 acceptance candidate `9d044676b7abda01b68024ba9b12aadc9e323596`. The workspace also contains substantial later V3 work, including V12/V13 migrations. Those unrelated changes were preserved and were not published or deployed by this refresh. Its results must not be described as complete verification of the current V3 workspace; see the separate [V3 audit](../custerra-v3-completion-audit.md).

## Exact review candidate

Branch `acceptance/dependency-refresh-2026-11-19`; commit `a3a296936aa0f3fe13d7801fea01751344deaae0`. [Hosted verification](https://github.com/Ap-95671/custerra/actions/runs/44431694418). The [source record](evidence/dependency-refresh-source-2026-11-19.json) and [derived core manifest](evidence/dependency-refresh-core-2026-11-19.json) identify the exact Git tree and core fingerprint. Six files differ from the base, with no deleted file or history rewrite. Existing remote-only files were retained. Main remains separately identified; neither production nor staging was deployed.

## Changes and failure diagnosis

- Verified the pre-existing local Next.js 16.4.6 patch and compatible lockfile refresh, including typescript-eslint 8.73.0 / its modern minimatch 11.0.9 dependency. Retained supported ESLint 9 / JSX accessibility plugin compatibility; no forced major override or rule removal. [Official Next.js release](https://github.com/vercel/next.js/releases/tag/v16.4.6).
- Included the pre-existing test-only pool bound (three connections, zero minimum idle). The initial hosted run retained enough application-context pools to hit PostgreSQL's fixture limit. No production pool setting changed.
- The constrained pool exposed a real repository issue: journey row mapping fetched checkpoints while the parent JDBC query retained its connection. Concurrent reads could occupy the pool and then wait for additional connections. Journey lookup, monitoring lookup and list now hydrate checkpoints only after the main query has returned. Ownership predicates, ordering, checkpoint payloads, generated geometry and transaction boundaries are preserved.
- Added a real PostgreSQL regression using a pool of **one** connection, checking all three journey-read paths, checkpoint equality and released connections. The existing eight-request concurrent journey/load test and explicit pool-exhaustion test were retained. The intermediate hosted backend run passed **206 tests, three opt-in skips, zero failures/errors** (209 discovered). The final exact-revision backend also passed 206 tests, with three opt-in skips and zero failures/errors (209 discovered); the single-connection regression is confirmed in its JUnit artifact.
- Applied the pre-existing local OpenTelemetry API **1.45.2** pin. The current scan identified CVE-2026-126360 / GHSA-mf5v-w3w3-f6cg in 1.45.1; the maintainer documents 1.45.2 as patched. This is a supported patch within the existing dependency. [Maintainer advisory](https://github.com/open-telemetry/opentelemetry-python/security/advisories/GHSA-mf5v-w3w3-f6cg), [pre-fix scan](evidence/osv-pre-fix-2026-11-19.json).

The current pre-patch OSV report contains only the OpenTelemetry finding. It no longer reports the historical minimatch 3.1.5 match; no ignore, severity change or scanner waiver was configured. The final strict OSV gate PASSED with zero reported findings after the supported patch. Strict HIGH/CRITICAL image gates, including unfixed packages, remain enabled. Build success is not container security acceptance.

## Hosted results and evidence

Exact candidate run [44431694418](https://github.com/Ap-95671/custerra/actions/runs/44431694418): backend, frontend, research, source-secrets, strict dependency scan and backend image gate passed. Web and research image gates failed on HIGH/CRITICAL occurrences. The combined build first failed on Maven Central HTTP 429 while resolving the Boot parent, before any runtime experiment; one job-only retry on 20 November successfully built the image and passed the controlled runtime experiment. The first attempt supplies no runtime evidence.

| Check | Actual result |
| --- | --- |
| Backend / PostgreSQL | 206 passed, 3 opt-in live skips; no failures/errors |
| One-connection journey regression | PASS for owned lookup, monitoring lookup and list, with checkpoint equality and no checked-out connection afterward |
| Existing bounded load / exhaustion / migrations | PASS; eight concurrent requests retained, no test assertion weakened |
| Frontend | Lint/build/type checks, 27 unit and 26 Chromium browser tests passed; npm install reported zero vulnerabilities |
| Research | 5 passed, one existing warning |
| Script tests | 12 passed |
| Source secret scan | PASS; zero artifact findings in this snapshot |
| Strict OSV | PASS; SARIF contains zero findings |
| Backend image | Gate passed; 0 high/critical, 54 medium, 11 low |
| Web image | Gate FAILED; 1 critical, 37 high, 100 medium, 87 low, 7 unknown |
| Research image | Gate FAILED; 47 high, 103 medium, 67 low, 7 unknown |
| Combined image / resource rehearsal | Build and runtime PASS on retry; image gate FAILED: 1 critical, 37 high, 100 medium, 87 low, 12 unknown |

The [artifact summary](evidence/dependency-refresh-artifacts-2026-11-19.json) preserves image identities, exact advisories, synthetic load/recovery measurements and JUnit counts. All seven retrieved ZIPs matched GitHub's recorded SHA256 digests. Images were not downloaded locally. The web/research HIGH/CRITICAL report entries list no upstream fixed version; existing strict gates remain enabled, including unfixed packages. Counts are package/advisory occurrences, not independently established exploitability. Source upgrades, base refresh and advisory-database changes all affect comparisons with November 1; no claim attributes every reduction to the application patch.

The retried combined image ran at **512 MiB / 0.15 CPU**, with PostgreSQL in a separate container. Readiness returned 503 during the database outage; database stop-to-readiness recovery was **10.394 s** and same-image application replacement-to-readiness was **108.764 s**. All public-table digests remained equal, zero synthetic-row loss was observed, OOMKilled was false, and one memory snapshot was **320.6 MiB**. HTTP proxy/session/CSRF/inbox/B2B checks and all three applicable no-network runtime-tool checks passed. Eleven fixture migrations were present. No public provider request or real push was sent by the experiment. Its invocation-created containers, networks and volume were removed by the harness cleanup. These are single synthetic trials, not a production SLO or cross-version rollback.

The final run has **six successful jobs and three failed image gates**. All web, research and combined-image high/critical occurrences lack a listed fixed version in these scanner reports. They remain release blockers for supported remediation or qualified image-specific applicability review. No severity downgrade, ignored-unfixed option or scanner exception was introduced.

BuildKit exports an index, manifest and config digest for the combined build. Docker inspection/runtime record the index while Trivy records the config. The [same-job export evidence](evidence/demo-build-identities-2026-11-20.json) ties those identifiers together. Build identities are retained in the report; deployable image archives were not published or retained on the Mac. A retrievable immutable compatible rollback image is still required before production rollout.

This run establishes engineering evidence within its defined scope. No qualified independent security audit, legal approval, scientific validity or production service level is claimed. The backend image retains medium/low findings despite clearing the configured high/critical threshold.

## Existing staging: current bounded checks

Render's existing free staging service remains on `9d044676b7abda01b68024ba9b12aadc9e323596`, deploy `dep-dbjnfj49v7es73akgtdg`, auto-deploy off. Read-only control-plane inspection confirmed it was not suspended. No service setting, database, key, subscription or billing configuration changed.

Initial readiness (55-second bound) and Berlin weather (25-second bound) requests timed out. After warmup, one final readiness request returned **200 / UP in 0.833 s**, and one public Berlin weather request returned **200 in 3.388 s**, explicitly **MODELED_WEATHER, stale=false, partial=false**, with validAt `2026-11-19T00:30:00Z`. The old weather failure did not reproduce in that warmed snapshot. These are separate November 19 checks, not a rerun of the historical 41-check suite. Two weather attempts total; no continuous provider polling.

A bounded Render metric sample showed CPU at its 0.15 limit during startup, then lower usage, with one memory sample of 338,833,400 bytes against approximately 512 MiB. This supports a cold-start explanation; no uptime/SLO or latency percentile is inferred. [HTTP evidence](evidence/staging-probe-2026-11-19.json), [metric snapshot](evidence/staging-metrics-2026-11-19.json).

## Scope and remaining acceptance

Hosted runners perform heavy builds and scans. No image archive or additional full checkout is retained on the Mac. Internal acceptance evidence remains local. No live database record was queried or exported; no backup/recovery key/network allowance was created; the user's deferral remains effective.

Current image findings need supported remediation or independent applicability review. Application/dependency checks are accepted only within this bounded candidate and dated scanner scope. No ignored CVE is introduced. Physical-device notification display, FIRMS/other live coverage, collector/alerts, immutable compatible rollback, independent security/privacy/licensing review and production remain governed by their separately dated acceptance records. This bounded refresh does not silently mark those gates complete or repeat earlier live actions.

Final [verification summary](evidence/dependency-refresh-verification-2026-11-20.json). Production and staging deployment IDs and main were unchanged at final inspection. Backup remains explicitly deferred; no live private rows, credentials or recovery material were accessed by this refresh.
