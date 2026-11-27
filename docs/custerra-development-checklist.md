# Custerra development checklist

Continuation started 25 November 2026 and resumed 27 November 2026. This ledger reconciles the original 34-section master brief, the continuation brief and the preceding implementation report. Status is per deliverable. A remaining item includes both an acceptance condition and an implementation or verification dependency. The worktree for this cycle is the source workspace at `/Users/abhishekprajapati/Desktop/natural-calamities-indicator`.

| Master brief sections | Checklist coverage |
| --- | --- |
| 1–3 and 32–34 | Workspace reconciliation, frontend foundation, phase order and versioned reporting. |
| 4–8 | Route alternatives, satellite imagery, disaster history, emergency resources and physical exposure. |
| 9–13 | Predictive research, trusted contacts, 3D Earth, cascading hazards and simulation. |
| 14–19 | Official warnings, reporting, watchlists, assistant, climate and infrastructure exposure. |
| 20–24 | Hindi localization, widgets, developer APIs, enterprise and mobile. |
| 25–31 | Engine architecture, scientific research, provider governance, security, scalability, deployment and testing. |

| Status | Meaning |
| --- | --- |
| Completed and verified | The named scope passed the applicable test or live check. |
| Partially implemented | A working slice exists. The listed acceptance work is still open. |
| Implemented but awaiting external configuration | Code and fixtures exist. Installation settings, access or source approval are needed. |
| Blocked | An identifiable external decision, access grant or resource is required. |
| Not implemented | The feature is outside the verified working scope. |

## Workspace and source control

- [x] Verify the repository identity. README, the application source, dependencies and previous reports identify Custerra. The GitHub repository is `Ap-95671/custerra`, with default branch `main` as returned by repository metadata.
- [x] Check local Git metadata and compare remote revisions. The workspace has no `.git` directory or gitfile. Read-only blob comparison from a separate temporary clone found 319 exact source matches on `v3/workspace-and-evidence`, compared with 276 on the November 19 refresh and 226 on `main`. The reason metadata is missing and the precise ancestor are unknown.
- [ ] Establish the exact ancestor before transferring reviewed changes to a Git branch with an auditable diff. Keep the supplied workspace and remote history intact.

## Phase 1 — Public safety

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| NWS regional and national warnings | Partially implemented | `IntelligenceFeed.java`, `OfficialWarningController.java`, `OfficialWarnings.tsx`. Packaged Maryland and Texas requests and national parsing passed. Browser cases check expiry and unavailable states. Cross-replica budgets and provider coverage monitoring remain open. |
| NDMA SACHET RSS/CAP and ETags | Implemented but awaiting external configuration | `SachetWarnings.java`, `ProviderHttp.java`, `SachetWarningsTests.java`. Published WMO index, CAP document and ETag verified. Enable `SACHET_REPUBLICATION_APPROVED` after NDMA approves accurate reproduction and any third-party rights. Inline CAP polygons match when present. External polygon URLs and geocodes lack verified semantics for spatial use. |
| IMD, CWC, INCOIS and additional authorities | Blocked | IMD publishes API reference and access registration. Identify an authorized account, rights and stable response. CWC published flood sources and INCOIS tsunami bulletins need documented machine-access and redistribution confirmation for independent adapters. NHC archive/advisory support is separate engineering work. Source notes in the continuation report. |
| NWS administrative zone matching | Implemented but awaiting external configuration | `NwsZoneIndex.java`, `scripts/prepare-nws-zones.py`. Published MDZ013 loaded in local packaged API. Inside/outside and typed reference behavior passed in fixture tests. Install a current zone export with `NWS_ZONE_BOUNDARIES_FILE`; geographic gaps outside validated input remain explicit. |
| Emergency countries, guidance, and low-bandwidth reference | Partially implemented | `/safety`, `emergency-reference.json`, offline reader. India, U.S., Australia, New Zealand, UK and EU are documented. Keep original authorities, explicit location consent and an offline rendering check. Extend verified country and language coverage. |
| Hospital, police, fire and shelter discovery | Partially implemented | `EmergencyFacilities.java`, `NearbyFacilities.tsx`. U.S. public directory locations and FEMA open-shelter listing with expiry. Check valid area, bounded results, user consent, provider failure, timestamps and empty availability. Source expansion beyond U.S. coverage remains. |
| Place alerts, quiet hours and notification policy | Partially implemented | `V16__*`, `SavedLocationService.java`, `NotificationDispatcher.java`, `docs/notifications.md`. Verify opted-in local time, branch-safe expiry and cancellation checks, scoped ownership, atomic dedup, critical-source override policy and native-device acknowledgement. Browser fixtures and synthetic gateway can validate up to provider acceptance. |
| Multi-hazard historical evidence | Partially implemented | `HistoricalEvidence.java`, `V17__historical_evidence_windows.sql`, `/history/events`. Verify source-specific date windows, UTC timing, map/list filters, records-only comparison, cache, snapshot bounds, and satellite deep links. Dedicated global ingest, complete geography and frequentist catalog beyond the existing USGS path remain. |
| Existing frontend, auth and notification foundation | Partially implemented | Preserve the existing app shell and navigation design. Verify accessible mobile and desktop layouts, signed-in separation and actual controls. Account lifecycle, geo privacy and authorization audits remain under Phase 5. |

