# Custerra development checklist

Continuation started 25 November 2026 and resumed 27 November 2026. This ledger reconciles the original 34-section master brief, the continuation brief and the preceding implementation report. Status is per deliverable. A remaining item includes both an acceptance condition and an implementation or verification dependency. The worktree for this cycle is the source workspace at `/path/to/private-workspace`.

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
- [x] Reconcile accumulated source in a separate clone. Compared all advertised branch tips and the pre-screenshot V3 commit. Used `e87ff8c7038eeabfb829eb8f7875e39737edacdb` to retain the published screenshot changes from `main`. The accumulated source patch and local branch were reviewed and backed up.
- [ ] Establish the exact ancestor if an original checkout, Git reflog or export manifest becomes available. File overlap alone leaves the origin uncertain. Review the local branch before any remote integration.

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
| 3D Earth and graceful fallback | Partially implemented | Lazy MapLibre globe, source geometries, clustered observations, terrain, browse imagery, time selection, private saved routes and automatic fallback. See the third-cycle evidence below. Global coverage, raw imagery dates and device-scale performance remain open. |

## Phase 3 — Research and decision support

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Flood, landslide and wildfire predictive pipelines | Partially implemented | `ml-service`, `research`. Existing fire and debris-flow pipelines are research only. Real versioned acquisitions, watershed and terrain features, independent spatial/temporal validation, conventional baselines, calibration, uncertainty, artifact versions and private model serving remain. |
| Cyclone, seismic and multi-hazard models | Partially implemented | Current catalog, source observations and a cited secondary-hazard rule graph exist. NHC and other basin forecasts need valid tracks/cones and scientifically defensible exposure. Earthquake analysis stays retrospective, and city or global joint risk needs independent evidence. |
| Climate profiles | Partially implemented | `/insights/climate` and `ClimateProfileController.java` provide 1991–2020 ERA5 annual series, monthly normals and descriptive trends with missing-data checks. The packaged application verified 30 years and 12 normals from a live 0.25-degree cell. `CUSTERRA_CLIMATE_ARCHIVE_ENABLED` defaults to false. Licensed commercial archive access, representative geographic validation, trend uncertainty and independently validated seasonal hazard and scenario methods remain. |
| Hypothetical simulator | Partially implemented | Browser-only connected flood inundation, side-by-side settings, map and sensitivity, optional inventory overlap, reproducible download and local settings. Additional hazard models and independent validation remain open. |
| Grounded Custerra Intelligence | Partially implemented | New browser-local assistant and structured evidence retrieval passed focused Chrome and unit tests. Cleared acceptance includes sources, exact timestamps, stale-source abstention, coverage and no external LLM requirement. Open-domain historical and cross-provider inference remain bounded by available data. |
| Research infrastructure and publications | Partially implemented | `research/model-card.md`, methodology, error analysis and scripts. Require independent field data, reproducible holdouts, likelihood or uncertainty diagnostics where appropriate, openly documented study protocol and peer review. |

## Phase 4 — Consumer, commercial and mobile

| Requirement | Status | Files, acceptance and remaining work |
| --- | --- | --- |
| Trusted contacts and family safety | Partially implemented | Invitations, acceptance, revocable scoped journey and timed location sharing, retention, deletion and consent history passed local verification. Automatic and outbound deliveries remain. |
| Community hazard observations | Completed and verified | V19 and the community workspace cover submission, geolocation, editing, withdrawal, attachments, authorization, duplicate flags, abuse, moderation and a privacy-preserving verified view. Production moderator staffing and wider data retention acceptance remain deployment work. |
| English and Hindi internationalization | Partially implemented | Browser-persistent language and catalog fallback. Navigation, auth, settings and selected dashboard, watchlist, journey, notification, emergency and developer controls are translated. Official source wording is preserved. Full catalog and professional safety-language review remain. |
| Public embed widgets | Partially implemented | `hazard-widget.html` exposes NWS warnings and USGS observations through public credentialless requests, with bounded data, attribution and HTTPS frame policy. Full maps, route/material widgets, region dashboards and hosted-scale controls remain. |
| Developer portal, integration and commercial | Partially implemented | Existing B2B API keys, scopes, quotas, OpenAPI and usage tooling in `DeveloperWorkspace.tsx` and backend B2B. Interactive same-origin explorer and Java/Python/JavaScript examples added. Signed webhooks, secure retries, sandbox, SDK packages, tenant roles, audit and billing preparation remain. |
| Enterprise dashboards | Partially implemented | V20 and the organization workspace provide tenant-isolated inventory, permissions and asset evidence, audit and export. Travel portfolio, scheduled reports, custom alerts and organization-level B2B usage remain. |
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


