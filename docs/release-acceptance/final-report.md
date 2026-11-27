# Custerra — Technical Acceptance and GitHub Portfolio Completion Report

**20 November 2026 acceptance follow-up:** [Dependency and journey-read refresh](dependency-refresh-2026-11-19.md) records a separate review candidate. Application tests and strict dependency scan passed; image security gates remain unresolved. That bounded refresh supersedes the older dependency findings below for its exact revision. The original staging deployment and later local V3 work remain separate.

**Latest redesign update — November 2, 2026:** the advanced profile is live and the product README/governance assets are merged on main through PR #13. PR #12 is superseded. The owner explicitly authorized Custerra publication once checks pass; publication remains held by the unresolved critical security gate. See the [current redesign/publication report](../github-redesign/final-report.md), which supersedes earlier portfolio and generic approval-state statements below.


Updated November 2, 2026 (Asia/Kolkata). **Phase 1 remains NOT ACCEPTED FOR PRODUCTION. The owner explicitly approved Phase 2 preparation despite documented blockers; profile work is live and Custerra presentation is prepared for private review.**

Latest authorized staging update: the owner selected **Neon Free in Singapore** and approved separate free `custerra-v2-staging`. The new Render Free service is **live** at [custerra-v2-staging.onrender.com](https://custerra-v2-staging.onrender.com), using an independent PostgreSQL 17 project and synthetic data only. Actual HTTPS suite: **40 passed / 1 failed** (weather upstream 502); a separate remaining-route check and browser offline-copy/sign-out checks passed. No paid plan, payment method or add-on was added. Existing production resources/data were not changed. The explicit **“do not do backup”** keeps live backup deferred. [Provisioning evidence](evidence/staging-provisioning.json) and [current staging decision](free-tier-staging-decision.md).

The locally actionable implementation and internal review described here were performed. Essential external tests, security dispositions and approvals remain open. This report does not claim all seven acceptance tasks are complete.

## Acceptance decision

| Task | Status | Actual outcome / remaining gate |
| --- | --- | --- |
| 1. Security/dependencies | FAILED | Strict scans run and expose unresolved old-major development minimatch and distribution image advisories; no waiver or forced incompatible upgrade |
| 2. Separate HTTPS staging | VERIFIED WITH LIMITATIONS | Independent free Render/Neon staging live on the candidate; 40/41 HTTPS checks pass, remaining-route and browser offline-copy checks pass; weather 502 and remaining acceptance gaps below |
| 3. Real-device notifications | BLOCKED | Headless Chrome/Chromium fixtures pass; fresh native provider/receipt/display matrix not performed |
| 4. NASA FIRMS live verification | BLOCKED | Official registration/API requirements checked; no authorized key configured; zero live API requests |
| 5. Monitoring/backup/rollback | BLOCKED | Private alert rules tested; no deployed collector/receiver, independently verified live backup or compatible staging rollback |
| 6. Security/privacy/licensing review | VERIFIED WITH LIMITATIONS | Internal source review and reviewer package complete; independent security/privacy/legal signoff PENDING; gaps remain explicit |
| 7. Controlled production rollout | BLOCKED | Review candidate prepared; required gates unmet and explicit production approval not supplied |

**Phase 2 preparation was explicitly authorized after this report's blockers were presented.** The profile README is live; three verified public projects are pinned; descriptions/topics and ten meaningful issues are applied. Custerra presentation/contribution work is in private [draft PR #12](https://github.com/Ap-95671/custerra/pull/12), unmerged. Publication safety and licensing options are documented locally. Custerra visibility, final licence and production remain unapproved; no technical acceptance failure is waived by the portfolio work.

## Completed implementation

- Added tested fail-closed container advisory acceptance, including unfixed HIGH/CRITICAL findings and malformed-report rejection. Preserved raw scan artifacts; disabled matrix fail-fast so every image is scanned.
- Refreshed available distribution packages in the existing runtime families and pulled fresh bases. Retained existing non-root users and removal of unused runtime package managers.
- Added identifying User-Agent to bounded public-provider HTTP requests, preserving redirect rejection/credential protection; regression-tested it.
- Added private Prometheus scrape preparation, six alert rules and a hosted promtool behavior workflow; no public metrics endpoint or receiver was enabled.
- Corrected an existing expired-session browser fixture race, with five focused repeats and a full successful Chrome suite.
- Produced current internal security/privacy/provider-licensing reviews, isolated staging/operations proposal, real-device result matrix and qualified reviewer signoff package.

Focused source changes are in private [draft PR #1](https://github.com/Ap-95671/custerra/pull/1), branch `acceptance/security-and-operations`, targeting `phase27/release-candidate`. Main and existing production infrastructure were not modified. A separately authorized free staging service/database was subsequently created. Reports in this directory remain local under the existing publication boundary.

## Source and reproducibility

Candidate **`9d044676b7abda01b68024ba9b12aadc9e323596`**, tree `8210f7bb24c9480c111e9bec9b824fa85b31381a`, descends from `bff7a3cc1fe130f7646b8fbc41ba12b3eca6cf44` without rewriting history. Core local source fingerprint: **`sha256:f6b53ca14ff7e297b5df690f21bd5fa6120cc2759bf198ffa90916a904c1b7d4`**. All 14 changed source/config/test blobs were independently fetched from that remote revision and matched local Git blob hashes. The initial core fingerprint matched the recorded base; the base tree preserved remote-only files.

The workspace has no `.git` directory, so a local Git status/branch/history is unavailable. No Git history was manufactured. [Source inventory](evidence/source-manifest.json) and [execution record](execution-record.md) define the exact allowlisted scope; documentation is excluded from the core fingerprint. Remote image IDs are CI build identities, **not retained registry deployment digests**.

Dependency input versions remain Spring Boot 4.0.9 / Java 21, Next 16.4.3 / React 19.3.0, PostgreSQL 17 and pinned Python requirements. No dependency/lockfile changed because no compatible old-major minimatch patch was available. Floating base/action tags and Maven transitive resolution remain reproducibility limitations; an immutable retained release artifact is not yet available.

| Input | SHA-256 |
| --- | --- |
| backend/pom.xml | `47d6f00e468aedc6efbe81cc58393012fa6ae81a05a387b3be814622f91ce975` |
| frontend/package.json | `f648f5661e74add296750c9dde176e90a467d7dfbc3c53901bb2f5edff6ebda7` |
| frontend/package-lock.json | `0c2e0ba69766d847d2daf9dc15b5749bdd473124d83a10efbe22bb02b70a96b2` |
| ml-service/requirements.txt | `9bb5739be089a40495cf0cdd87e51996789cc9b11e70fb3e3b1b567b19b295d5` |

## Test and scan evidence

Current hosted [application verification](https://github.com/Ap-95671/custerra/actions/runs/41329771068) and [monitoring-rule verification](https://github.com/Ap-95671/custerra/actions/runs/41329770686) correspond to the candidate PR. PR jobs check GitHub's synthetic merge revision; the PR base is its direct ancestor, preserving the candidate source tree. The application run is not passing overall; monitoring behavior checks pass.

| Check | Verified result |
| --- | --- |
| Hosted Java/PostgreSQL/backend | 208 discovered: 205 passed, 3 opt-in live skips, zero failures/errors; migration/persistence/load fixtures and executable JAR passed |
| Hosted frontend | Lint, production build, TypeScript, 27 unit and 26 Chromium browser tests pass |
| Hosted research | 5 tests pass, one existing deprecation warning; no predictive-validity claim |
| Script tests | 12 local and hosted tests pass |
| Local JDK 21 clean Maven | 143 passed, 65 opt-in skips, zero failures/errors; no local database/live acceptance implied |
| Local desktop Chrome headless | 26/26 pass; expiry-fixture case 5/5 repeats; no real push reception/display |
| Prometheus | Hosted syntax: six rules; behavior fixtures pass in a no-network disposable container |
| Staging Blueprint | Current Render JSON Schema 2020-12 validation passes; actual separate free deployment is recorded below |
| Actual HTTPS staging | 40 passed / 1 failed (weather upstream 502), plus a focused remaining-route check passes |
| Actual staging browser | Public map/USGS evidence, generated route save, offline copy/read and sign-out cleanup pass; actual network-disconnection/native push not tested |
| Maven + Python OSV query | 173 coordinates queried, zero matches; scoped version matching only |
| npm audit | 12 moderate propagated development findings; zero high/critical |
| Strict hosted OSV | FAILED: minimatch 3.1.5 and 10.2.6 |
| Current source secret scan | Hosted job succeeds, zero artifact findings; not a Git history audit |

Initial local runs found generated-output duplication (Maven target/.next), an absent Playwright browser, and the browser-fixture race. Clean generated builds, required JDK 21 and the already installed Chrome resolved local environment issues; fixture ordering was corrected in source. Earlier failures are retained as history and not counted as passes. Initial monitoring behavior checks needed writable disposable `/tmp`; the corrected hosted check passes. No test sleeps, security suppressions or production data were used to manufacture results.

Full artifacts and current image scan counts are preserved in [hosted-artifact-summary.json](evidence/hosted-artifact-summary.json); the final evidence snapshot records completed-job conclusions. See [security remediation](security-remediation.md) for package classes, vendor evidence, compatibility constraints and residual risk. Remaining high/critical findings still block acceptance even when no distro fix is listed.

Final application workflow completed **FAILURE**: backend, frontend, research, source-secrets and backend container gate succeed; strict OSV and frontend/research/demo image gates fail. All four images built and all three applicable no-network runtime checks pass. No image scan was cancelled in this final run.

| Current image | CI build image ID | Critical | High | Gate |
| --- | --- | --- | --- | --- |
| Backend | `sha256:1c0810b33184bc1f060383a60839e875d7c9f3338981cf1981102621f8d5f5be` | 0 | 0 | VERIFIED WITH LIMITATIONS |
| Frontend | `sha256:d4016b205e9423405299c393f8f20a747fc38b2842867a09b2ad2b044891ab7c` | 1 | 48 | FAILED |
| Research | `sha256:8bfffa595421d157c99d2ff9529ddbe6ac0f209fc23ea68f15e05a359a076655` | 0 | 46 | FAILED |
| Combined demo | `sha256:3f5f06164c17bdf2fb4ee05c40056236860cceca01ffbb40cc05ea6482b1605a` | 1 | 48 | FAILED |

All current HIGH/CRITICAL occurrences have no fixed version listed in the scanner result. This is an upstream/distribution limitation for the chosen stable images, not an accepted waiver. Available package updates did not eliminate these findings. Backend also retains 53 medium and 4 low findings; all raw severities remain in the artifact summary.

## Staging and providers

[Separate staging](https://custerra-v2-staging.onrender.com) is live on exact candidate **`9d044676b7abda01b68024ba9b12aadc9e323596`**. Render service `srv-dbjnfis9v7es73akgs50`, manual deploy `dep-dbjnfj49v7es73akgtdg`, completed **November 1, 2026 at 23:09 IST / 17:39 UTC**, plan Free, Singapore, auto-deploy off, health check `/health`. Neon project `icy-base-04799922`, root branch `br-purple-tooth-aofp76sn`, database `custerra_v2_staging`, PostgreSQL 17, Singapore, confirmed organization plan Free, compute bounded at 0.25 CU. V1–V11 checksums/success were independently read from the new database. Fresh secrets, verified TLS, secure cookies and a small idle pool were configured. No production records were copied. Render billing showed Hobby and no card at provisioning; no paid resource, trial, add-on or billing change was made. Free resource limits remain availability constraints; no SLA is claimed. Neon API reports suspend interval `0`; platform Free defaults were retained after an explicit interval override was rejected, and idle suspension was not experimentally verified.

The [actual HTTPS evidence](evidence/staging-http.json) records **40 passes and one failure** across 41 checks: readiness/liveness, CSRF/session rotation/cookies, two-account journey/history ownership, public diagnostic denial, notification preferences, live geocoding/hazards, generated OSRM geometry persistence, activation/progress/manual checks/pause/resume/completion/cancellation, owned history, scoped API-key denial/quota/revocation and logout. **Weather returned 502**, corroborated by provider logs; the UI showed an explicit unavailable state. Two empty-evidence checks do not prove positive notice generation or event deduplication.

A [separate remaining-route probe](evidence/staging-remaining-route.json) placed a synthetic position on a real generated route: 900 original vertices, matched original segment 448, 452 remaining vertices, with the full matched segment retained and exact geometry suffix verified. This is synthetic progress, not physical tracking.

The [browser record](evidence/staging-browser.json) confirms a public San Francisco location with 26 USGS observations, honest partial/unavailable sources and attribution, a Berlin–Potsdam driving route saved with 906 vertices, a read-only local offline copy with a seven-day expiry, and zero local copies after sign-out. The offline viewer was opened **while connected**; actual disconnection and seven-day elapsed expiry remain fixture-only checks. Screenshots: [location](evidence/staging-location.jpg), [offline copy](evidence/staging-offline.jpg), [sign-out cleanup](evidence/staging-offline-cleared.jpg). They contain public test locations and synthetic data only and remain local.

Existing Custerra demo remains source `88bfc649e5038e172e25d02da3db3daebbc4dcd1`, deploy `dep-dbiaeqbncjis73aq7rag`, live; no main merge, production update or existing Neon AbhiAI change occurred. [Staging/operations detail](staging-and-operations.md) separates successful bounded acceptance from missing notice injection, idle expiry, worker reliability, native push and compatible rollback.

FIRMS credentials remain absent. Official MAP_KEY registration, transaction limits, parsing/error coverage and nonempty-live acceptance are documented in [provider licensing and verification](provider-licensing.md). No credentials were fabricated and no live FIRMS request was sent. Satellite thermal anomalies remain distinct from confirmed wildfires.

## Notifications

[Platform and delivery-stage results](notification-device-results.md) distinguish queued, attempted, provider accepted, device received and native displayed. Fresh native desktop/Android/iOS/other-browser acceptance remains pending. Headless service-worker fixtures stub native display; five delivery stages are not equivalent. No real test notification, fabricated disaster warning, live subscription reuse or permission change occurred.

## Operations, backup and rollback

Private metrics and durable diagnostics already exist. Prepared rules are tested, but no hosted collector/receiver or alert delivery test exists. The combined free demo's loopback API cannot be scraped from an external collector through its public proxy. Recent Render metrics returned empty series; no uptime/SLO/outage inference is made. Frontend/readiness probes, queue-age/stalled-worker and host/DB resource integration remain external operational work.

Database metadata confirms expiry **November 24, 2026, 23:20 IST (17:50 UTC)**. Independent encrypted live backup status is **unverified**; the earlier user deferral remains effective. No live rows/export/storage transfer/recovery key or restore was performed. Existing synthetic encryption/tamper and hosted recovery tests pass within their fixture scope; they are not a usable backup of live data.

Historical same-image replacement/outage recovery and current hosted synthetic restore are bounded experiments. No compatible cross-version rollback has been demonstrated in staging, and no retrievable immutable V11-compatible rollback image is retained. Existing public V1 is not accepted as a rollback after V11 generated-route/new-state migrations. Preserve migrations, use a compatible prior V2 image or approved forward fix; never automatically reverse schema or restore over live records. [Operations and recovery details](staging-and-operations.md).

Fresh hosted synthetic combined-image rehearsal passed at **512 MiB / 0.15 CPU**: database outage yielded readiness 503; recovery 10.574 s; same-image replacement 168.889 s; eleven migrations; all table digests unchanged, zero observed fixture loss, OOMKilled false, one memory sample 325.3 MiB. Synthetic encrypted archive restore passed in 0.918 s (full drill 2.691 s); disposable keys were destroyed. These are single fixture trials, not live backup, cross-version rollback, an SLO or current free-tier capacity certification. Current Render CPU/memory-limit queries returned empty series; confirm the selected staging plan's actual resources separately.

## Independent review and licensing

Internal source security/privacy review is complete within its stated scope. [Security findings](security-remediation.md) and [privacy limitations](privacy-review.md) cover sessions, CSRF, ownership, keys/quotas, rate limiting, secrets/logging, SSRF, DB permissions, containers, locations/progress/offline data, erasure/retention and backups. Actual staging CSRF/session/ownership/key-scope/quota checks now pass within the bounded synthetic scope above. Independent adversarial testing and the remaining privacy/operations controls remain open.

Qualified independent security, privacy, licensing/commercial and applicable scientific signoffs are **PENDING**. No external reviewer was contacted and no self-certification is claimed. [Reviewer package](independent-review-package.md) supplies scope, evidence and explicit decision/checklist fields.

[Current provider terms](provider-licensing.md) record USGS provenance, NASA general data policy/product restrictions, GDACS uncertainty/downstream rights, Open-Meteo commercial-service restrictions, geocoding attribution, FOSSGIS request/logging policy and OSM tile caching/no-prefetch requirements. Some Earthdata pages were inaccessible; product-specific legal clearance remains incomplete. No paid subscription, B2B expansion or final software license was activated.

## GitHub profile and portfolio consistency

**VERIFIED.** Created public [`Ap-95671/Ap-95671`](https://github.com/Ap-95671/Ap-95671) with a source-grounded [profile README](https://github.com/Ap-95671). Final profile commit **`32d6a7a17df0333b8ba3ce89b5248ba372c36f39`** uses the GitHub ID-based noreply address. The browser confirms the rendered introduction, qualified project/research interests, verified technologies and public GitHub/LinkedIn/roadmap links. No private contact, institution, employer, publication, patent or expert title was invented. Custerra is described at the owner-approved project/technology level with its source private; no private repository link, staging URL or implementation report is published on the profile.

Three already public repositories are pinned, persisted after reload, in order: **abhiai-backend**, **abhiai-frontend**, **atomic-model**. Descriptions/topics were updated and independently reread for all four relevant projects including private Custerra. Existing AbhiAI homepage remains unchanged. `hello` and `web-design` remain private; no repository was renamed, deleted or archived. [Account audit and recommendations](../github-portfolio/account-audit.md) records AbhiAI's existing useful documentation and Atomic Model's missing README/dependency/run verification as follow-up recommendations rather than fabricated completed work.

## Custerra README, screenshots, architecture and contribution workflow

**VERIFIED WITH LIMITATIONS: prepared in unmerged private PR #12.** Branch `docs/github-portfolio`, documentation commit **`c9e3f5b89be049f97848558dc2c2d7735948bd2e`**, direct child of application candidate `9d044676b7abda01b68024ba9b12aadc9e323596`. Main, application code, migrations and workflow files are unchanged. All 20 remote documentation/template/image blobs match the local manifest.

The concise README replaces contradictory historical status with implemented/staging/experimental/pending distinctions and links to setup, architecture, verification and limits. Three authentic native JPEG captures show public location evidence, real driving geometry and a synthetic read-only offline copy, with provenance/attribution and descriptive alt text. No fake warning, private journey or native-push screenshot is included. GitHub browser rendering verifies both README screenshots and the Mermaid architecture diagram; the separate architecture guide describes actual storage, same-origin/private boundaries, optional workers and the isolated research service.

Prepared CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, four issue forms, blank-issue policy, a PR template, THIRD_PARTY_NOTICES and a public-release checklist. These do not claim an external-contribution licence or a working private reporting address: owner-approved private security/conduct contact and contribution terms remain release decisions. No optional Discussion feature, bot or paid scanning product was enabled. [File/blob manifest](../github-portfolio/evidence/documentation-manifest.json).

Local verification: all new local/intended-remote relative links resolve; issue-form YAML, unique IDs, required fields and existing label references pass; git diff whitespace check passes; new allowlisted-file Gitleaks scan has **zero findings**. Documentation-only commit requests `[skip ci] [skip render]`; no application pass is inferred from skipped checks. A sequencing error initially created the review branch at its base revision, triggering one unnecessary application run; run `41335370439` was explicitly cancelled and is confirmed completed/cancelled. The documentation commit/PR did not start another application run. Read-only GitHub billing showed **$0 billable Actions usage**, $1.57 usage offset by $1.57 included discounts; GitHub Free, no subscription/billing change. [Cost/CI check](../github-portfolio/evidence/cost-and-ci-check.json). Existing Render/Neon plans remain Free and no new infrastructure was added during Phase 2.

## GitHub Issues

**VERIFIED.** Checked existing issues before creation; none existed. Created ten real open issues with category/priority labels, current evidence, scope, acceptance criteria, references and relevant dependencies. No issue was falsely closed or created merely for activity.

| Issue | Purpose |
| --- | --- |
| [#2](https://github.com/Ap-95671/custerra/issues/2) | Strict dependency/container security gate |
| [#3](https://github.com/Ap-95671/custerra/issues/3) | Remaining actual staging acceptance |
| [#4](https://github.com/Ap-95671/custerra/issues/4) | Native push receipt/display matrix |
| [#5](https://github.com/Ap-95671/custerra/issues/5) | Authorized live FIRMS verification |
| [#6](https://github.com/Ap-95671/custerra/issues/6) | Operational alerts/compatible recovery; backup deferral preserved |
| [#7](https://github.com/Ap-95671/custerra/issues/7) | Independent security/privacy/publication rights |
| [#8](https://github.com/Ap-95671/custerra/issues/8) | Explicitly approved controlled production rollout; depends on #2–#7 |
| [#9](https://github.com/Ap-95671/custerra/issues/9) | Investigate actual weather 502 failure |
| [#10](https://github.com/Ap-95671/custerra/issues/10) | Shared provider-rate budgets before multiple replicas |
| [#11](https://github.com/Ap-95671/custerra/issues/11) | External scientific validation before expanding research scope |

Sensitive findings/exploits and credentials are excluded from ordinary issue bodies. Checked boxes in staging record only actual completed bounded evidence; remaining criteria keep that issue legitimately open. [Issue inventory](../github-portfolio/evidence/issues.json).

## Public repository safety and licensing decision

**NOT READY FOR PUBLIC VISIBILITY.** A complete non-shallow mirror of advertised refs was reviewed locally, including branch and PR head/merge refs. Initial snapshot: 15 commits/421 blobs. Final snapshot including documentation PR: **17 commits, 441 unique blobs, eight advertised refs**, 769 object entries, fsck pass; no reachable LFS pointer or submodule gitlink. Official Gitleaks 8.30.1 archive checksum was verified. Full reachable-history scan returned **one raw historical finding**, manually classified as the public localStorage namespace, not a credential; additional patterns found only negative-test/example fixtures. No live credential was confirmed within scope. Raw scanner exit 1 is preserved; this is not an absolute absence-of-secrets certification.

The final history has three distinct author/committer email identities; owner review/acceptance of metadata exposure remains required. No raw addresses are reproduced here, no history was rewritten and no live credentials were rotated. Unadvertised/deleted server refs, forks/caches, external logs and all hosted artifacts are outside the local mirror's certification scope. [Publication audit](../github-portfolio/publication-audit.md), [sanitized history evidence](../github-portfolio/evidence/history-audit.json).

A declared-licence inventory covers **372 npm entries** (including LGPL-related native distributions and MPL) and **144 Maven coordinates**, 116 with direct POM licence declarations. Inherited/NOTICE terms, Python transitives, container OS/native artifacts, logo/contributor rights and provider downstream/commercial entitlement still need qualified review. UCI dataset attribution and system-font/screenshot provenance are documented; no blanket redistribution grant is inferred.

[Licence options](../github-portfolio/licensing-options.md) compare MIT, Apache-2.0, GPLv3, public source without an open-source licence and a proprietary-core/component strategy. Conditional engineering recommendation: consider **Apache-2.0 for owner-controlled code if broad open-source reuse is desired**; retain a private core and define publication boundaries first if proprietary control is the priority. Patent, contribution and distribution implications are explicit. **No LICENSE file was added.** Final choice requires owner approval and third-party compatibility review. Public source without a licence is not equivalent to open source.

The prospective [public-release checklist](../public-release-checklist.md) covers exact-final-ref secret/history review, personal metadata, licence/assets/datasets/providers, README/architecture/screenshots, contribution/security access, CI/status, scientific/demo limits, metadata/topics and explicit visibility authorization. Internal acceptance/audit reports remain local and were not retried for upload. The public profile contains only its separately reviewed README.

## Remaining approvals and next actions

1. Resolve upstream/independent dispositions for development minimatch and remaining container HIGH/CRITICAL findings; obtain a successful accepted security run without disabling checks.
2. Isolated free staging is now live and bounded workflows are verified. Resolve weather-provider 502, positive-event notice/dedup acceptance, elapsed idle-session expiry and compatible cross-version recovery; never add paid resources to address these without explicit approval.
3. Provide authorized FIRMS MAP_KEY privately and identify owner-authorized test device/account for clearly labeled delivery tests; never paste secrets into public reports.
4. Explicitly resume live backup with approved export scope, independent encrypted destination and separate recovery-key custody; current expiry is a preservation deadline, not evidence a backup exists.
5. Approve an operational private collector/receiver design and recipients; retain/test compatible rollback artifacts; obtain qualified independent decisions.
6. Keep production deployment **unapproved and blocked** until gates pass and an exact rollout proposal receives explicit authorization.
7. Phase 2 preparation is now authorized and performed. Review private PR #12; choose the exact licence/publication scope only after rights/security decisions. Visibility, final software licence, production, private-contact disclosure and paid infrastructure remain separate approvals. The live backup deferral remains controlling.

Completed: focused technical fixes, separate free staging, public profile/pins/metadata, ten issues and a 20-file private repository presentation/contribution PR. Verified: scoped application tests, actual bounded staging, profile/rendered images/diagram, remote blobs, links/forms/diff and source/history scans. Pending: PR review/merge, external technical/security/device/provider/operations/legal gates, licence and publication/production decisions. No production rollout, Custerra visibility change, licence grant, paid service or live backup occurred.
