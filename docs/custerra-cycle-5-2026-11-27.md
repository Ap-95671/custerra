# Custerra fifth development cycle

27 November 2026 · Local implementation and verification

Cycle 5 delivers a permanent Git worktree, signed organization webhooks, a sandbox and three SDKs, automatic trusted-contact notices, and tenant asset reporting. It also provides an Expo application foundation and locally reproducible population, flood, and cyclone source workflows. The local web preview is at `http://127.0.0.1:3001`. Cycle 4 remains on port 3000. Hosted release acceptance remains open.

## Development workspace

The dedicated `tmp/v3/custerra-development` Git checkout is on `development/custerra`. The verified Cycle 4 snapshot is `7340ee39a247ab8e901f8a420b556341c35a0d08`. Read-only GitHub verification found `main` at `57dee5d8e7f2403df01412d681d06a8845e2990f` and `v3/workspace-and-evidence` at `e87ff8c7038eeabfb829eb8f7875e39737edacdb`. Both are ancestors of the local branch. The original workspace, confidential local archives and four earlier reports were preserved. No new GitHub branch, merge, push, paid resource or hosted deployment was made.

| Earlier cycle | preserved delivery | Fifth-cycle extension |
| --- | --- | --- |
| [Cycle 1](custerra-expansion-report.md) | Emergency workspaces, first official U.S. alert bulletin, saved-location consent and history replay | Native offline emergency reference and consented foreground lookup use the same reviewed reference source. |
| [Cycle 2](custerra-expansion-continuation-2026-11-27.md) | NWS geographic coverage, SACHET adapter, place push controls, GIBS comparisons, public widgets and initial developer examples | The developer environment and SDKs now use real credentials locally, and the native client consumes existing public intelligence. Source permissions are documented for the next integrations. |
| [Cycle 3](custerra-cycle-3-2026-11-27.md) | Trusted contacts, community moderation, tenant roles, Nepal exposure, NIFC intersections, selected Hindi and frozen streamflow work | Family automation now requires two consents. Enterprise workers can build scheduled evidence reports. Fractional area and historical flood overlap have independent source checks. |
| [Cycle 4](custerra-cycle-4-2026-11-27.md) | Tenant keys, Bhutan exposure, quantified container limits, verified 2025 frozen-streamflow evaluation, and encrypted recovery package | The recovered branch adds sandbox separation, signed delivery, India research and V26 encrypted restore. Combined and split deployment results have individual image IDs. |

## Implemented and exercised

