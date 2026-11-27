# Security remediation and residual findings

Date: November 1, 2026. Internal engineering assessment only; independent acceptance PENDING.

## Changes and evidence

| Finding | Classification | Action | Acceptance |
| --- | --- | --- | --- |
| Container jobs previously succeeded with HIGH/CRITICAL reports | CI configuration gap | Add fail-closed severity gate, test missing/malformed data, preserve full reports, disable matrix fail-fast | Implemented; current hosted outcomes in final report |
| Runtime base package updates not explicitly refreshed | Container maintenance | Pull bases and apply available distribution upgrades without changing runtime family | Built/scanned on hosted runners; an available update is not proof all CVEs are fixed |
| Public routing requests used library identification | Provider access-policy gap | Identifying application User-Agent; regression test | Local test passes; routing attribution/fix-map link already exists |
| Expiry browser fixture could expire during initial loading | Test reliability defect | Wait for enabled reload control before changing fixture state | Full Chrome 26/26; five focused repeats |
| minimatch 3.1.5 / 10.2.6, GHSA-g3hv-75wg-m249 | Development-only advisory match; old-major upstream compatibility blocker | Verify latest package/peer metadata; retain strict OSV, no suppression or forced override | BLOCKED upstream; no supported old-major patched release observed |

Current npm reports 12 moderate propagated package findings, zero high/critical. Its suggested old ESLint/plugin downgrades do not establish a compatible safe fix and were not applied. The maintainer's [advisory](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249) describes 10.2.6 preprocessing and a fix in 11.0.1; the broader scanner range also flags 3.x. Applicability to 3.x needs upstream clarification; **no false-positive waiver has been approved**. Registry metadata still shows ESLint requiring 10.x and JSX-a11y requiring callable 3.x with ESLint peers through 9. Development globs are repository-controlled; these packages are excluded from standalone runtime dependency scope. Untrusted PR linting still needs resource bounds.

Current bounded OSV lookup of 173 Maven/pinned Python coordinates has zero matches. This is version matching, excluding OS packages and arbitrary vendored code. See [OSV evidence](evidence/maven-python-osv.json) and [npm evidence](evidence/npm-audit.json). No dependency/lockfile changed.

## Container triage

