# Final acceptance execution record

Initial execution: November 1, 2026. Updated November 2. Phase 1 scope and history below are preserved; the owner subsequently authorized Phase 2 preparation despite documented blockers.

1. Read the latest implementation, V2/milestone reports and Phase 27 evidence; do not repeat accepted feature development.
2. Confirm remote branches, visibility, candidate revision, hosted checks and Render metadata without modifying main, production or user data.
3. Make focused security/CI/provider-policy fixes on a descendant branch; keep strict dependency scanning, preserve raw findings, rerun relevant tests.
4. Prepare private monitoring, internal security/privacy findings, current provider terms, reviewer signoffs and a concrete isolated staging proposal.
5. Record actual results, classify all seven tasks and stop at essential external/approval gates.

## Preserved starting state

No local `.git` metadata exists. No local branch/status/history claim is possible. The initial allowlisted code fingerprint was
`sha256:566abfa4b3884c9284b7d0ca0c314c7ca763b9a1d31c5fcdcaa177c0b0e6a077`, identical to the recorded Phase 27 source.
GitHub confirmed private `Ap-95671/custerra`, `main`, `phase27/release-candidate`, candidate `bff7a3cc1fe130f7646b8fbc41ba12b3eca6cf44`, and the prior failed hosted dependency job. There were no existing PRs returned by the repository search.

Branch `acceptance/security-and-operations` descends from that candidate. [Draft PR #1](https://github.com/Ap-95671/custerra/pull/1) targets the candidate branch, not auto-deployed main. No force push, history rewrite, merge, visibility change, live secret change or deployment occurred.

## Implemented changes

- Runtime Dockerfiles apply available distribution updates within their current image families. CI pulls fresh bases; no stack-wide dependency upgrade or incompatible minimatch override.
- Container findings now fail CI on HIGH/CRITICAL, including unfixed findings. Malformed/missing scanner reports fail closed. Raw scanner artifacts remain available. Matrix fail-fast is disabled so one failed image does not cancel the other scans.
- Public provider HTTP requests identify Custerra with a User-Agent; redirect, response-size, timeout and fixed FIRMS-host safeguards remain.
- Private Prometheus scrape preparation and six alert rules, with real promtool syntax/behavior checks in a dedicated hosted workflow. No public metrics route or receiver added.
- Fixed an existing browser-test race by waiting for initial authenticated loading to finish before expiring the mocked session. Application authentication behavior is unchanged.

## Verification notes

Local JDK 21 clean Maven verify: 208 discovered, **143 passed / 65 skipped / 0 failures/errors**. Database/live tests were not enabled locally. The initial generated target contained 712 duplicate class files and stalled classpath scanning; clearing generated Maven output resolved it. A preliminary run used the host's default Java 26 and is not acceptance evidence.

Frontend lint, 27 unit tests, production build and TypeScript pass. Initial duplicate generated `.next` declarations disappeared after regeneration. Playwright's bundled browser was absent; installed desktop Chrome ran the existing synthetic headless suite. The initial run found the expiry-fixture race: 25/26; after its fix the full suite passed **26/26**, with **5/5** focused repeats. Native push receipt/display was not tested.

Twelve script tests pass. Current public OSV lookup matched **173 Maven/Python packages**, zero advisory matches; npm reports **12 moderate propagated development findings, zero high/critical**. Neither lookup is an independent audit. Dependency files and lockfiles are unchanged because no compatible upstream minimatch patch exists in the required old major ranges at this check.

Hosted revisions and results are recorded in [the final report](final-report.md). The first new hosted matrix was cancelled on sibling images by fail-fast after the research gate correctly failed; that partial run is not accepted as a complete image scan. The initial promtool behavior run failed because its read-only container lacked temporary storage; a bounded tmpfs was added. Superseding results must be used.

## Scope boundaries

The user confirmed `Abhishek's workspace` for read-only Render checks. Initial metadata showed only the existing Custerra demo and its database; that historical read-only scope was later expanded by explicit separate free staging authorization below. Existing demo still runs source `88bfc649e5038e172e25d02da3db3daebbc4dcd1`, deploy `dep-dbiaeqbncjis73aq7rag`; this is not V2 acceptance. Recent metric queries returned empty series; no uptime/outage/SLO conclusion follows.

Live database expiry is **November 24, 2026, 17:50 UTC / 23:20 IST**. No live rows, dump or credentials were requested. The recorded earlier user deferral of backup remains in effect; independent encrypted backup status is unverified.

Internal acceptance reports remain local. Prior reports record an automatic-review rejection of uploading internal reports; this work preserves that publication boundary. No report upload was retried. Source/config/test changes were sent only to the existing private repository.


## Subsequent explicitly authorized free staging

The owner approved separate `custerra-v2-staging`, prohibited paid services/charges, selected Neon Free in Singapore after the requested comparison, and explicitly said **“do not do backup.”** Backup remained deferred. A new independent Neon Free PostgreSQL 17 project and Render Free manual-deploy service were created. Existing production resources, main and AbhiAI were unchanged. No payment method/add-on/paid plan was added.

Exact candidate `9d044676b7abda01b68024ba9b12aadc9e323596` became live at [custerra-v2-staging.onrender.com](https://custerra-v2-staging.onrender.com). New database Flyway history confirms all eleven migrations/checksums succeeded. Actual HTTPS checks: **40 pass / 1 failed**, weather upstream 502. A separate synthetic progress check verified 452 remaining vertices as the exact suffix of a 900-vertex generated route. Actual in-app browser verified a real public hazard map, saved Berlin–Potsdam route (906 vertices), local read-only offline copy, displayed seven-day expiry, and zero local copies after sign-out. Viewer was online; no real-device push/disconnected-network/positive-notice/compatible rollback acceptance is implied.

Sanitized evidence is local under `evidence/staging-*.json` and authentic screenshots. The private draft PR metadata was updated to acknowledge staging without uploading internal reports. Security and remaining external gates remain open; Phase 2 stays held pending the owner's acceptance decision or explicit approval to proceed despite blockers.


## Phase 2 authorized preparation and final verification

Owner answered yes to proceeding with GitHub profile/repository preparation despite the Phase 1 blockers. Created the public profile README with an explicit noreply author address; added only verified public LinkedIn/GitHub/roadmap links. Browser verified final rendering and saved public pins for AbhiAI backend, AbhiAI frontend and Atomic Model. Updated relevant descriptions/topics without changing existing visibility.

Created ten nonduplicated issues (#2–#11), with real acceptance criteria and sanitized evidence. Prepared 20 allowlisted README/docs/templates/policy/screenshot files on private `docs/github-portfolio`, commit c9e3f5b89be049f97848558dc2c2d7735948bd2e; draft PR #12 targets the technical acceptance branch, not main. New-file scan, relative links, YAML forms, whitespace and all remote blob identities pass. Actual GitHub rendering of screenshots/Mermaid was inspected. No application/workflow code changed. An unnecessary branch-creation CI run was cancelled; current GitHub Actions billable usage is $0 under included allowance. No subscriptions/billing changes.

Refreshed all advertised reachable refs after PR creation: 17 commits/441 blobs/eight advertised refs. Full history secret scan retained one manually verified public-storage-identifier false positive, no confirmed credential; no LFS/submodule dependencies. Three author-email identities remain an owner publication-review item. Licence/asset/provider/native distribution and independent review gaps are explicit. Internal reports remain local; no licence, visibility, production, paid service or live backup action occurred. See the consolidated final report and local `docs/github-portfolio` evidence.
