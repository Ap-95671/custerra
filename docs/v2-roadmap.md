Current status: local implementation/testing of Milestones 21–26 is recorded in [the consolidated report](custerra-v2-report.md). Production, live preservation, hosted CI, external provider/device and commercial acceptance remain distinct pending gates.

# Custerra V2 execution roadmap

The supplied Milestones 21–26 brief is implemented sequentially. Local verification and external acceptance are separate gates; a code change alone does not complete a milestone.

| Milestone | Scope | Acceptance gate |
| --- | --- | --- |
| 21 | Audit, stability, security, isolated backup/restore, logo | Fresh tests/builds, migration/recovery evidence; live preservation explicitly pending |
| 22 | Generated-route saving, lifecycle and opt-in progress | Full geometry, owned updates, conservative remaining-route monitoring, geometry/concurrency/mobile tests |
| 23 | Provider reliability and coverage | Current provider contracts/terms, revision/failure/freshness tests; authorized FIRMS live verification separately |
| 24 | Research validation | Reproduce existing experiment, provenance, baselines/calibration/error analysis; research stays isolated |
| 25 | Mobile, notifications, durable work, offline privacy | Restart/failure tests, freshness/storage clarity; no claim of cross-device receipt without devices |
| 26 | Release readiness | CI/load/recovery evidence, B2B checks, licensing and explicit production blockers |

Preserve the existing Java 21/Spring Boot, Next.js, PostgreSQL and research modules. Keep manual waypoint APIs compatible. Do not truncate generated geometry to twenty points or interpret missing evidence as LOW risk. No live infrastructure/database migration, real push notifications, continuous external polling or billable resources is authorized by this local implementation work.

The free database's reported November 24, 2026 expiry is a priority: local recovery tooling does not replace an authorized, independently stored and restore-verified live backup. See [recovery](backup-and-recovery.md). Git metadata is absent in this workspace; the previously documented hosted revision cannot be proven identical to local source.