Baseline raw reports are in hosted run [41314501249](https://github.com/Ap-95671/custerra/actions/runs/41314501249); fresh run/image identities and gate counts are recorded in the final report. The baseline frontend/demo each had 1 critical + 48 high, research 46 high, backend zero high/critical. These are package/advisory occurrences, not distinct exploitable paths. The fresh research image still reports 46 high without a fixed version listed after a distribution refresh. No ignore list, `--ignore-unfixed`, severity downgrade or scanner disabling was added.

All 14 distinct high/critical CVEs in the previous image summaries were retrieved from the [Debian security tracker](https://security-tracker.debian.org/tracker/) on this date; [local vendor evidence](evidence/debian-advisory-review.json). Relevant source families:

| Family / CVEs | Investigation | Disposition |
| --- | --- | --- |
| zlib CVE-2023-45853 | Vendor says bookworm does not build vulnerable contrib/minizip from src:zlib | Likely distribution-specific false positive; retain raw finding, require installed-file/SBOM confirmation and independent approval before acceptance |
| util-linux CVE-2026-53613, -53615, -76642, -78408, -78409, -78410 | Mount/namespace/block-device utility paths; stable distributions differ. Debian marks -78409 bookworm not affected; trixie affected | No claim that all sibling binary packages are exploitable. Current distro patches absent for several entries. Do not mix unstable packages into stable base or blindly remove essential packages |
| acl CVE-2026-54369 | Privileged pathname ACL operations; stable update pending in vendor notes | Upstream/distribution limitation; non-root execution reduces exposure, does not waive gate |
| systemd CVE-2026-16742 | systemd-homed account-management path; scanner associates libsystemd/libudev binaries with source family | Installed library does not by itself establish homed is running. Verify image contents before scoped disposition |
| ncurses CVE-2025-69720 | infocmp CLI parsing; vendor calls stable impact minor | App does not call infocmp on user input; separate runtime library/source-package applicability review required |
| gzip CVE-2026-41992 | Crafted mixed-format CLI decompression sequence | No such application workflow found; keep finding until independently reviewed |
| perl CVE-2026-9538 | Archive::Tar memory allocation path | Check whether module exists in perl-base image; no user archive processing found; stable vendor update postponed |
| sqlite3 CVE-2026-119373 / -119586 | FTS5 negative-rowid workload / sqlite shell recovery command | Research serves JSON inference and does not open supplied SQLite files. No stable fixed versions listed; code-path/file presence still requires review |

Specific vendor references: [zlib](https://security-tracker.debian.org/tracker/CVE-2023-45853), [util-linux](https://security-tracker.debian.org/tracker/CVE-2026-53613), [acl](https://security-tracker.debian.org/tracker/CVE-2026-54369), [systemd](https://security-tracker.debian.org/tracker/CVE-2026-16742), [ncurses](https://security-tracker.debian.org/tracker/CVE-2025-69720), [gzip](https://security-tracker.debian.org/tracker/CVE-2026-41992), [Perl](https://security-tracker.debian.org/tracker/CVE-2026-9538), [SQLite](https://security-tracker.debian.org/tracker/CVE-2026-119373).

Final runtime users remain non-root. Build-only npm/Yarn/pip removal already existed and was preserved. A future smaller image is an option if vendor patches remain unavailable, but needs compatibility tests; this pass did not replace libc/distributions or rewrite the application. Remaining medium/low/unknown findings remain visible. Image scan green means only the scoped gate cleared, never general security certification.

## Internal technical review

| Area | Inspected controls | Remaining requirement |
| --- | --- | --- |
| Authentication/session/CSRF | BCrypt 12, byte-length bounds, default Spring CSRF, session rotation, HttpOnly/SameSite, production secure-cookie guard, POST logout | Actual staging HTTPS/session-expiry review; replacement loses in-memory sessions |
| Ownership | CurrentAccount predicates for journeys/history/notices/subscriptions; foreign IDs denied by persistence tests | Independent adversarial enumeration and cross-account review |
| B2B keys/quotas | 256-bit random keys, stored SHA-256, one-time key response/no-store, expiry/revoke/scopes, shared organization locks and atomic quotas | Independent abuse review; operator plan administration and retention |
| Throttling | Bounded process-local maps, transport peer address, no untrusted forwarding headers | Proxy can collapse users into one peer; replica/restart limits are not distributed abuse protection |
| Secrets/logging | Environment injection, redacted credentials/DTOs, sanitized provider errors, no raw query logging in app paths reviewed | Hosted access logs, support telemetry, retention and secret custody not verified |
| Provider SSRF | Fixed FIRMS host, HTTPS configuration, redirect rejection, bounded HTTP/CSV/XML, push-host allowlist | Operator target trust/egress/DNS and independent testing; Edge-specific endpoint support not claimed |
| Endpoint isolation | Separate stateless operations/B2B chains; constant-time operations token comparison; public proxy forwards only /api/v1 | Private collector connectivity; no operations metrics exposed publicly |
| Database permissions | Parameterized SQL, migrations V1–V11, schema validation and no automatic clean | Runtime/migration least-privilege role split not verified in hosting |
| Containers | Non-root runtime, build tools removed, current image checks, no source secrets in Docker context | Immutable retention, platform resource/capability controls, residual CVE dispositions |

Internal review is complete within this source/automated scope. Hosted configuration, privacy gaps, pending vulnerability applicability and independent signoffs prevent release acceptance. Current-source secret scans do not cover reachable Git history; full publication/history audit remains gated Phase 2 work.
