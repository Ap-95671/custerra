# Custerra platform expansion implementation report

25 November 2026 · Local verification

The expansion advances Phase 1 with a public emergency workspace, a California official-alert bulletin, authenticated earthquake history replay, and private saved-place inbox alerts. The product remains a local release candidate. Phases 2–5 and the remaining Phase 1 coverage are tracked in the feature matrix.

## 1. Initial repository condition

The workspace had Next.js and Leaflet, a Spring Boot API, PostgreSQL with Flyway V1–V13, a separate Python research service, Render and Docker configurations, and browser and service tests. The directory had no Git metadata. The review used the source tree, the prior local backend source copy, infrastructure and CI configuration, the V3 completion audit, the research model card, and technical acceptance evidence. The existing app used session authentication with Spring CSRF, owner predicates on private resources, and a separate stateless B2B security chain. [Architecture](architecture.md) · [V3 audit](custerra-v3-completion-audit.md) · [Release acceptance](release-acceptance/final-report.md) · [Research model card](../research/model-card.md)

The main gaps addressed were the retired emergency route, missing catalog replay and discoverability for saved snapshots, a saved-place settings path that stopped at monitoring opt-in, and a mismatch between the offline asset cache version and its repair path. NWS revisions were linked for inspection but earlier messages could remain active after an explicit reference. Source recovery used a fixed retry delay.

## 2. Existing features identified

- Live map with source coverage, NWS/USGS/GDACS/EONET and configured FIRMS evidence, and independent weather and experimental activity panels.
- Driving routes and alternatives, source-area intersection, saved journey lifecycle, periodic rescoring of retrieved evidence, notices, limited Caltrans closures, and expiring offline journey copies.
- Signed-in USGS catalog queries and frequency summaries, saved places, bounded captured evidence, and same-window earthquake comparison.
- Private account/session flows, user notification preferences, a Web Push queue, versioned B2B endpoints, scoped revocable API keys, and quota and usage records.
- Research-only wildfire calibration and error analysis, debris-flow preprocessing and evaluation, deterministic geography helpers, and experimental model serving.

## 3. Newly implemented features

- Emergency hub with India 112 and United States 911 call controls, official directory links, basic flood and earthquake guidance, explicit device-location display, on-device check-in sharing, and a text-only downloadable reference.
- Dedicated California bulletin for active NWS notices and original source instructions. The browser removes expired notices and hides snapshots more than two minutes old.
- Account-owned paginated historical summaries and replay with speed, pause, resume, seeking, sequential steps, and synchronized map markers. The chart still summarizes the entire retrieved snapshot.
- Per-place name, radius, lookback, hazard and severity preferences. A separate opt-in produces owned inbox notices for fresh, current NWS changes after baseline establishment.

## 4. Improved existing features

The offline asset repair path now targets the service worker's active shell version. Source caching retains a 60-second successful snapshot and uses exponential retries after failures. The application records NWS and EONET health with the existing telemetry. The saved-place scheduler uses its configured interval in API status and due calculations. It rechecks monitoring opt-in under the write lock to avoid applying a scheduled result after a stop. Baselines and new inbox records commit together, and official severity remains visible alongside the normalized value used for filtering.

## 5. Architecture changes

The existing modular monolith remains the operational API. Emergency reuses the regional warning adapter. History reuses the immutable catalog reader and adds a paginated metadata projection. Saved places reuse the inbox, account-level eligibility, observation matching, and transactional baseline. The service worker caches an explicit same-origin list of public assets. The Python research service retains its independent deployment and experimental scope. This pass used existing JTS geometry in application code. The checked-in PostGIS initializer remains optional infrastructure and the new migrations run against PostgreSQL without PostGIS.

## 6. Frontend improvements

Emergency is a direct header action on the operational desktop and mobile app. The safety surface adds large call buttons, on-demand network reads for alerts, and a text-only reference. The reference contains public contacts and guidance from the same data file as the app. The location and check-in controls hold coordinates in page state and only include them in a check-in when selected. The location section clears displayed coordinates on request. The workspace footer uses a semantic landmark and the light-theme call buttons use higher-contrast colours.

- [Emergency page](../frontend/src/app/safety/page.tsx), [public reference](../frontend/public/emergency-reference.json) and [offline worker](../frontend/public/journey-sw.js).
- [History replay](../frontend/src/components/history/HistoricalResult.tsx), [place settings](../frontend/src/components/intelligence/PlaceSettings.tsx) and [inbox](../frontend/src/components/notifications/NotificationCenter.tsx).

## 7. Backend improvements

