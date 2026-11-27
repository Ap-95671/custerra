# Custerra V2 — External Acceptance Report

**Historical November 1 record.** The [later technical acceptance report](../release-acceptance/final-report.md) records the subsequently created staging environment. The [November 19 refresh, finalized November 20](../release-acceptance/dependency-refresh-2026-11-19.md), records the current bounded V2 dependency and journey-read candidate. Those records supersede the corresponding earlier staging/dependency status below; the separate local V3 audit has its own scope.

November 1, 2026. Phase 27. Review candidate prepared; **NOT READY FOR PRODUCTION**. Live backup deferred by the user. New acceptance reports are local.

Runtime-hardening follow-up completed on the revision and hosted run below. npm/Yarn and pip/setuptools/wheel were removed from runtime filesystems, and all three disposable no-network runtime checks passed. Earlier scan/source evidence remains retained locally; current results supersede it.

## 1. Executive summary

**Local Engineering Complete:** the scoped Phase 27 fixes, preparation and controlled verification described here are complete. This does not imply every requested external acceptance gate is complete. Existing architecture, original Custerra logo, API contracts and navy/orange branding are preserved.

**Externally Verified:** the private candidate ran on GitHub-hosted machines; eight jobs passed, including current tests, all four container builds, secret scan and synthetic resource-constrained recovery. Bounded real keyless providers were inspected. A GDACS citation-format incompatibility discovered against the current feed was fixed and regression-tested.

**Ready for Production:** NO. Strict dependency CI FAILED; container scan findings require triage, actual HTTPS staging/physical-device push and independent reviews remain outstanding, and no live backup is accepted. No production deployment, schema/data mutation, live secret rotation, DNS change, paid resource, real notification or continuous provider polling occurred.

## 2. Source revision

Private repository `Ap-95671/custerra`, branch `phase27/release-candidate`, commit **`bff7a3cc1fe130f7646b8fbc41ba12b3eca6cf44`**, tree `28e907e23b1b375e9e0b1de055840e9f45b499ff`. Core source fingerprint **`sha256:566abfa4b3884c9284b7d0ca0c314c7ca763b9a1d31c5fcdcaa177c0b0e6a077`**. All 401 allowlisted code blobs and modes match the remote tree. Core fingerprint excludes documentation; reports finalized afterward remain local.

No local Git metadata exists; upstream history was preserved by committing the candidate as a descendant of existing main, retaining remote-only files. Main remains `8c62f9361ab51de7ca84f07e97dbbe9bd8c0a1be`. Exact source/run evidence: [release-source.json](evidence/release-source.json). Dependency hashes, migration list, image identities and rollback constraints: [release candidate](release-candidate.md).

## 3. Deployment state

Existing Render `custerra-demo` (`srv-dbfpbta9lscs73dv8dr0`) is still control-plane `live` at deploy `dep-dbiaeqbncjis73aq7rag`, source `88bfc649e5038e172e25d02da3db3daebbc4dcd1`. Its automatic deployment watches main; neither main nor the service was changed. One bounded health request timed out at 45 seconds; a sleeping demo does not establish an outage or V2 acceptance from that result.

No separate staging service/database was provisioned. The staging Blueprint is preparation only. [Deployment evidence and checklist](staging-deployment.md).

## 4. Database preservation status

Render metadata confirms PostgreSQL 17 `custerra-demo-db`, free/Singapore, expiry **November 24, 2026 at 17:50 UTC**. A metadata-only size query failed at TLS/network setup; no private live user rows were read. Live size is unknown.

The user's instruction **“dont do backup now we will do later”** takes precedence over the original backup priority. No live export, real recovery key, backup folder, allowlist change, live-data restore or private-data transfer was performed. Production remains gated on recovery readiness. The previously discussed 3–5 GB was planning headroom, not a measured requirement.

Preparation supports custom PostgreSQL archives, verified TLS, private permissions, checksum manifests and authenticated CMS AES-256-GCM / RSA-OAEP-SHA256 encryption. Current local/hosted tests proved only synthetic archive integrity and recovery. See [database preservation](database-preservation.md); future destination/key custody must respect minimal Mac storage and await the user's resumption.

