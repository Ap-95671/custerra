# Cycle 6 integration evidence

29 November 2026

[Draft PR #20](https://github.com/Ap-95671/custerra/pull/20) targets `development/custerra`. Its base for these corrections is `a5615f7`, which includes the README, getting-started and architecture updates made directly on GitHub. Live ingress, authorized outbound delivery, native device push and full beta acceptance still require controlled staging. [Staging procedure](cycle-6-staging.md)

## Map and browser regression

The previous hosted run failed the `/map` document-width assertion at 360 CSS pixels after selecting Manali and rendering nearby evidence. Its Ubuntu 26.04 x86-64 runner used Playwright Chromium 156.0.8078.4. Local Linux Chromium on ARM64 and in an x86-64 Ubuntu 26.04 container passed the isolated 360 px baseline assertion. At 360 px with a 26 px root font, the original account link reached x=369.7 px and its avatar reached x=365.7 px. The document widened to 370 px. The corrected layout stayed at 360 px with the same larger text. The original 320 px header also dropped the wordmark. The hosted failure artifact records the same visible header and map controls but contains no geometry to confirm which element crossed its viewport. Leaflet's projected tile pane also has a wide internal scroll extent which the map viewport contains. [Original failing browser job](https://github.com/Ap-95671/custerra/actions/runs/46183692915/job/141098734759)

The ≤375 px header now uses two rows and shares its offset with the keyboard-accessible navigation drawer and scrim. The map actions can reflow, location form columns can shrink, and attribution and popup content wrap within the map viewport. The Playwright checks measure the document and individual controls after selecting a place, opening search and inspecting a report. They cover 320, 360, 390, 768 and 1440 px in English and Hindi and exercise drawer focus, search focus and evidence tab navigation. Both 360 px cases also check enlarged text. The complete local Linux Chromium suite passed 100 tests. Two opt-in live capture tests were skipped; the [Cycle 6 gallery](../assets/screenshots/README.md#cycle-6-candidate) was captured separately from the running app.

## Runtime acceptance

| Profile | Role | Local synthetic evidence |
| --- | --- | --- |
| Split Next.js and Spring Boot, with private PostgreSQL and separate research service | Primary Cycle 6 acceptance. GitHub Actions builds and rehearses the API and web pair. The research service has separate test and image jobs. | API 1,280 MiB, web 512 MiB and PostgreSQL 384 MiB, one vCPU per container. Readiness returned HTTP 503 on database loss. Database recovery took 1.17 seconds and API replacement took 11.97 seconds. V32 and the synthetic account digest remained intact. [V32 capacity rehearsal](../custerra-cycle-6-2026-11-28.md#final-v32-arm64-split-result) |
| Combined container, 2 GiB and one vCPU | Full-feature demo rehearsal with a separate database. Readiness has a 120-second CI deadline. | The corrected image reached readiness in 12.90 seconds. Database stop-to-recovery took 4.28 seconds and app replacement took 15.15 seconds. All 32 migrations and table digests were intact. The observed cgroup peak was 599.8 MiB and there was no cgroup OOM kill. |
| Combined container, 512 MiB and 0.15 vCPU | Legacy compatibility measurement. Cycle 6 full start is unsupported at these settings. | PostgreSQL connected and Flyway applied V32. The 144 MiB Java heap ran out of space while loading the population grids, which also prevented historical flood initialization. The supervisor therefore never started Next.js. The cgroup peak was 412.0 MiB with zero cgroup OOM events and CPU throttling in 481 of 484 sampled periods. The revised supervisor reported the API exit and ended the rehearsal with status 1. [Original hosted readiness failure](https://github.com/Ap-95671/custerra/actions/runs/46183692915/job/141098734754) |

The full combined image uses a 768 MiB maximum Java heap and a 192 MiB Node old-space limit. Its supervisor waits for API readiness before booting Next.js and exits if the API process dies before becoming ready. GitHub Actions collects synthetic logs and cgroup measurements on either outcome. A reduced build with equivalent Cycle 6 functionality has not been established.

Re-run the legacy measurement as a separate compatibility experiment:

```sh
docker build -f infrastructure/Dockerfile.demo -t custerra-demo:cycle6 .
python3 scripts/verify-demo-runtime.py --image custerra-demo:cycle6 \
  --memory-mib 512 --cpus 0.15 --readiness-seconds 150 \
  --report verification/legacy-demo-runtime.json
```

## Independent advisory enforcement

Every successfully built image gets a Trivy advisory report and a strict HIGH and CRITICAL evaluation, including unfixed findings. Runtime verification has its own steps and runs even if the advisory gate fails. A scanner error fails the job and leaves the enforcement step unevaluated. Image identity, advisory JSON, gate results and runtime artifacts are uploaded when available. The split runtime has its own result and artifact. [Verification workflow](../../.github/workflows/verify.yml) · [Current PR checks](https://github.com/Ap-95671/custerra/pull/20/checks)

## Earlier pull requests

[PR #19](https://github.com/Ap-95671/custerra/pull/19) head `e87ff8c` is an ancestor of the candidate, including the merge of the V3 screenshots. The candidate retains the V3 workspace and evidence flows, landing and navigation, route assessments with Caltrans evidence, history, saved places and journeys, API access, separate research and the V1–V13 migration sequence. Cycle 6 extends that sequence through V32. Carry the linked issues #14–#18 into integration tracking and resolve #19 as superseded after the candidate is accepted. [V3 completion audit](../custerra-v3-completion-audit.md)

[PR #1](https://github.com/Ap-95671/custerra/pull/1) head `9d04467` is on a separate lineage. All fourteen changed files were compared against the candidate.

| File | Current candidate |
| --- | --- |
| `.github/workflows/monitoring.yml` | Same rule validation and isolated promtool test workflow. |
| `.github/workflows/verify.yml` | Carries strict image advisory acceptance, now independent of runtime readiness. |
| `ProviderHttp.java` | The identifying Custerra User-Agent remains in the shared bounded HTTP transport, which now also supports conditional requests. |
| `ProviderHttpSecurityTests.java` | Same security regression tests. |
| `frontend/e2e/auth.spec.ts` | The expired-session test still waits for the authenticated load to finish before expiring the session. |
| `infrastructure/Dockerfile.backend` | Same distribution upgrade and image hardening. |
| `infrastructure/Dockerfile.demo` | Patched distribution, package-manager-free runtime and measured Cycle 6 startup settings. |
| `infrastructure/Dockerfile.frontend` | Updated Alpine base and package-manager-free runtime retain the distribution upgrades. |
| `infrastructure/Dockerfile.ml` | Updated Alpine base and package-manager-free runtime retain the distribution upgrades. |
| `infrastructure/monitoring/alerts.test.yml` | Preserves the existing rule scenarios and adds database connection-pool saturation coverage. |
| `infrastructure/monitoring/alerts.yml` | Preserves the six earlier rules and adds database connection-pool saturation. |
| `infrastructure/monitoring/prometheus.yml` | Same private metrics scrape configuration. |
| `scripts/check-container-advisories.py` | Same strict gate, including unfixed advisories. |
| `scripts/tests/test_container_advisories.py` | Same tests of the advisory gate. |

No unique source change from #1 needs a merge. Preserve its independently collected V2 staging evidence and keep Cycle 6 staging acceptance open before closing #1 as superseded.
