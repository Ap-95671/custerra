# Phase 27.9 — Security/privacy review preparation

Status: VERIFIED WITH LIMITATIONS for automated checks; independent qualified audit PENDING. Codex's inspection is not independent security certification.

| Review area | Implemented/tested evidence | External reviewer focus |
| --- | --- | --- |
| Sessions/passwords | BCrypt cost 12; real HTTP session rotation and logout/CSRF cases | Hosted HTTPS, cookie domains, account recovery/abuse and session persistence |
| Ownership | Owned journey/history/inbox/subscription/client predicates; foreign IDs denied | Independent cross-account adversarial review |
| B2B | High-entropy hashed keys, scopes, expiry/revoke/rotation, atomic quotas/accounting | Key custody, plan administration, abuse and distributed limits |
| Operations | Separate token and private metrics/aggregate worker endpoints | Host network isolation, collector credentials and audit trail |
| SSRF/providers | HTTPS configuration validation, redirect rejection, response/time/geometry bounds, push endpoint checks | Operator-configured target trust, egress policies and real-provider edge cases |
| Dependencies | Hosted OSV/container reports; source scan; supported application patch versions | Two development minimatch versions remain flagged; container findings need triage |
| Backups | Authenticated envelope, private modes, empty loopback restore and tamper tests | Live backup explicitly deferred; key custody, source authenticity, independent storage not accepted |
| Logging | Sanitized API/provider failures and aggregate diagnostics | Deployed logs, retention, access and sensitive-label review |

The source secret scan initially flagged the **public localStorage namespace** in `frontend/public/offline-store.js`. The reviewed one-line `gitleaks:allow` annotation applies to that non-credential constant only. The scanner remains enabled; no real secret pattern/file-wide scan was disabled. No live secret was rotated or copied into source. Real `.env`, keys, archives, dependencies and logs are excluded from publication/build context. New internal acceptance reports stay local after automatic upload review rejected them.

The strict OSV job reports minimatch **3.1.5 and 10.2.6**, both development-only, affected by GHSA-g3hv-75wg-m249, fixed in 11.0.1. npm's propagated package count is not the same as distinct vulnerable-version count. The old callable/default import API is still used by the current lint stack; an indiscriminate major override or unsupported peer combination was not forced. No strict gate is relaxed to manufacture a green run. A compatible toolchain remediation or an explicitly reviewed policy decision remains necessary.

Privacy: progress is opt-in, latest-only, stale after five minutes for narrowing and expires after 24 hours; physical cleanup can lag on sleeping hosts. Saved journey/history retention is user-controlled; no complete account erasure/export workflow or final business retention program is claimed. Push endpoint/key material and API usage need protected retention. Usage stores operation/status/timing, not raw queries/coordinates. Offline copies last up to seven days in an unencrypted browser profile; raw shared position is omitted, while route/remaining-evidence context can still reveal travel information. Browser cleanup can erase copies. No private live user rows were inspected in this phase.

Required qualified review: threat model; hosted authentication/ownership/SSRF tests; dependency/base-image triage; consent/retention/erasure/privacy notices; backup/key recovery; operational access/alerts; sign-off with scope, date and remaining risks. Existing public demo remains an older unpatched source revision; candidate fixes are not yet deployed.

## Final hosted scan outcomes — November 1, 2026

Gitleaks: zero findings in this source snapshot; this is not a full historical secret audit. OSV: strict job FAILED on two development minimatch versions. Container scan counts below are package/advisory occurrences, may overlap and do not establish exploitability or independently validate a fix.

| Image | Critical | High | Medium | Low |
| --- | --- | --- | --- | --- |
| frontend | 1 | 48 | 89 | 83 |
| ml | 0 | 46 | 62 | 61 |
| backend | 0 | 0 | 53 | 4 |
| demo | 1 | 48 | 89 | 83 |

Frontend/demo also each have two UNKNOWN findings; research has eight UNKNOWN. The critical reported entry is zlib1g CVE-2023-45853, with no fixed version in the report. High findings span OS/base packages and bundled tooling (including undici/brace-expansion), with research findings also including msgpack/setuptools/urllib3. Distribution-specific applicability, reachable runtime components and supported fixes require explicit triage; no finding is silently waived. Details and exact installed versions are in the local [summary](evidence/runtime-hardening-artifacts.json); complete scanner reports are retained by the linked GitHub run. Container scan success means report generation only. Production security acceptance is BLOCKED until triage/remediation and qualified review.


## Supported runtime remediation follow-up

The follow-up removes build-only npm/Yarn from the Next/combined runtime filesystems and pip/setuptools/wheel from the research runtime after dependency installation. Build/development dependencies and strict security gates are preserved. Disposable read-only, no-network image checks verify package-manager absence and actual Next imports or FastAPI health/inference/input rejection. These run on hosted machines; this Mac downloads report summaries only. The follow-up workflow completed: all three runtime checks passed. Scan counts in the table above are current; the baseline is preserved in hosted-ci-artifacts.json. Frontend/demo high findings decreased from 54 to 48 each and research from 51 to 46. Remaining findings and the strict lint gate are unresolved.

Primary [Node Docker guidance](https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md) recommends runtime images without unnecessary package managers. [Debian's CVE-2023-45853 record](https://security-tracker.debian.org/tracker/CVE-2023-45853) notes that bookworm's zlib did not build the affected contrib/minizip component. This is scoped vendor evidence for independent applicability review, not a global waiver; the raw scanner finding remains visible. [Current npm/advisory compatibility evidence](evidence/dependency-remediation.json) records why the strict lint gate is still unresolved.