## Third-cycle deliverable evidence

| Deliverable | Status | Source and acceptance |
| --- | --- | --- |
| Account export and deletion | Completed and verified | `AccountPrivacy.java`, `PrivacyControls.tsx`, and `PrivateWorkspacesHttpTests.java` check owner-consistent export, absence of credential fields, reauthentication, cleanup, and stale multi-session rejection even after username reuse. Physical backup retention and broader preferences need deployment configuration. |
| Clear retained location history | Completed and verified | Clears owned journey progress, place checks and outgoing family locations. Revoked coordinates cannot be retrieved. Incoming records and saved route definitions have their own lifecycle. |
| Family contact and consent | Completed and verified | V18, `FamilyService.java`, `FamilyWorkspace.tsx`. Invalid invite acceptance, expiry, cross-account access, acknowledgements, explicit open, history, replacement and revocation are exercised. Team or production notification delivery is separate. |
| Family automatic hazard delivery | Not implemented | Source-alert sharing uses an explicit owned inbox selection. An automated journey notification must have separate opt-in, minimal previews, recipient consent, and a revocation-aware queue. |
| Moderator review and private attachments | Completed and verified | Author and moderator HTTP workflows, stale revisions, hidden pending reports, reduced public geometry, private re-encoded PNG, metadata removal, idempotent abuse flags and review history. Staff moderation and data retention rehearsal remain production requirements. |
| Tenant identity, asset controls and audit | Completed and verified | V20 and `OrganizationService.java` enforce tenant access and application roles. Cross-tenant known IDs, outsider invitation, viewer writes and exports, member removal, and own-tenant export are tested. Hosted role review and team governance remain. |
| Installed NOAA zone snapshot | Completed and verified | Current 16 April 2026 forecast, county and fire archives passed checksums. The local app loaded 10,894 zones with 58 unsupported, and Maryland returned zone matches. Install the audited catalog with `NWS_ZONE_BOUNDARIES_FILE` in any authorized deployment. |
| Shared NWS and EONET refresh | Implemented but awaiting external configuration | V21, `ProviderSnapshotStore.java`, and concurrent lease test cover budget, cache, ETags and expired lease fencing. Set `CUSTERRA_SHARED_SOURCE_CACHE=true` after representative fleet testing. Other providers and distributed perimeter throttling remain open. |
| Regional population raster and report | Completed and verified | WorldPop Nepal and `PopulationExposure.java` use WGS84 polygon center inclusion, no-data handling and versioned source metadata. The Kathmandu fixture matched the independent raw Rasterio calculation. GHSL, roads, buildings, agriculture and broader geography remain engineering work. |
| Official warning time comparison | Completed and verified | `RouteTimingPanel.tsx` compares a provider trip-duration window against source-validity times for intersecting official polygons. Boundary and expired cases have tests. Segment travel times, additional modes and predictive updates remain. |
| Published WFIGS wildfire perimeters | Completed and verified | `WildfirePerimeters.java` validates and caches the public NIFC polygons. Chrome covers route intersection and the satellite reference layer. Maps show the publisher’s coverage and mapping dates. Finer or archived perimeters and wildfire-based road closure or evacuation data remain distinct provider work. |
| Historical climate variability and fitted intervals | Implemented but awaiting external configuration | Monthly precipitation variability and annual three-lag fit intervals build on existing ERA5 fixtures. Licensed archive access and independent geographic evaluation remain required. |
| Flood high-flow research baseline | Completed and verified | `streamflow_benchmark.py` acquired six real gauge series, selected two ML families, calibrated probabilities and measured time and site holdouts. JSON artifacts and inference are versioned. Verified flood labels, basin predictors and prospective validation remain. |
| Regional public widget and embed builder | Completed and verified | Select areas, nearby seismic coordinates, themes, dimensions, source filters and a bounded interactive point map. Chrome verifies credentialless public reads and attribution. Travel widgets and broader live layers remain. |
| New feature verification and release | Partially implemented | See the [third-cycle report](custerra-cycle-3-2026-11-27.md) for actual build, migration, browser and resource measurements. Deployment, source entitlements, physical device testing and strict hosted acceptance remain open. |

## Fourth-cycle deliverable evidence