## Phase 2 — Geospatial intelligence

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Satellite date comparison and provenance | Partially implemented | `/satellite`, NASA GIBS WMTS, OPERA Sentinel-derived browse layers, optical flood and cloud products. Verify exact day and delivered tile metadata, split, opacity, map keyboard interaction, changing bounds and unavailable imagery. Raw Sentinel scenes, per-acquisition quality, burned area, operational fire perimeters, Copernicus mapping and change algorithms remain. |
| Dynamic route alternatives, hazard exposure and journey reassessment | Partially implemented | `RoutePlanner.tsx`, `RoutePlanningService.java`, existing journeys and closures. Compare matched current official areas under identical source snapshots and expose scope. Existing route geometry, manual and scheduled journeys, and bounded Caltrans closures remain. Explicit alternative travel modes, broader closure feeds, flood and fire footprints, time windows and route exposure science remain. |
| Potential exposure and infrastructure inventory | Partially implemented | `FacilityExposureController.java` and `FacilityExposurePanel.tsx` count USGS hospital, fire/EMS and police points inside current NWS source polygons. Geometric fixtures cover holes and boundaries. Browser tests exercise provenance and JSON export. Population, buildings, schools, agriculture, road and railway datasets, raster aggregation and validated hazard footprints remain. |
| Cascading hazard graph | Partially implemented | `CascadeAnalysis.java` and `cascade-mechanisms.json` provide source-backed rules with timing and geometry gates. Confirm local evidence, causal uncertainty, and isolation from alerts using drought/rain, landslide, seismic, tsunami, fire and cyclone fixture groups. |
| 3D Earth and graceful fallback | Not implemented | Select a renderer and legitimate terrain/imagery quotas. Demonstrate globe, 2D fallback, layer and journey controls with measurable performance on constrained devices. |

## Phase 3 — Research and decision support

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Flood, landslide and wildfire predictive pipelines | Partially implemented | `ml-service`, `research`. Existing fire and debris-flow pipelines are research only. Real versioned acquisitions, watershed and terrain features, independent spatial/temporal validation, conventional baselines, calibration, uncertainty, artifact versions and private model serving remain. |
| Cyclone, seismic and multi-hazard models | Partially implemented | Current catalog, source observations and a cited secondary-hazard rule graph exist. NHC and other basin forecasts need valid tracks/cones and scientifically defensible exposure. Earthquake analysis stays retrospective, and city or global joint risk needs independent evidence. |
| Climate profiles | Partially implemented | `/insights/climate` and `ClimateProfileController.java` provide 1991–2020 ERA5 annual series, monthly normals and descriptive trends with missing-data checks. The packaged application verified 30 years and 12 normals from a live 0.25-degree cell. `CUSTERRA_CLIMATE_ARCHIVE_ENABLED` defaults to false. Licensed commercial archive access, representative geographic validation, trend uncertainty and independently validated seasonal hazard and scenario methods remain. |
| Hypothetical simulator | Not implemented | Require model terms, constraints, uncertainty, reproducible charts/export and a verified barrier between scenarios and operational notices. |
| Grounded Custerra Intelligence | Partially implemented | New browser-local assistant and structured evidence retrieval passed focused Chrome and unit tests. Cleared acceptance includes sources, exact timestamps, stale-source abstention, coverage and no external LLM requirement. Open-domain historical and cross-provider inference remain bounded by available data. |
| Research infrastructure and publications | Partially implemented | `research/model-card.md`, methodology, error analysis and scripts. Require independent field data, reproducible holdouts, likelihood or uncertainty diagnostics where appropriate, openly documented study protocol and peer review. |

