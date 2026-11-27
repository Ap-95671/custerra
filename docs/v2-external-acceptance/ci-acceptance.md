# Phase 27.3 — Hosted Git and CI acceptance

Status: FAILED for overall acceptance; eight hosted jobs passed and the strict dependency job failed. Executed November 1, 2026.

Private candidate `bff7a3cc1fe130f7646b8fbc41ba12b3eca6cf44` on `phase27/release-candidate`; [actual hosted run](https://github.com/Ap-95671/custerra/actions/runs/41314501249). Source fingerprint `sha256:566abfa4b3884c9284b7d0ca0c314c7ca763b9a1d31c5fcdcaa177c0b0e6a077`. All 401 allowlisted code-file blobs/modes match the candidate tree. Existing main remains `8c62f9361ab51de7ca84f07e97dbbe9bd8c0a1be`; it was never updated. Render automatically watches main, so the candidate is intentionally isolated.

| Job | Actual conclusion |
| --- | --- |
| frontend | SUCCESS |
| containers (frontend) | SUCCESS |
| research | SUCCESS |
| containers (ml) | SUCCESS |
| containers (backend) | SUCCESS |
| backend | SUCCESS |
| containers (demo) | SUCCESS |
| source-secrets | SUCCESS |
| dependency-report / osv-scan | FAILURE |

Current backend: **204 passed, zero failures/errors, three opt-in live tests skipped** (207 discovered). Frontend: **27 unit / 26 Chromium browser tests passed**, lint/type checks and production build passed. Research: **5 passed, one warning**. Eight script tests passed (six encryption-envelope / two publication-scope). Backend packaged an executable JAR, PostgreSQL 17 integration/migration fixtures passed and fresh synthetic ordinary/encrypted restore completed. API, frontend, research and combined-demo images built. These are current hosted results, not historical Milestone 26 counts.

Actual commands are in [workflow source](../../.github/workflows/verify.yml): Maven verify; npm ci/lint/test/build/typecheck and Playwright; pinned Python requirements/pytest; script unittest discovery; fresh/upgrade/recovery scripts; four Docker builds; Gitleaks, OSV and Trivy. Ubuntu runners use Java 21 and isolated PostgreSQL 17 fixtures. No deployment job exists. [Counts](evidence/hosted-test-summary.json), [artifact summaries](evidence/runtime-hardening-artifacts.json), [run/source evidence](evidence/release-source.json).

OSV reports two distinct vulnerable development minimatch versions, **3.1.5 / 10.2.6**, GHSA-g3hv-75wg-m249 (CVE-2026-118764). Strict failure remains enabled. A compatible lint-toolchain remediation is unresolved; forcing a major override breaks current callable/default APIs. No scan suppression or unsupported peer combination is treated as a fix. A real successful overall hosted run is still required.

Gitleaks reports zero source findings after a narrowly documented allowance for a public localStorage namespace. Trivy successfully produced reports but **did not clear the images**: frontend/demo have high/critical findings and research has high findings, requiring package/base-image triage. Container jobs are report-only and their green status must never be described as vulnerability-free acceptance. SARIF code-scanning upload is disabled for private-repository entitlement compatibility; artifacts remain available.

The combined demo passed a hosted-only disposable HTTP/outage/replacement experiment at 512 MiB / 0.15 CPU; see [reliability](reliability-report.md). It was not deployed to Render and does not establish production readiness.

Publication preserved Git history and remote-only files without another full Mac checkout. Only source/tests/config/assets were included; real .env, keys, archives, logs and generated/dependency folders were excluded. Automatic review rejected uploading internal operational/security/evaluation reports. All new acceptance reports and root research results remain local; rejected content was not retried through another transport. Existing upstream documents were preserved.

Earlier hosted failures exposed a Linux screenshot-path assumption, container-loopback recovery mismatch and a false-positive public constant; focused fixes were rerun in this final revision. Previous failing runs are not counted as successful acceptance. Branch protection, immutable release-image retention and independent review remain pending.

Runtime hardening: three extra disposable read-only/no-network image checks passed after removing unused runtime package managers. Frontend/demo high scan entries decreased 54→48 each and research 51→46; other findings remain visible. The strict dependency gate remains FAILED. [Remediation/vendor evidence](evidence/dependency-remediation.json).
