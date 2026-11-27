# Phase 27.12 — Custerra V2 release candidate

Status: BLOCKED for production rollout. Review candidate prepared; overall CI FAILED and staging/live recovery/independent acceptance remain incomplete. No production deployment, migration, paid resource, DNS change or real notification occurred.

## Identified source and dependency inputs

- Repository: private `Ap-95671/custerra`; branch `phase27/release-candidate`.
- Commit: `bff7a3cc1fe130f7646b8fbc41ba12b3eca6cf44`; tree `28e907e23b1b375e9e0b1de055840e9f45b499ff`.
- Core-source fingerprint: `sha256:566abfa4b3884c9284b7d0ca0c314c7ca763b9a1d31c5fcdcaa177c0b0e6a077`; 401 code-file blobs and modes verified against remote tree.
- Main: `8c62f9361ab51de7ca84f07e97dbbe9bd8c0a1be` unchanged. No local .git metadata was manufactured or upstream history replaced.
- Current hosted verification: [run 41314501249](https://github.com/Ap-95671/custerra/actions/runs/41314501249), overall FAILURE; eight jobs success / strict OSV failure.
- [Dependency input hashes](evidence/dependency-inputs.json): frontend npm lockfile, backend POM and pinned Python requirements. Maven/Python dependency files are not a fully locked, independently reproducible toolchain; floating image tags and action tags remain limitations.

## Actual image identities from hosted CI

| Image | Docker image ID |
| --- | --- |
| frontend | `sha256:50c4579f92f7f99e612782af9e8a8ec9acb5a0e041df58f2c0ceb4e70e9162cc` |
| ml | `sha256:7b09e7449e77186cddee5a285296e88e10eca7db351ee05260f8b648f284c4a6` |
| backend | `sha256:d44b8b0dfac84e16f2e78996bbf7984cfc5f218554c8bc2109333382a094efad` |
| demo | `sha256:5e8d8d9b1650879303a24f34e8c732a13b0e51e9f0e4f6465afcca4f46ea9136` |

These are build image IDs, not immutable registry deployment digests. Images were ephemeral on hosted runners; report artifacts were retained, image archives were not downloaded to this Mac or published as deployable releases. Pin/test base-image digests and retain an approved immutable image before rollout or claiming exact-image rollback availability. Scan findings remain unresolved.

## Migration inventory

- `V1__initial_schema.sql`
- `V2__history_and_journeys.sql`
- `V3__hazard_advisory_information_type.sql`
- `V4__multi_hazard_monitoring.sql`
- `V5__accounts_and_resource_ownership.sql`
- `V6__notification_delivery.sql`
- `V7__api_clients_and_usage.sql`
- `V8__generated_journeys_and_progress.sql`
- `V9__journey_evidence_revision_history.sql`
- `V10__worker_execution_status.sql`
- `V11__api_client_scopes.sql`

Fresh-schema V1–V11, legacy V4→V11 record preservation, rejected-SQL transaction rollback and isolated recovery passed in current hosted fixtures. No production migration or live-record preservation test occurred. A fixture digest match does not prove private live data is protected.

## Environment and controlled deployment checklist

Use the unapplied [separate staging Blueprint](../../infrastructure/render-staging.yaml), verified PostgreSQL 17 TLS connection, independent synthetic staging database, separate operations token and secrets. Confirm production profile, same-origin API proxy, HTTPS, secure session cookies, CSRF and dependency-aware `/health`; monitoring/dispatch false, no production subscriptions or FIRMS key assumed. Confirm actual plan eligibility and provider budgets without enabling paid services.

Before any production action: resolve strict dependency failures and container findings; complete actual HTTPS staging acceptance; verify approved recovery and key custody when the user resumes backup; retain a V11-compatible rollback image; obtain explicit production action approval with revision, migration effects and rollback plan. Deploy only the approved immutable source/image, verify deployed identity and run controlled authenticated/ownership/route/journey/readiness smoke checks. Enable polling/dispatch only with separate authorized configuration and bounded provider budgets. No public load experiment is permitted by this candidate record.

## Rollback and recovery constraints

The current public Render source is old V1 `88bfc649e5038e172e25d02da3db3daebbc4dcd1`. It must not be assumed to handle V11 generated-route records and new PLANNED/COMPLETED/CANCELLED states. Its old UI/geometry expectations differ. Prove a V11-compatible previous V2 image or use an approved forward fix before migration. The demonstrated container replacement uses the SAME candidate image; it is not cross-version application rollback proof.

Prefer compatible application rollback without reversing Flyway SQL. Never automatically restore over live records or execute reverse migrations. A live restore/cutover requires separate authorization and reconciliation of writes after the backup. No rollback/cutover RTO is accepted from tiny fixture timings.

## Known limitations and external acceptance

Live backup explicitly deferred by the user; production data recovery not accepted. No staging provisioned, actual supported-device push not tested, FIRMS live key absent, no sustained collector/SLO evidence, independent security/privacy/legal review outstanding. Source-only candidate publication excludes new internal reports after automatic review rejected report uploads. See [final report](final-acceptance-report.md), [CI](ci-acceptance.md), [security](security-and-privacy-review.md) and [provider licensing](provider-licensing-review.md).

Runtime package-manager removal is included in this current revision; three hosted read-only/no-network checks passed. This reduces reported findings without clearing remaining image/lint gates. The previous source and reports are retained as pre-hardening evidence.