| Product path | API and behavior |
| --- | --- |
| Emergency bulletin | `GET /api/v1/intelligence/warnings/california` projects up to 30 current, timed California notices. Original instructions, issuer, area, issue and expiration times remain attached. Expired, cancelled, superseded and future records are excluded. |
| Historical snapshots | `GET /api/v1/history/earthquakes?page=0` returns up to 20 summaries per owned page. Existing create and retrieval-by-ID endpoints remain available. |
| Saved-place settings | `PATCH /api/v1/locations/{id}` uses session ownership and CSRF. `GET /api/v1/locations/configuration` returns the actual configured cadence. |
| Inbox | `GET /api/v1/notifications?includePlaces=true` requests place and journey records. The default journey-only list remains usable by earlier clients. Place notices use the same read-state endpoints and stay in the in-app inbox. |
| Provider feedback | NWS and EONET appear in the existing restricted provider telemetry. Upstream parse and transport failures remain explicit and upstream error bodies stay out of user responses. |

[API contracts](api-design.md) · [Official alerts controller](../backend/src/main/java/com/nci/backend/intelligence/OfficialWarningController.java) · [Saved-place service](../backend/src/main/java/com/nci/backend/intelligence/SavedLocationService.java)

## 8. Database changes

- [V14](../backend/src/main/resources/db/migration/V14__history_snapshot_listing.sql) adds the owner and retrieval order index for historical browsing.
- [V15](../backend/src/main/resources/db/migration/V15__saved_place_notifications.sql) adds opt-in place filters and a saved-place notification target. The migration preserves existing IDs and journey-notice cascade relationships. Existing places default to inbox alerts off.
- Tests exercised fresh PostgreSQL 17.10 creation, V4 legacy records, V13 journey inbox rows, upgrades to V15, rollback of a deliberate malformed migration, and repeated validation. Deleting a saved place cascades to its check history and private place inbox notices. Production migration lock duration and production rollback with place notifications require a staging rehearsal.

## 9. External data integrations