## Phase 4 — Consumer, commercial and mobile

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Trusted contacts and family safety | Partially implemented | On-device check-in exists. Invitations, acceptance, revocable scoped journey and timed location sharing, strict authorization, retention, deletion and consent replay remain. |
| Community hazard observations | Not implemented | Need opted-in reporting, sensitive image processing, storage, moderation, verification, duplicate controls and an audit trail that keeps reports outside official warning systems. |
| English and Hindi internationalization | Not implemented | Introduce locale catalog, accessible UI fallback and a qualified protocol for translated safety content. Preserve original official language and review translations. |
| Public embed widgets | Partially implemented | `hazard-widget.html` exposes NWS warnings and USGS observations through public credentialless requests, with bounded data, attribution and HTTPS frame policy. Full maps, route/material widgets, region dashboards and hosted-scale controls remain. |
| Developer portal, integration and commercial | Partially implemented | Existing B2B API keys, scopes, quotas, OpenAPI and usage tooling in `DeveloperWorkspace.tsx` and backend B2B. Interactive same-origin explorer and Java/Python/JavaScript examples added. Signed webhooks, secure retries, sandbox, SDK packages, tenant roles, audit and billing preparation remain. |
| Enterprise dashboards | Not implemented | Enforce tenant ownership of assets, roles and scope before building export, travel portfolios, custom alert policies and reporting. |
| Mobile, PWA and offline | Partially implemented | Responsive PWA and explicit journey/emergency offline cache. Manifest, icons and offline shortcuts verified in Chrome. Native clients, credentials, signing, real-device testing, background consent and app distribution remain. |

## Phase 5 — Operations and final verification

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Production deployment and rollback | Implemented but awaiting external configuration | Fresh and upgraded V17 fixtures passed with a 50,000-row local migration rehearsal. Restore matched 23 table digests, and local combined-image recovery passed on ARM and x86-64. The emulated x86-64 run timed out at 0.15 CPU. Hosted tests still require a reviewed current image, a representative isolated dataset, measured lock duration and a compatible prior image. |
| Security, retention and privacy | Partially implemented | Existing strict HIGH/CRITICAL advisory gate passed locally for the four current images. The [incident runbook](deployment.md#incident-response) covers service, source, delivery and access failures. Account deletion, asset retention, named escalation owners and a hosted incident rehearsal remain. |
| Provider reliability and legal compliance | Partially implemented | Fixed provider routes, backoff, ETags and source provenance. Rights register, country coverage, source entitlements, replica cache and expiry monitoring remain. |
| Intelligence engine architecture | Partially implemented | Modular provider transport, Flyway storage, bounded JTS queries, provider health, queue and research runtime are exercised locally. A durable cross-provider ingestion and exposure architecture, a validated registry for research models and hosted recovery and capacity evidence remain. |
| Performance, PostGIS and scale | Partially implemented | PostGIS 3.7 used a GiST index over 100,000 synthetic points and returned the exact same 392 IDs as JTS from 441 candidates. The local query and in-process timings cover different work. Continue with JTS for current bounded paths. Benchmark realistic persisted inventories, rate/tenant policies and production scale on authorized infrastructure. |
| Regression, accessibility and delivery | Partially implemented | Local checks passed for 260 Java tests, 43 Vitest tests, 75 Chrome tests and the Python suites. Maven skipped eight opt-in live tests and Playwright skipped two opt-in live capture tests. Selected live provider paths were verified independently. Validate native delivery, hosted recovery and production observability separately. |
| Versioned implementation report | Completed and verified | Reports preserve the 25 November first cycle and record the [27 November continuation](custerra-expansion-continuation-2026-11-27.md) with results, paths, evidence and blockers. Mark external approval conditions explicitly. |