- **Signed organization webhooks.** V23 adds endpoint ownership verification, scoped subscriptions, encrypted tenant signing secrets, transactional asset outbox, leased polling, capped retries, replays, revocation and quota. The destination transport checks an explicit host allowlist, public DNS and TLS, refuses redirects and bounds time and response size. Controlled transport tests exercised retry, demotion, concurrent claims, canonical signatures and revocation. A Chrome fixture exercised management and history. A real external receiver remains required. [Webhooks](webhooks.md)
- **Developer sandbox.** V24 isolates live and sandbox credentials, usage limits and request history. All answers are synthetic, with explicit scope and environment headers. JavaScript, Python and Java SDKs each made an authenticated request against the actual local image. The smoke verified scope, denied environment crossover, history isolation and revoked-key rejection. The first Java loopback check exposed HTTP upgrade negotiation; the SDK now uses HTTP/1.1 for plaintext loopback and the repeated smoke passed. [Developer API](b2b-api.md#isolated-sandbox-and-sdks)
- **Family notices.** V25 sends expiring, deduplicated journey evidence to an accepted contact only when sender and recipient consent. A recipient can acknowledge and inspect delivery history. The controller and worker recheck access. A controlled push gateway saw only a generic reminder without sender, route, hazard title, or coordinates. Revoking the grant or contact prevented further receipt. A browser test exercised acknowledgement and source text in Hindi. Real device receipt remains open.
- **Enterprise reports.** V26 enables manual and scheduled asset reports with 6, 12 or 24 hour intervals, optional hazard filters, persisted lease state, bounded result examples and JSON export showing actual source coverage. PostgreSQL tests verified duplicate request handling, concurrent ownership of the job lease, expired claim adoption, stale-worker denial and tenant-scoped export. Travel portfolios, regional reports beyond assets and organization notification policies remain open.
- **Hindi.** The AST audit inventories 26 route files and 109 TSX files. It found 293 statically translated call sites, no missing statically identified Hindi keys, 1,171 untranslated JSX occurrences and 37 dynamic translation calls to review. Strict checks pass for new webhook, family notice and asset-report screens. Browser tests at 390 and 1440 pixels verified layout and unaltered source titles. Qualified translation review remains required for safety-critical copy. Maintain a controlled glossary, review the original alongside each translation with a bilingual emergency-domain reviewer, record the reviewer/date/source revision, and regress the source-language display and Hindi layouts before publishing.
- **Native foundation.** Expo SDK 58 generated both Android and iOS projects and bundled separate Hermes artifacts. It implements public hazard lookups, explicit foreground location, a reported-point view, encrypted device-local lookup points and offline emergency guidance. The host has Command Line Tools but lacks full Xcode, iOS simulator, Android SDK/ADB and signed device endpoints. App-store signing, private account flows and remote native push remain open. [Mobile build notes](../mobile/README.md)
- **Source validation.** The versioned WorldPop catalog installed India, Nepal and Bhutan with verified SHA-256 values, with India R2025A alpha identified explicitly. Fractional native-cell estimates agreed with the independent Rasterio reference within 0.20% on the exercised footprints. Two Sentinel-1 flood products from the public Copernicus EMS archive reproduced intersection, near miss, time mismatch and extent difference. The NHC collector ingested the actual official response with zero active storms listed and tested historical advisory fields. These are local research tools. Operational India, flood and NHC source integration remain pending. [Methods and results](cycle-5-source-workflows.md) · [Provider rights](release-acceptance/provider-licensing.md)
- **Research preservation.** All 13 existing research tests passed. The frozen wildfire, debris-flow and 2025 streamflow evaluation material remains unchanged. Area and exposure tests do not evaluate flood predictability. Broader basin/event labels, drift testing, enhanced simulation and climate research remain open.

## Verification and security

| Check | Observed outcome |
| --- | --- |
| Java 21 and PostgreSQL regression | 290 discovered, 282 passed, 8 skipped. Included V26 migration upgrade and controlled deliberate rollback, scoped family, developer, webhook, assets and existing load tests. |
| Frontend build, lint and type check | Passed. Vitest 47 passed. Chrome Playwright 90 passed and 2 live-capture cases skipped. |
| Local research and geospatial tooling | 13 Python research tests and 17 recovery/source/geospatial script tests passed. |
| SDKs | 2 JavaScript and 2 Python fixture tests plus Java signature smoke. Java, Python and JavaScript all passed authenticated HTTP through the final loopback proxy. Built the npm tarball, Python wheel and Java JAR with Apache license and notice files and verified their SHA-256 values. |
| Expo | Typecheck, two data/transport contract tests, project generation and both Hermes builds passed. Generated iOS metadata requests reduced-accuracy foreground location only. Native binary and device runs remain pending. |
| npm and Trivy | Web npm audit had zero results. The first combined build flagged two high-severity HTTP Core advisories. Apache HttpClient 5.6.5 and Core 5.4.4 fixed them in the rebuilt image. The patched combined and split images had zero high/critical matches on the cached scan. The native build dependency tree has three moderate npm entries tracing to one advisory. [Apache releases](https://hc.apache.org/news.html) · [Minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) |
| Source and new Git history | Gitleaks scanned tracked source and the newly added Git commits with redaction and reported zero findings. Full historical publication, live security review and a device-side assessment remain out of scope for this scan scope. |
| Synthetic PostgreSQL recovery | Eight integrity/failure checks passed, including row-content digests across schema V26 and corruption refusal. Restore took 1.20 s. An authenticated CMS decrypt-and-restore recovered all 26 migrations. The candidate API started against a restored database with outbound work disabled and passed the account and three-language sandbox smoke. |
| Database TLS and rollback | Patched app applied V26 under hostname-verified TLS. A restricted runtime role was denied DDL and connected over TLS. Cycle 4 application readiness on V26 returned after 11.02 s with outbound work and Flyway disabled. This tested readiness and schema preservation on local fixtures. |

The final combined ARM64 image identity is `sha256:f908962d02e1ef626cb093fd51ca4a6c9fe48a06b8101b96c84faa67df9ee27e`. The combined runtime was built from `89fa48a2ea1e02856bda069d861cf014bbc77f44`. See the [staging runbook](release-acceptance/cycle-5-staging.md) for exact build, privilege, backup, ingress, monitoring and rollback instructions.

## Capacity

The 30-minute Cycle 4 comparison at 1.5 GiB used an AMD64 container, one vCPU, full NOAA catalogue and disposable PostgreSQL. It recorded 14,400 sustained requests and 960 burst requests. Peak was 892.9 MiB (41.9% headroom), with no limit or OOM events. Local p95 was 104.21 ms sustained and 183.84 ms burst. The run included 785 exposure 403s and 3 unexpected exposure 503s, so it failed the application-success target. One official-source check took 6.07 s and returned partial coverage. The intentional database pause returned 503 and readiness recovered after 0.06 s.

The first ARM64 Cycle 5 image at 2 GiB completed the same workload with every request at HTTP 200, 692.7 MiB peak and no OOM or limit events. It recorded 37.29 ms sustained p95 and 51.81 ms burst p95. Its official-source read took 9.80 s. This image was superseded after the HTTP Core advisories.

Both patched ARM64 runs used the same candidate digest, one vCPU and the full NOAA catalogue. Each ran 1,800 seconds at 8 requests per second, followed by a 40-second burst at 24 requests per second. Measurements were taken on Docker Desktop while other isolated verification containers were running.

| Candidate allocation | Peak / headroom | Sustained p95 / burst p95 | Unexpected responses | Official-source sample |
| --- | --- | --- | --- | --- |
| 1.5 GiB | 595.6 MiB / 61.22% | 36.74 ms / 121.39 ms | One 503 from the exposure path | 4.06 s, partial coverage |
| 2 GiB | 550.0 MiB / 73.15% | 36.52 ms / 83.29 ms | Zero, all 15,360 requests returned 200 | 4.69 s, partial coverage |

Both runs recorded zero cgroup limit events and zero OOM kills. After an intentional database pause returned HTTP 503, readiness resumed in about 0.06 s in both runs. The 1.5 GiB profile missed the zero-unexpected-5xx gate despite ample measured memory. The logs did not identify the cause of the initial 503. The 2 GiB profile met the measured local memory, mixed latency and application-success thresholds. Individual official-source observations are insufficient to establish cold-provider p95.

A separate 180-second diagnostic fetched a fresh CSRF token per write, matching the browser's pattern. All 1,800 sustained and burst requests returned HTTP 200, with 41.43 and 102.63 ms p95 and a 580.1 MiB peak. This shorter run did not establish the cause of the Cycle 4 exposure errors.

Split image startup and end-to-end SDK checks succeeded. Observed cgroup peaks during this short four-service smoke were approximately 545 MiB for Spring Boot, 83 MiB for Next, 95 MiB for PostgreSQL and 77 MiB for the experimental research API, with zero memory-limit events. The split smoke is a startup and functional measurement. Worker backlogs, concurrent ingestion, repeated independent cold-source p95 and hosted representativeness remain separate gates.

## Outstanding work

| Owner | Outstanding items |
| --- | --- |
| Engineering | Enterprise travel portfolios, watchlists and notifications, entitlement and billing ledger, complete localization, full native session and operational screens, production India/flood/NHC adapters, additional data catalogs and infrastructure inventories, multimodal route context, operational community workflows and expanded model experiments. |
| Provider permissions and credentials | Approved public webhook receiver/key; VAPID setup and delivery; NDMA republication approval; IMD/CWC/INCOIS approved product entitlements; CDSE and applicable GloFAS credentials/terms; product-specific rights checks for commercial downstream use. |
| Scientific and qualified review | Bilingual safety reviewer, independent flood scene validation and uncertainty, authoritative high-water/flood observations, representative regional holdouts and prediction calibration, and independent security review. |
| Hosted infrastructure and devices | Authorize a separate environment, TLS ingress, a least-privilege PostgreSQL instance, independent encrypted backup destination, incident routing, reliable workers and explicit handset/browser receipt. Install Xcode or the Android SDK and verify and sign native packages when a device or appropriate emulator is available. |

The source and exact outcomes are tracked in the [individual acceptance checklist](cycle-5-acceptance.md). The local web preview and recovery bundle can be used to continue development without publishing changes.