## 5. CI results

[Actual GitHub run 41314501249](https://github.com/Ap-95671/custerra/actions/runs/41314501249), exact candidate above, completed **FAILURE**. Eight jobs succeeded, strict OSV dependency reporting failed. No deployment job exists.

| Current hosted check | Result |
| --- | --- |
| Backend Java/PostgreSQL | 204 passed, zero failures/errors, three opt-in live checks skipped (207 discovered) |
| Frontend unit | 27 passed |
| Chromium browser | 26 passed |
| Research | 5 passed, one warning |
| Script tests | 8 passed: six encryption / two publication-scope |
| Lint / TypeScript / production web build / executable JAR | Passed |
| Backend / frontend / research / combined-demo images | Built; scan reports generated |
| Source secret scan | Zero findings in current snapshot |
| Strict OSV | FAILED: development minimatch 3.1.5 / 10.2.6 |

The opt-in live skips are FIRMS, GDACS and real Web Push; separate bounded current-feed GDACS evidence is recorded below. No skipped physical-device test is represented as passed. [CI details](ci-acceptance.md), [test counts](evidence/hosted-test-summary.json), [artifact results](evidence/runtime-hardening-artifacts.json). Historical Milestone 26 counts remain historical.

## 6. Environment configuration

Existing Java 21 / Boot 4.0.9 / PostgreSQL 17 / Flyway V1–V11 / Next 16.4.3 / React 19.3 architecture remains. Hosted CI uses isolated synthetic credentials/databases; providers are disabled or simulated for load/recovery. Builds/scans ran remotely to avoid new local image storage.

Prepared staging requires its own approved database, verified TLS, separate credentials/operations token, production-profile guards, HTTPS, secure cookies, CSRF and same-origin proxy checks. Monitoring/dispatch remain false. No production credential, subscription or real location was copied. Full checklist: [release candidate](release-candidate.md).

## 7. Hazard provider verification

Finite current-adapter probes on November 1: USGS Tokyo empty COMPLETE; California **42 observations**, valid normalized metadata; GDACS corrected captured feed **243 advisories / 9 unsupported or rejected**, explicitly PARTIAL; Berlin Open-Meteo current modeled weather and five geocoding candidates; OSRM one route with **191 vertices**, **3.5794 km / 367.4 s**. FIRMS received zero requests because no authorized MAP_KEY was available.

GDACS previously rejected all rows when HTTPS RSS carried legacy HTTP report citations. The focused mapper fix upgrades only known GDACS `/report.aspx` citations, preserving original provenance; it never fetches HTTP or relaxes redirect/XML protections. Eighteen focused tests, including nonempty parsing of the identical captured feed, passed. Feed SHA256 and actual provider results are retained locally. Current hosted regression suite also passed.

USGS two requests, GDACS two feed downloads total, weather/geocoding/routing one each; no retries, upstream load or continuous polling. Timeout/rate-limit/malformed/partial isolation tests use fixtures. No observed event is a prediction or safety guarantee. [Provider matrix and evidence](provider-validation.md).

## 8. Routing and journey monitoring results

New controlled full-flow test uses real security/controllers/services/PostgreSQL with synthetic upstream/gateway boundaries: register/login, place search, plan/save all **2,001 vertices**, activate, progress, remaining-route assessment, new event/revision, deduplication, synthetic dispatch, provider timeout/checkpoint preservation, pause/resume and terminal cancellation. It passed locally and in final hosted CI.

Geometry tests cover dense/long/curved/dateline/polar/looping paths, duplicates/invalid input, stale/inaccurate/off-route progress and original segment indexing. Browser offline tests include a **20,000-vertex** lossless round trip. Real routing was separately probed; a single deployed browser-to-real-provider-to-worker workflow is still PENDING. [Journey evidence](journey-validation.md).

## 9. Notification acceptance

Queue, retry, cancellation, concurrency, restart/ambiguous outcome and account lifecycle are tested using controlled gateways/browser APIs. Twenty synthetic concurrent deliveries completed without duplicate/failure in the current fixture. This does not prove push-service acceptance, physical reception or user interaction.

No real test push was sent in Phase 27. Desktop Chrome physical reception, Android Chrome and installed mobile contexts remain PENDING; no iOS support claim is made. [Notification stage/device matrix](notification-validation.md).

## 10. Authentication/security results

Current tests cover sessions/BCrypt, CSRF/session-ID rotation, owned resources, cross-user denial, private operations, SSRF/redirect bounds, B2B scope/key lifecycle and atomic quotas. No secret was rotated or printed; current source scan has zero findings with a narrow documented allowance for a public localStorage namespace.

Strict OSV reports minimatch GHSA-g3hv-75wg-m249 / CVE-2026-118764 in two development versions. Container reports contain frontend/demo **one critical and 48 high each**, research **46 high**, backend **53 medium / zero high or critical**. Counts are package/advisory occurrences, not deduplicated exploitability decisions. Debian notes that bookworm zlib did not build the affected contrib/minizip code for the reported critical entry; this scoped vendor evidence is recorded for independent review and no scanner waiver was added. No vulnerability-free claim is made. Supported remediation and image hardening are release blockers. Green container jobs mean report generation only.

A qualified independent security/privacy audit has NOT occurred. Retention/consent/account erasure, hosted logs/network controls and external threat review remain open. [Review checklist and detailed scan counts](security-and-privacy-review.md).

## 11. Reliability and observability

Final hosted synthetic combined image ran at the observed Render app budget **512 MiB / 0.15 CPU**, with a separate PostgreSQL container. HTTP proxy/session/CSRF/inbox/B2B checks passed; readiness returned **503** during database outage. Database stop-to-recovery **10.889 s**; same-image app stop/replacement-to-readiness **111.266 s**. All table digests remained unchanged, zero observed fixture-row loss, OOMKilled false; one memory snapshot **310.8 MiB**. This is one controlled trial, not an SLO or cross-version rollback.

Bounded concurrent MockMvc/PostgreSQL load passed with simulated providers; detailed request counts/p95 and notification timings are recorded. No load targeted public hosting/providers. Private metrics/diagnostics exist, but no always-on collector, external alert receiver, sustained uptime/error/latency evaluation or 99.9% claim is accepted. Current public demo metric samples describe the old revision only. [Measured reliability](reliability-report.md).

## 12. Scientific validation status

Research remains **RESEARCH_ONLY** and disconnected from operational notifications. Five hosted engineering tests do not establish predictive validity. Historical evaluation/calibration results remain labeled with their original scope; independent geographic/temporal/out-of-domain evaluation, prospective calibration and false-positive analysis remain required. Satellite thermal anomalies are not confirmed fires; modeled weather is not official warning; absent observations are not proof of safety. [Scientific gates](scientific-release-gates.md).

## 13. Commercial data licensing

Primary provider terms were reviewed with attribution, request budgets, caching/redistribution, commercial access and SLA limits recorded. Free Open-Meteo access does not grant commercial service entitlement; public OSM tiles/routing are not unbounded infrastructure. FIRMS full current terms and live credential acceptance remain incomplete. No subscription, paid B2B resale or legal approval was activated. Qualified review of the actual intended use remains PENDING. [Linked primary terms and checklist](provider-licensing-review.md).

## 14. Recovery/rollback verification

Fresh hosted encrypted synthetic drill: **44,551-byte** custom archive / **51,829-byte** bundle; authenticated decryption, original manifest and all-table digests passed, source unchanged. Restore **0.924 s**, full drill **2.729 s**; disposable keys destroyed. These bytes/timings do not describe live production. Local synthetic evidence is recorded separately.

Fresh/legacy-upgrade/transaction rollback checks passed on isolated PostgreSQL 17; no live migration occurred. Same-image replacement preserved fixture records. Old V1 is NOT an accepted rollback target for V11 generated routes/new journey states. Retain/test a V11-compatible previous V2 image or approved forward fix; immutable registry images, live backup and actual cutover/reconciliation remain PENDING. No reverse production SQL or restore-over-live is authorized. [Rollout/rollback record](release-candidate.md).

## 15. Current limitations

Actual HTTPS staging, real-device push, FIRMS nonempty live mapping, durable always-on workers, shared multi-replica provider budgets, collector/alerts, independent security/privacy/science/legal sign-off and representative-scale recovery are incomplete. Free hosting sleeps; replacement can require reauthentication. Container base tags/actions/dependency inputs are not an entirely immutable build chain. No deployment-ready immutable registry artifact is retained yet.

Source-only candidate publication excludes all new internal acceptance reports and root research results after automatic review rejected report uploads. Existing upstream documents were retained. Automatic review also rejected an optional third-party public-IP lookup; it was not executed or retried and is unnecessary while backup is deferred. No rejected report was uploaded through another method. Reports contain fixture/metadata evidence only, not live database contents.

## 16. Open blockers

1. Supported lint dependency remediation followed by an overall successful hosted run; container base/runtime advisory triage and fixes.
2. Approved independent staging database/HTTPS target and complete deployed acceptance, with workers/push still controlled.
3. Live backup/recovery/key custody when the user resumes; no further backup action now.
4. Real supported-device push and FIRMS key/nonempty evidence where authorized.
5. Compatible rollback image/retention, sustained private monitoring and qualified security/privacy/legal review.

No blanket permission request is needed to keep the current review candidate and local reports. A later production proposal must identify exact environment/revision, migration effects and demonstrated rollback before approval.

## 17. Production acceptance matrix

| Area | Status | Evidence / remaining gate |
| --- | --- | --- |
| Source | VERIFIED WITH LIMITATIONS | Exact private candidate/tree and 401 blobs verified; local reports excluded, immutable build chain pending |
| Builds | VERIFIED | Current JAR/web/research and four image builds passed |
| Database | PENDING | Live backup explicitly deferred; no private rows read/exported |
| Migrations | VERIFIED WITH LIMITATIONS | Synthetic fresh/V4→V11 preservation and rollback passed; live preservation unverified |
| CI | FAILED | Eight jobs passed; strict development dependency gate failed |
| Staging | PENDING | Blueprint prepared; no actual V2 service/database deployed |
| Providers | VERIFIED WITH LIMITATIONS | Bounded keyless evidence; FIRMS/live failure/rate-limit matrix incomplete |
| Routing | VERIFIED WITH LIMITATIONS | One real OSRM route plus geometry fixtures; deployed workflow pending |
| Journeys | VERIFIED WITH LIMITATIONS | Controlled persisted full flow and UI tests; actual staging pending |
| Monitoring | VERIFIED WITH LIMITATIONS | Fixture checkpoints/concurrency/recovery; always-on deployment pending |
| Notifications | PENDING | Queue/gateway fixtures pass; physical supported-device matrix incomplete |
| Authentication | VERIFIED WITH LIMITATIONS | Current automated security/ownership checks; hosted independent review pending |
| B2B API | VERIFIED WITH LIMITATIONS | Scope/quota/isolation/key tests and HTTP lifecycle passed; commercial/hosted acceptance pending |
| Research | VERIFIED WITH LIMITATIONS | Experimental isolation/engineering tests pass; independent scientific validity pending |
| Observability | PENDING | Private metrics exist; sustained collector/alerts not configured |
| Recovery | VERIFIED WITH LIMITATIONS | Synthetic authenticated restore/same-image replacement pass; live/compatible rollback pending |
| Licensing | VERIFIED WITH LIMITATIONS | Technical terms checklist complete; legal/commercial clearance pending |
| Production | BLOCKED | No explicit rollout approval; CI/security/recovery/staging gates unmet |

## 18. Recommended next engineering priorities

Resolve the lint-toolchain and image findings with compatible, tested changes while retaining strict gates. Provision approved separate staging and exercise its actual HTTPS/auth/route/journey/private-metrics paths. Complete real-device push and bounded FIRMS acceptance with authorized test inputs. Establish immutable image retention, compatible rollback and protected monitoring. Resume live data preservation only when the user requests it, favoring an approved off-device workflow to minimize Mac storage; finish independent security/privacy/licensing review before production or commercial launch.

The detailed phase records and machine-readable evidence remain under this directory. The Milestones 21–26 report describes historical local acceptance; this document records the current external results and unresolved production gates.
