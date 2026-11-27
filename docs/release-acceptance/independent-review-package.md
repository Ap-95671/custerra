# Independent reviewer package and signoff checklist

Prepared November 1, 2026. **All independent signoffs PENDING.** Codex's internal review and tests are not external certification.

Review the exact source in [draft PR #1](https://github.com/Ap-95671/custerra/pull/1), its base candidate, final source fingerprint, hosted logs/artifacts and dependency inputs in the final report. Internal reports stay local; grant qualified reviewers access through an owner-approved private process. Never include live credentials, private location history or backup keys in the package.

Supporting material: [security findings](security-remediation.md), [privacy](privacy-review.md), [provider access/rights](provider-licensing.md), [staging/operations/rollback](staging-and-operations.md), existing [scientific release gates](../v2-external-acceptance/scientific-release-gates.md), API/architecture documentation and actual tests. Source scanning does not replace the later full-history publication audit.

## Security reviewer — PENDING

- [ ] Record reviewer identity, independence/conflicts, date, exact commit/image and tested environment.
- [ ] Validate threat model/trust boundaries, session rotation/expiry/CSRF/cookies, proxy and cross-account resource access.
- [ ] Attack B2B key lifecycle/scopes/quotas, rate limiting and public/private endpoint isolation.
- [ ] Review secrets/logging, provider/push SSRF/redirect/DNS/egress protections, DB roles and containers.
- [ ] Resolve every high/critical image finding with installed-file/reachable-path/vendor evidence or a tested patch; explicitly decide old-major minimatch advisory applicability. No undocumented waivers.
- [ ] Verify actual HTTPS staging, protected metrics, incident controls and compatible rollback/recovery artifacts.
- [ ] Sign ACCEPT / ACCEPT WITH EXPLICIT LIMITATIONS / REJECT, list open findings, owner and deadline.

## Privacy reviewer — PENDING

- [ ] Verify actual data flow: coordinates/routes/progress, provider disclosure, subscriptions, backups and logs.
- [ ] Decide consent, retention, account erasure/export, offline/shared-browser risk and lock-screen payload requirements.
- [ ] Inspect authorized deployed storage/access/retention; test deletion/revocation and document backup exceptions.
- [ ] Record exact jurisdiction/use case, scope, evidence, required changes and dated decision.

## Licensing/commercial reviewer — PENDING

- [ ] Inspect provider/product terms for actual intended paid/research/portfolio usage; distinguish service entitlement from data rights.
- [ ] Verify attribution, redistribution, caching/derivative databases, API budgets, NASA product restrictions and third-party assets.
- [ ] Resolve Open-Meteo commercial access and FOSSGIS/OSM capacity before B2B expansion.
- [ ] Record sources/version/date, intended territories/business model and uncertainty; no institutional/legal endorsement inferred.

## Scientific reviewer — PENDING where required

- [ ] Keep research classifier isolated; do not describe engineering tests as predictive validation.
- [ ] Independently assess geographic/temporal leakage, calibration, uncertainty and false-positive/coverage limitations for any proposed scientific claim.
- [ ] Preserve thermal anomaly vs confirmed incident, modeled advisory vs official warning and missing evidence vs safety distinctions.

## Signoff record

| Domain | Reviewer | Date | Source/image | Environment and evidence | Decision / conditions |
| --- | --- | --- | --- | --- | --- |
| Security | Not appointed | — | — | — | PENDING |
| Privacy | Not appointed | — | — | — | PENDING |
| Licensing/commercial | Not appointed | — | — | — | PENDING |
| Scientific claims, if released | Not appointed | — | — | — | PENDING |

Owner authorization for provisioning, live data export, production rollout, repository publication and final software license is separate from reviewer decisions. No reviewer has been contacted or message sent by this work.

## V3 local review addendum — 4 November 2026

The V3 local changes are not represented as deployed or present in the earlier linked PR. Use [the consolidated current report](../v3-frontend.md), its local source manifest, current locked dependencies, actual source-backed product captures and final verification evidence. No external reviewer was contacted and all independent decisions remain pending.

Review the added NWS/EONET trust boundaries, raw source text/geometry, bounded JTS work and polar/approximation limits; owner/CSRF isolation and retention for V12/V13; route-switch cancellation; source-update correlation without proximity merging; offline remaining-segment privacy; regional scope and source rights. Verify the native-notification stages separately. The V13 synthetic encrypted restore and earlier-backend boot preserve data locally, while live preservation/rollback acceptance remains open. The new two-direction/bootstrap research diagnostics do not constitute external predictive validation.