| Provider | Result of this pass |
| --- | --- |
| NWS/NOAA | The current public JSON feed is CAP-derived. The NWS documentation permits third-party alert redistribution and recommends polling at most once per 30 seconds. Custerra requests a fixed California feed, caches for 60 seconds per process, and retains original instructions. One live upstream sample returned 35 records, 32 without geometry. The packaged application returned 30 current notices with instructions and marked the result capped at 15:35 IST on 25 November. [NWS alert API](https://www.weather.gov/documentation/services-web-alerts) |
| India MHA, NDMA and U.S. agencies | The public app links MHA and the National 911 Program for phone numbers, NDMA for alert and preparedness information, FEMA for its shelter lookup instructions, CMS for its hospital directory, and Caltrans QuickMap for closures. These are links or sourced guidance summaries. [MHA](https://www.mha.gov.in/emergency-response-support-system-erss) · [National 911 Program](https://www.911.gov/calling-911/) · [NDMA](https://sachet.ndma.gov.in/) · [FEMA](https://www.fema.gov/print/pdf/node/333234) · [CMS](https://www.cms.gov/medicare/quality/initiatives/hospital-quality-initiative/hospital-compare) · [Caltrans](https://quickmap.dot.ca.gov/) |
| NDMA SACHET ingestion | Public RSS subscriptions and agency redistribution are described by NDMA. CAP document consumers must cache XML and send the previous ETag. This pass did not verify a stable machine-readable subscription response or a nonempty CAP document through that published workflow. [Subscriptions](https://sachet.ndma.gov.in/CapFeed) · [CAP consumer guide](https://sachet.ndma.gov.in/docs/Integration_Guide_For_Agencies.pdf) |
| IMD, CWC and INCOIS | IMD directs interested organizations to its API references and terms. CWC and INCOIS publish advisories and bulletins. Programmatic access, version stability, redistribution policy and coverage for independent adapters remain open. [IMD API notice](https://mausam.imd.gov.in/Forecast/marquee_data/API_doc.pdf) · [CWC procedure](https://cwc.gov.in/sites/default/files/sopapril2025.pdf) · [INCOIS](https://incois.gov.in/) |
| NHC, Copernicus and NASA | NHC publishes forecast tracks, cones and advisories for specific basins. GloFAS describes registered access and separate modeled river forecasts and Sentinel-1 flood monitoring. Copernicus Sentinel data have a specific legal notice and service quotas. NASA provides GIBS imagery and LHASA model products. These were reviewed as candidates for later integration. [NHC GIS](https://www.nhc.noaa.gov/gis/) · [GloFAS](https://global-flood.emergency.copernicus.eu/general-information/about-glofas/) · [Copernicus terms](https://dataspace.copernicus.eu/terms-and-conditions) · [NASA GIBS](https://www.earthdata.nasa.gov/data/tools/gibs) · [NASA LHASA](https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/LHASA_Exposure/MapServer) |

USGS, FIRMS, GDACS, EONET, Open-Meteo, public OSRM and OpenStreetMap retain their prior coverage and licence constraints. The live NWS sample measures one regional response. The place-watch feature needs source geometry for a radius match. Text-only NWS records remain available in the regional bulletin. [Provider acceptance review](release-acceptance/provider-licensing.md) · [Data sources](data-sources.md)

## 10. Machine learning implementations

No operational model was introduced in this phase. The existing historical fire-label model, blocked validation experiment and debris-flow workflow remain research outputs. The existing hazard indicators and route evidence assessment retain their experimental or descriptive interpretations. Global independent model validation, monitored drift, operational calibration and promotion gates remain open.

## 11. Research capabilities

The baseline code, published results, model card, methodology and error analysis were inspected. The ten Python research/service tests passed on their pinned dependencies. The tests exercise reproducibility and failure behavior. Independent prospective datasets, flood-model benchmarking, global landslide and wildfire prediction, and published calibration studies remain open. [Methodology](../research/methodology.md) · [Error analysis](../research/error-analysis.md) · [ML service](ml.md)

## 12. Security improvements

The place settings and history list enforce owner predicates. Location notices are written only for a row matching both the target and the owner. The per-place opt-in, source-time checks, provider threshold and user preference apply before an inbox write. Scheduled monitoring checks ownership and opt-in at the write. Historical and location subresources now share bounded peer throttling. Public emergencies use fixed source URLs, no-store alert retrieval and offline assets with no user payload. Browser check-ins leave recipient selection to the device and omit coordinates unless selected.

The dependency check reported zero npm advisories and zero OSV matches across 174 Maven and pinned Python coordinates. Independent privacy and source review, hosted perimeter rates, account data deletion, production backup/restore and container advisory disposition are separate release work. [Existing security review](release-acceptance/security-remediation.md) · [Privacy review](release-acceptance/privacy-review.md)

## 13. Performance measurements

The indexed history query was measured on a temporary PostgreSQL table with 100,000 synthetic snapshots, 10,000 per owner, an offset of 1,000 and a look-ahead limit of 21. Two executions with the prior owner index took 10.372 and 10.265 ms. With the owner/time index they took 0.847 and 0.723 ms. The plan changed from a bitmap read of 10,000 matching rows and a sort to an ordered index scan of 1,021 rows. These are local execution times for the SQL projection.

The repository's local HTTP/filter/load fixture ran eight concurrent requests per operation, with zero failures across seven operations. Measured p95 ranged from 3.42 ms for notifications to 592.21 ms for authentication. The existing fake-gateway load test processed 20 deliveries in 46.73 ms with four workers, zero failures and zero duplicates. These measurements cover local fixtures and do not establish a hosted service objective.

## 14. Test results

| Scope | Result |
| --- | --- |
| Java build, PostgreSQL integration, API and regression | Maven verify passed with 236 passing tests and eight opt-in skips. Includes ownership, CSRF, fresh and upgraded database, concurrency, notification delivery, geospatial and provider failure tests. |
| Frontend unit and build | ESLint, TypeScript and the production Webpack build passed. Vitest passed 34 tests. |
| Chrome | 56 passed and two opt-in live tests skipped. Covers responsive layouts, private routes, alert expiry, check-in consent, offline reload, history replay and mixed inbox rendering. |
| Accessibility | Axe-core reported zero violations in five focused views. The emergency workspace passed at 320 and 1,440 px in both themes, and the text-only reference passed at 320 px. |
| Research and scripts | 10 Python research/service tests, 12 utility tests and nine subtests passed. The Starlette test-client deprecation warning remains. |
| Live source | Packaged app returned a valid California bulletin as described above. Other live providers and native push were excluded from the default runs. |

Primary regression files are [browser emergency](../frontend/e2e/emergency.spec.ts), [browser history](../frontend/e2e/v3.spec.ts), [browser inbox](../frontend/e2e/notifications.spec.ts), [place persistence and authorization](../backend/src/test/java/com/nci/backend/intelligence/SavedLocationTests.java), [warning parser](../backend/src/test/java/com/nci/backend/intelligence/IntelligenceTests.java), and [database upgrade](../backend/src/test/java/com/nci/backend/operations/MigrationUpgradeTests.java).

## 15. Deployment readiness

Local builds and synthetic PostgreSQL tests passed. Render, container and CI deployment configuration were reviewed and retained. V15 adds a stored generated column on the notifications table. Stage the migration against representative data and measure its lock before any production rollout. Review rollback with the new place records, HTTPS, allowed origins, shared proxy throttling, provider budgets, backup recovery, warning freshness and device delivery. The earlier container advisory gate and external acceptance requirements remain applicable. [Deployment](deployment.md) · [Operations acceptance](release-acceptance/staging-and-operations.md)

## 16. Required environment variables

No new required secrets or environment variables were introduced. Local PostgreSQL still uses `DB_URL`, `DB_USERNAME` and `DB_PASSWORD`. Same-origin frontend deployment uses the existing `NEXT_PUBLIC_API_BASE_URL` and `BACKEND_INTERNAL_URL` configuration as documented. `NWS_ENABLED` and `EONET_ENABLED` default to true. `SAVED_LOCATION_MONITORING_ENABLED` defaults to false. `SAVED_LOCATION_INTERVAL_MS` defaults to 600000 and accepts 60000–86400000. `PUBLIC_REQUESTS_PER_MINUTE` retains its existing default. Browser push and FIRMS retain their existing VAPID and authorized `FIRMS_MAP_KEY` setup. [Example environment](../.env.example) · [Getting started](getting-started.md)

## 17. External credentials and approvals still required

Hosted migration and deployment, independent review of geographically scoped sources, provider access and redistribution, commercial hosting for restricted providers, native push device acceptance, and production backup/restore all require separate operational validation. Earth observation APIs may require appropriate service registration and quota review. Commercial weather and route service arrangements and any live payment processing require explicit authorization. Native delivery also requires the eventual signing and distribution accounts.

## 18. Known limitations

- The official bulletin is bounded to active California NWS products and 30 displayed notices. It uses the user's device clock for expiry display. Omitted or unavailable records leave coverage uncertain.
- The emergency reference covers two country phone numbers and two local guidance summaries. Nearby hospital, police, fire and shelter discovery requires provider datasets. Current U.S. directories and shelter lookup are reached through the responsible agency. Check-ins use user-directed device sharing and have no delivery receipt.
- Saved places use a coordinate and radius, bounded NWS and EONET evidence, and up to 30 recent checks. Inbox alerts only come from current NWS records with source geometry and start after a baseline. Per-place push and quiet hours remain open.
- Earthquake history is the account's retrieved USGS catalog. Truncated records withhold observed frequency. Replay uses the actual event sequence and has no global disaster archive, historical satellite layers or physical evolution model.
- Public provider health is installation-local and based on current fetches. Provider snapshot cadences and cache limits apply per process. Durable all-provider health, background archival, authenticated licensed tile infrastructure and distributed rate limits remain open.

## 19. Remaining development tasks and feature status

| Brief | Requested feature | Status | Delivered scope or open dependency |
| --- | --- | --- | --- |
| 2 | Initial repository audit and implementation checklist | Completed and verified | Checked source, CI, infrastructure, previous implementation reports, research, dependencies and existing security boundaries. |
| 3 | Public and operational UX | Partially implemented | Existing design retained. Emergency, history and places fit the workspace. Full expansion and visual review of future surfaces remain. |
| 4 | Dynamic hazard-aware navigation | Partially implemented | Existing monitored driving journeys, alternatives, notices, geometry, bounded closures and offline snapshots. Additional travel modes, ranked alternative exposure, comprehensive timelines and closure coverage remain. |
| 5 | Satellite intelligence | Partially implemented | Existing FIRMS thermal observations. GIBS/Sentinel imagery, compare control, verified perimeters, flood and burned-area layers, quality metadata and change processing remain. |
| 6 | Disaster Time Machine | Partially implemented | Account-owned USGS history, frequency and chronological replay verified. Multi-hazard archive, regional disaster summaries, severity filters outside the earthquake catalog, and imagery remain. |
| 7 | Emergency mode | Partially implemented | Public help, India and U.S. calling, local coordinates, device sharing, offline guidance, bulletin and agency directories verified. Nearby service datasets, more countries and verified live facility availability remain. |
| 8 | Disaster impact estimation | Not implemented | Requires authoritative footprints, licensed population and asset data, and validated raster and spatial aggregation. |
| 9 | Predictive hazard intelligence | Partially implemented | Existing isolated fire and debris-flow experiments, earthquake observation and historical context. Operational flood, wildfire and landslide models, cyclone tracks, aftershock-specific analysis, registry, monitoring and calibration gates remain. |
| 10 | Family safety network | Partially implemented | Device check-in sharing is available. Invitations, consent, authorized shared journeys and time-limited revocable tracking are open. |
| 11 | Interactive 3D Earth | Not implemented | Existing 2D maps remain the operational view. |
| 12 | Cascading hazard analysis | Not implemented | Existing revision grouping describes same-source updates. A causal relationship graph and verification are open. |
| 13 | Disaster simulation laboratory | Not implemented | Requires validated scenario inputs, models, uncertainty and isolated export workflows. |
| 14 | Official warning aggregation | Partially implemented | California NWS with original text, explicit revisions and availability. SACHET, IMD, CWC, INCOIS, NHC, Copernicus, GloFAS and LHASA require provider-specific adapters and acceptance. Existing USGS and GDACS records retain their observation and advisory classes. |
| 15 | Community reporting | Not implemented | Report creation, media processing, abuse protection, review and verification remain. |
| 16 | Smart location watchlists | Partially implemented | Multiple places, radius, per-place settings and filtered, deduplicated inbox alerts verified. Quiet hours, more sources and push remain. |
| 17 | Custerra Intelligence | Partially implemented | Existing deterministic source explanations. Cross-domain retrieval, validated research and preparedness answer coverage remain. |
| 18 | Climate risk profiles | Partially implemented | Existing bounded historical rainfall and modeled terrain context. Climate trend, hazard seasonality and scenario products remain. |
| 19 | Infrastructure vulnerability intelligence | Not implemented | Verified asset inventory, intersection, exposure reporting and partner governance remain. |
| 20 | Multilingual platform and alerts | Not implemented | Original warning language is preserved. English/Hindi UI, verified translations and fallback workflow remain. |
| 21 | Embeddable widgets | Not implemented | Public embed contracts, regional controls and widget-specific limits remain. |
| 22 | Developer portal and B2B | Partially implemented | Existing developer account flows, scoped key controls, quota and usage logs and OpenAPI. Explorer, webhooks, sandbox, SDKs and billing integration remain. |
| 23 | Enterprise dashboards | Not implemented | Existing API key organizations provide a foundation. Team permissions, asset portfolios, schedules, analytics and tenancy validation remain. |
| 24 | Mobile and offline | Partially implemented | Responsive web app, browser service worker, journey copies, text-only emergency reader and Web Push infrastructure. Native apps, background location consent and device delivery remain. |
| 25 | Intelligence engine architecture | Partially implemented | Modular provider adapters, storage, JTS queries, monitoring, notifications, and private Python service. Global ingestion, prediction and exposure decision-support are open. |
| 26 | Scientific research | Partially implemented | Existing methodology and benchmark scripts tested. Broader data acquisition, study baselines, ablation and external evaluation remain. |
| 27 | Data reliability and governance | Partially implemented | Fixed endpoints, timing, cache, backoff, source labels and health. Durable governance, disaster archive, provider configuration and rights registry remain. |
| 28 | Security and privacy | Partially implemented | Existing auth, owner checks, CSRF, bounded requests and scans verified locally. Comprehensive independent, policy, retention and hosted security validation remain. |
| 29 | Performance and scalability | Partially implemented | Benchmarked history index, bounded result lists and replay rendering. Spatial storage, tiling, distributed cache and production load work remain. |
| 30 | Deployment readiness | Implemented but awaiting external configuration | Local build and synthetic migration readiness verified. Hosted rollout, device, recovery and acceptance gates are open, with full platform readiness still partial. |
| 31 | Automated testing | Partially implemented | Current Java, Python, browser, privacy and load paths exercised. Production-scale, native, full provider and future module coverage remain. |
| 32–34 | Controlled phases and final audit | Partially implemented | This report records the delivered Phase 1 work and remaining phases. Later phase gates remain open. |

## 20. Recommended next steps

1. Finish the public-safety release by validating SACHET CAP access, adding reliable geographical matching for zone-only warnings, and selecting verified local source directories and additional emergency-number jurisdictions.
2. Rehearse the V15 migration and rollback on a representative staging database, validate scheduled-place and native notifications, and close independent incident response and privacy requirements.
3. Extend the existing route and JTS interfaces with source-published flood and wildfire footprints before estimating exposure. Establish dataset licensing, uncertainty, quality metadata and independent spatial validation.
4. Extend the existing research pipelines with versioned real observations and independent blocked validation. Advance consumer and commercial features only after their data and authorization prerequisites pass.
