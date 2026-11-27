# Phase 27.4 — Controlled staging deployment

Status: PENDING. No staging service/database has been provisioned or deployed.

The prepared [staging Blueprint](../../infrastructure/render-staging.yaml) uses a separately named free web service, the private review branch, manual deployment, dependency-aware `/health`, production configuration guards, secure cookies, separate operator-supplied database settings and operations credentials. Monitoring and dispatch remain disabled. It creates no database and references no production database. It is not safe to fill those settings with the live database merely to make startup succeed.

A separate authorized PostgreSQL 17 staging database, its verified TLS/allowlist, source revision, free-tier eligibility/shared quotas and any required budget still need confirmation. No assumption is made that a second free database is available. Backup is deferred by the user; production migration/public rollout remain blocked. The existing public demo is an older release and is not the V2 staging acceptance target.

Current external inspection confirms the old Render deploy is `live` in the control plane. One bounded public `/api/v1/health` request timed out at 45 seconds; that process-only probe neither proves an outage nor verifies V2. See [HTTP evidence](evidence/existing-demo-http.json). Cold starts and sleeping free hosting remain relevant.

Hosted CI builds the separate images and the combined demo. A disposable synthetic combined-runtime rehearsal is configured for the observed **512 MiB / 0.15 CPU** budget, with actual HTTP session/CSRF/proxy/inbox/B2B checks, PostgreSQL outage readiness and replacement. This remains an isolated CI experiment, not deployed HTTPS/cookie/ownership/journey acceptance. Final results are linked in the [acceptance report](final-acceptance-report.md).

Staging gate checklist: approved isolated database; exact candidate commit; HTTPS readiness; production cookie/CSRF behavior; owned account/route/journey workflow; bounded real providers; notice state with dispatch disabled; private diagnostics; controlled outage/restart; version-compatible rollback. Each requires evidence on the actual staging target before it is marked verified.

Final hosted combined-runtime rehearsal passed at 512 MiB / 0.15 CPU; exact measurements are in [reliability](reliability-report.md). This changes the rehearsal outcome only: actual staging remains PENDING, no hosted V2 target was deployed.