| Deliverable | Status | Acceptance and boundaries |
| --- | --- | --- |
| Reconciliation and private recovery | Completed and verified | Prior bundle and patch SHA-256 checks passed. Prior source and evidence were copied into a mode-0700 local directory. Remote `main` and V3 tips were unchanged. The fourth-cycle bundle is independently importable. |
| NOAA catalog memory | Completed and verified | `NwsZoneIndex.java` indexes validated disk rows and checks row integrity on access. The controlled catalog retains 10,894 accepted zones. The same catalog caused a Java heap failure in the previous image. |
| Combined runtime tuning | Completed and verified locally | `scripts/benchmark-demo-memory.py` records separate process RSS, cgroup totals, sustained and burst latency, and database recovery. The 512 and 768 MiB profiles hit their limits. The 1 GiB workload is recorded in the fourth-cycle report. Hosted acceptance remains open. |
| Wildfire geometry diagnosis and recovery | Completed and verified | Fixed CRS and complexity bounds, exact zero-area repair fixtures, published-revision matching and finer source requery. The same NIFC sample retained 31 of 42 rows. Unresolved source errors remain visible on map and route views. |
| Organization-owned API access | Completed and verified | V22 adds tenant-owned key plans, scopes and usage. HTTP and Chrome checks cover delegated creation, audit, separate quotas, role downgrade and denial. Signed webhook delivery and organization billing remain open. |
| Multi-region exposure | Completed for the two registered grids | The dataset catalogue serves Nepal and Bhutan. Five raw Rasterio mask and sum comparisons matched live API results. Larger inventories and sub-cell population modeling remain. |
| Frozen-model 2025 evaluation | Completed and verified | The registry checks the model, training archive and evaluation digests. Six USGS gauges supplied an out-of-time 2025 sample. The 2,113 scored days and 77 omitted days are documented. Verified flood labels and prospective validation remain research work. |
| V22 encrypted recovery drill | Completed and verified locally | Ciphertext was authenticated and restored to an empty disposable database. 50,000 rows matched their source digest. V22 readiness, live tenant-key checks and V21 application rollback readiness passed. Independently stored backups and hosted recovery remain open. |
| Controlled staging acceptance | Pending authorization and hosted verification | The [fourth-cycle report](custerra-cycle-4-2026-11-27.md) records tested image identities, scope, capacity and prerequisites. |

# Fifth development cycle

The individual gates and evidence are in the [Cycle 5 acceptance checklist](cycle-5-acceptance.md). The preserved earlier sections describe the prior cycle state.

# Sixth development cycle

| Requirement | Local evidence | Pending acceptance |
| --- | --- | --- |
| Source workflow | Clean Cycle 5 ancestry, all five reports preserved, logical Cycle 6 commits, local review branch and recoverable bundle outside `tmp`. | Owner-approved independent encrypted storage and GitHub integration. |
| India population | India R2025A alpha, multi-region API and map, fractional coverage and export. Java verifies Delhi and border references. Nepal and Bhutan legacy results are preserved. | Independent scientific assessment of the underlying models and borders. |
| Flood intelligence | CEMS EMSR855 vectors, acquisition and processing metadata, historical map and timed route/waypoint checks. | Raw-acquisition comparison, quality masks, additional observed events and separately authorized live data. |
| Cyclone intelligence | NHC current catalogue, bounded KMZ parser and two archived Beryl revisions. Separate NOAA cumulative wind-swath study with confirmed airport and transect overlap. | Active storms under hosted conditions, operational impact products and broader durable replay. |
| Travel and entitlements | V27 consent, aggregate reports and leases. V28 plan rules, independent environments, accounting and draft invoices. V29 optional live route-area reassessment and history. V32 records actual scheduled travel-worker execution. | Expanded closures and modalities, hosted workers, delivery, regional workflows and organizational watchlists. |
| Native and localization | V30 hashed sessions, foreground workflows, read/write account watchlists, original official bulletin details and application-owned Hindi controls. Expo bundles, same-origin native HTTP smoke and measured browser audit. | Signed device builds, physical delivery, remaining untranslated web copy and expert bilingual review. |
| Infrastructure, community and climate | Versioned airport catalogue and separate PostGIS match. Offline GHSL builds on the two flood footprints and agrees with rasterization within 0.22%. V31 moderator operations and workload, optional historical climate indices and grounded archive retrieval. | Remaining operational inventories, duplicate and abuse management, authorized climate inputs, independent labels/science and globe/widget work. |
| Release | V32 tested split images and rollback package. All 15,360 responses succeeded, memory headroom exceeded 54%, and all nine scheduled travel fixtures completed. Measured cold NWS, controlled timeout correlation and encrypted recovery passed. | Hosted acceptance, independent security review and representative concurrent external delivery and device verification. |

See the [Cycle 6 report](custerra-cycle-6-2026-11-28.md), [staging procedure](release-acceptance/cycle-6-staging.md) and [owner actions](release-acceptance/cycle-6-provider-actions.md).
