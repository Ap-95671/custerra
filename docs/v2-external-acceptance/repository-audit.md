# Phase 27.1 — Repository and release audit

Status: VERIFIED WITH LIMITATIONS. Initial inspection November 1, 2026.

The shared workspace contains the existing V2 Java/Spring, Next.js, PostgreSQL/Flyway V1–V11, research, tests and container infrastructure. Branding and public APIs are preserved. There is no `.git` metadata here, so a current local commit, working-tree diff and upstream relation cannot be asserted. Historical test results are reference evidence only; relevant checks will be rerun for Phase 27.

The newly connected GitHub service confirms private `Ap-95671/custerra` (repository ID 1434742010), default branch `main`, with repository access. The prior hosted acceptance record identifies commit `88bfc649e5038e172e25d02da3db3daebbc4dcd1` and Render deploy `dep-dbiaeqbncjis73aq7rag`; these identifiers are historical until the current GitHub/Render state is inspected. No source was pushed and no public deployment was triggered during this initial audit.

Current source contains migrations V8–V11, generated-route progress/revision history, durable execution status and B2B scopes absent from the documented V1–V7 hosted acceptance. Current supported versions are Spring Boot 4.0.9, Next.js 16.4.3 and Zod 4.6.7. The root Blueprint still selects process-only `/api/v1/health`; the local V2 web `/health` includes database-aware readiness. Staging configuration must use dependency readiness and remain separate from production.

Configuration inspection recorded key names/presence only, without exposing values. Runtime GitHub/Render/FIRMS/backup credentials were not present in the shell. Existing `.env` and `.env.push` remain excluded from publication. Their contents do not authorize private live-data access or real notifications. The connected services may support further metadata inspection; live data export remains separately approval-gated.

Safe version-control plan: inspect the actual upstream branch/commit; preserve its history in a separate checkout or private review branch; overlay only an allowlisted, secret-scanned V2 source snapshot; compare additions/changes without deleting remote-only files; run hosted verification on that review branch. Do not initialize an unrelated replacement history or push the current folder blindly to the production-tracked branch. Record exact release hashes before any rollout.

Initial evidence: [initial-state.json](evidence/initial-state.json). Additional upstream and current-run evidence will be linked as verification proceeds.

## Current upstream/control-plane verification

The connected GitHub repository currently resolves `main` to `8c62f9361ab51de7ca84f07e97dbbe9bd8c0a1be`, tree `4348c60c8f8d8d1b81addbccc03b60922a311980`. The complete recursive tree was retrieved without truncation (546 entries). The remote backend POM is still Boot 4.0.7; local V2 uses 4.0.9.

Render confirms Custerra’s latest deploy is `dep-dbiaeqbncjis73aq7rag`, status `live`, commit `88bfc649e5038e172e25d02da3db3daebbc4dcd1`. GitHub main’s later change is documentation-only. The public service `srv-dbfpbta9lscs73dv8dr0` tracks **main with commit auto-deploy enabled**. Publishing V2 to main could therefore deploy and migrate the live database; no main update is authorized or performed. Hosted CI work must use a separate private review branch. The unrelated AbhiAI service is outside scope.

The confirmed database remains Available and expires November 24 at 17:50 UTC. Current metadata inspection does not establish HTTP feature availability or live backup protection. A size-only connection failed before user data access; its failure is recorded separately in the preservation plan.


## Runtime hardening follow-up

After Render's Docker skill became available, the private candidate was extended with removal of build-only npm/Yarn and pip/setuptools/wheel from runtime filesystems and hosted read-only, no-network checks. No production service setting or database was changed. The current follow-up fingerprint and complete result are recorded in release-source.json and final-acceptance-report.md; previous hosted evidence remains retained separately. All 401 current code blobs/modes were verified against the private tree. Internal reports remain local.
