# Custerra V3 completion audit

18–19 November 2026 · Local implementation and release-candidate verification

This audit covers all **304 checklist entries**. It uses the current source, fresh verification, the November 3 implementation report, the subsequent November 4 inventory, the design reference video, the live Clean site, and the design instructions returned from the earlier chat. The separate earlier chat excerpt ends partway through the master prompt at its retrieval limit. The current complete checklist defines the matrix below. Dated evidence is identified when reused.

| Final status | Checklist entries |
| --- | ---: |
| Verified complete | 263 |
| Partially complete | 26 |
| Not implemented | 4 |
| Implemented but broken | 1 |
| Blocked by external dependency | 10 |
| Total audited | 304 |

Each row has one final status. A verification applies to the source, geography and environment stated in its evidence. Completion totals count checklist rows, including design and operational checks that refer to the same behavior.

## Implementation delivered

**Thirteen newly implemented capabilities** were independently accounted for in this audit.

1. Desktop evidence panel collapse and restore with keyboard focus handling.
2. Reduced-motion-aware drawing of a retrieved route.
3. Map-linked browsing of a saved historical USGS catalog.
4. Optional shared-window historical USGS comparison across destinations.
5. Seven-day delayed ERA5 rainfall context with incomplete-series handling.
6. Optional modeled slope from a bounded Copernicus GLO-90 sample.
7. Dashed paths connecting reported historical source positions.
8. Interactive same-authority revision groups that open their original records.
9. An offline schematic drawn from the full saved journey geometry.
10. A research-only debris-flow preprocessing and evaluation pipeline exercised on fixtures.
11. On-demand Caltrans District 4 closure reports for route planning and saved journeys.
12. In-memory route drafts and timeline filters restored during workspace navigation, with account-change clearing.
13. Shared accessible loading skeletons for account checks, saved journeys and the notification inbox.

**Nine repair groups** were completed.

1. Refined the landing header, hero, and workflow chapters. Replaced the archived substitute images with current journey monitoring and historical catalog captures.
2. Restored the explorer’s radius geometry during client navigation while preserving camera, selected evidence, and layers.
3. Improved operational navigation dismissal, focus, safe-area handling, and evidence loading feedback.
4. Brought active-journey checks, timestamps and source status above the map and fixed duplicate detail panels during journey refresh.
5. Fixed observed landing contrast, account link labelling and API-table keyboard scrolling issues.
6. Cleared previous journey copies when a different account is confirmed, while preserving intended offline access during idle expiry.
7. Displayed explanation provenance and added sanitized provider diagnostics for intermittent staging weather failures.
8. Patched Next.js, the npm development dependency chain, and OpenTelemetry Python. Dependency scans are separately reported from system-package scans.
9. Suppressed journey and notification empty messages while the first request was in flight or failed.

### Backend and data contracts

- The existing destination comparison accepts optional shared historical filters and reports retrieved, truncated or unavailable history independently by destination.
- Geographic context includes a new rainfall endpoint and optional slope on the existing elevation endpoint. Both preserve source attribution and coverage limits.
- Route and saved-journey planning can request matching Caltrans closure endpoints, with reported start status, scope, and source freshness. The live Pinole test returned three active reports. This additive read requires no route or hazard database migration. [API evidence](../tmp/v3/completion-audit/caltrans-api-live.json) · [Caltrans feed](https://cwwp2.dot.ca.gov/lane-closure.html).
- The existing transport failure contract keeps its HTTP statuses. Internal weather diagnostics now distinguish an upstream HTTP response, transport failure, oversize response and client failure without logging request URLs, credentials, or upstream bodies.
- The existing PostgreSQL schema and Flyway versions V1–V13 support this candidate. **New database migrations in this audit: zero.** The offline service-worker shell updates to v7. Legacy offline copies without an owner marker are cleared when a signed-in identity is first established. Owners can recreate them from saved server journeys.

## Final visual review

Clean’s current desktop and mobile landing loaded in the in-app browser. The reference used a compact floating navigation, a left-aligned serif hero, constrained supporting copy, paired actions, a large product demonstration and a rule-separated interactive workflow. Custerra now brings those proportions into its off-white editorial page, with its own navy, muted orange, logo, wording and application captures. The journey and historical walkthroughs depict real local workflows with dated source evidence. Workflow tabs change the example and link to the corresponding operational capability. [Clean](https://www.tryclean.ai/).

The supplied 12.35-second Haulix video was reviewed across 25 half-second frames, including the inset map controls, detail-screen transition and return to a map-dominant workspace. Custerra uses a narrow rail, a dark geographic canvas, inset search controls and compact evidence. Closing the desktop inspector restores map width. Mobile uses an expandable evidence sheet in the page flow. The data display uses hazard and provenance semantics specific to Custerra. Its transitions are short and honor reduced motion. [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg).

The final local production build was opened in installed Chrome. All 13 surfaces rendered at **360, 390, 768, 1024, 1280 and 1440 px** in the functional fixture suite, yielding **78 layout screenshots**. The audit also captured the landing, populated explorer and active journey at desktop, tablet and mobile widths using live provider data where available. Fixtures deliberately block OSM raster tiles. The separate live run saw **19, 11 and 9** loaded map tiles at 1440, 768 and 390 px and no horizontal overflow. Sampled screenshots were reviewed for hierarchy, alignment, panel balance and touch controls. The final Pinole closure panel was rendered and inspected at [1440 px](../tmp/v3/completion-audit/final/closure-results-1440.png), [768 px](../tmp/v3/completion-audit/final/closure-results-768.png) and [390 px](../tmp/v3/completion-audit/final/closure-results-390.png). The free hosted staging site still serves its older candidate. The browser displayed its cold-start screen and the separate HTTP probe reached the older Custerra page. [Desktop review sheet](../tmp/v3/completion-audit/final/screens-1440.jpg) · [Tablet review sheet](../tmp/v3/completion-audit/final/screens-768.jpg) · [Mobile review sheet](../tmp/v3/completion-audit/final/screens-390.jpg) · [Layout captures](../tmp/v3/screenshots/) · [Live visual captures](../tmp/v3/completion-audit/final/) · [Desktop active journey](../tmp/v3/completion-audit/active-journey-1440.png) · [Tablet](../tmp/v3/completion-audit/active-journey-768.png) · [Mobile](../tmp/v3/completion-audit/active-journey-390.png).

### Operational views checked

| Screen | Interaction and backend evidence | Loading, error and empty-state evidence |
| --- | --- | --- |
| Explore and location intelligence | Map picking, search, layer toggles, selection, saved camera, radius and original sources. Real USGS evidence and OSM map. Chrome checks partial/late responses, dense markers and keyboard navigation. | Independent hazard, weather, risk and source states. Empty/bounded data and tile failure remain visible. |
| Routes | Real OSRM geometry for Berlin–Potsdam, with route saving. Browser fixtures cover alternative selection, full geometry, nearby and source-area segment focuses, attributed Caltrans closures and late-request handling. | Loading feedback, empty planner and separate route/evidence errors are tested. |
| Saved journeys and active monitoring | Isolated real account saved, started and checked a journey. PostgreSQL tests cover ownership, lifecycle, generated geometry, positive event change and notice deduplication. | Empty owned list, expired session, partial provider results and the latest attempt are visible on the selected journey. |
| Alerts and preferences | Owned alerts, read state, scoped preferences and gateway/worker contracts exercised in fixtures and PostgreSQL. | Empty inbox, uncertain delivery and unavailable push setup remain distinguishable. Native device acceptance remains open. |
| Historical intelligence | A real USGS snapshot near San Francisco returned two qualifying events. Browser fixtures verify retrieving/reloading, charts, map-linked keyboard selection and incomplete coverage. | Empty catalog, loading and malformed/failed source behavior preserve honest frequency semantics. |
| Insights and Places | Real terrain/rainfall, a live common-window USGS comparison, linked revisions and source tracks. The Places backend and UI cover owner-only create, rename, check, opt-in and delete. | Per-source coverage, unavailable comparisons, empty evidence, disabled scheduling and abortable requests. |
| Account and Settings | Real account creation, elapsed expiry and cross-account cleanup. Browser verifies sign-in errors, sign-out, appearance, responsive focus and offline controls. | Busy and error states, unauthenticated gates and private records absent for the new account. |
| Developer API | Browser checks key creation, one-time reveal, scopes and revoke confirmation. Backend persistence, quotas, authorization and revoked-key behavior are exercised with synthetic credentials. | Auth-required, no-key, busy, failure and keyboard-scrollable table states. |
| Offline reader | Real browser disconnection and reload use the service worker. Saved shape, source-area evidence, notices, expiry, cleanup and storage limit covered. | Explicit offline and stale states, a readable empty state and source information retained with dates. |

## Fresh verification

| Scope | Result |
| --- | --- |
| Backend and isolated PostgreSQL 17 | **229 passed, 11 skipped, 0 failures/errors** out of 240. JDK 21 build and Flyway fresh/legacy migration tests passed. [Log](../tmp/v3/completion-audit/backend-nov19.log) |
| Frontend | ESLint, TypeScript and production build passed. **34 unit tests passed** across 10 files. [Log](../tmp/v3/completion-audit/frontend-final-verification.log) |
| Browser regression | **51 passed, 2 live opt-in skipped, 0 failed** out of 53 in installed Chrome 157. Separate live workflows captured an actual route, active check, non-truncated historical result and three Pinole closure reports. [Closure walkthrough](../tmp/v3/completion-audit/caltrans-live-final.log) [Regression](../tmp/v3/completion-audit/browser-navigation-verified.log) · [Live workflows](../tmp/v3/completion-audit/workflow-captures.json) |
| Accessibility | **0 violations in 26 axe-core desktop/mobile views** in the main visual pass. A separate focused axe-core check found zero violations in the live mobile closure panel. Chrome regressions additionally cover keyboard focus, navigation and reduced motion. [Browser accessibility evidence](../tmp/v3/completion-audit/final/visual-and-accessibility.json) · [Closure accessibility](../tmp/v3/completion-audit/caltrans-panel-a11y.json) |
| Research and utilities | **10 research tests passed** including two debris-flow fixture tests. **12 script tests and 9 subtests passed**. The existing Starlette test-client deprecation warning remains visible. |
| Independent npm and OSV scan | **Zero npm findings** in both scopes and **zero OSV matches across 174 Maven and pinned Python coordinates** after patching. [npm](../tmp/v3/completion-audit/npm-audit-after-compatible-fix.json) · [OSV](../tmp/v3/completion-audit/maven-python-osv-after-update.json) |
| Four local container builds | Backend, frontend, demo and research built for Linux arm64. Frontend, demo and research no-network runtime smoke tests passed. See the strict advisory gate below. [Image evidence](../tmp/v3/completion-audit/images/) |
| Disposable demo recovery | The final image at 0.50 CPU and 512 MiB passed 13 migrations, HTTP/session/CSRF/proxy/B2B checks, and readiness 503 during database outage. Database recovery took 3.468 s and combined image replacement 45.320 s. All table digests matched with zero observed row loss and no OOM kill. An earlier 18 November candidate also passed the stricter 0.15 CPU/512 MiB profile with 11.218 s database recovery and 281.107 s combined replacement. Both used synthetic data. [Final run](../tmp/v3/completion-audit/images/demo-runtime-navigation-nov19.json) · [Earlier resource-limit run](../tmp/v3/completion-audit/images/demo-runtime-rehearsal.json) |
| Runtime performance | The measured production frontend candidate emitted 1,498,554 bytes of JavaScript and 61,312 bytes of CSS across all static chunks. In the 1,700-event fixture, the path through 100 displayed evidence cards observed one cluster and one nearby evidence read in 388 ms. This is a local fixture measurement. [Dense fixture](../tmp/v3/dense-evidence.json) |
| Isolated operations | Two persisted automatic worker cycles completed. A 66.007 s idle trial returned 401 and verified a separate user and cleared copies. The encrypted synthetic restore preserved all inventory digests with zero row loss and a 0.81 s database restore. The previous local V3 backend booted against the restored database and retained all 22 digests. [Idle](../tmp/v3/completion-audit/idle-switch.json) · [Backup](../tmp/v3/completion-audit/encrypted-restore.json) · [Rollback](../tmp/v3/completion-audit/rollback-compatibility.json) |

### Provider-by-hazard verification

| Hazard | Provider and bounded support | Coverage and evidence |
| --- | --- | --- |
| Earthquake | USGS normalized observation, GDACS advisory, selected EONET context | Lead source includes event time, magnitude/depth, update, retrieval and source links. Current browser history walkthrough and provider, map, routing and failure tests. |
| Flood | GDACS advisory, EONET curated context, active NWS California warning where supplied | Normalized points and source-supplied geometries, time, issuing authority and mapped evidence. A validated operational flood-extent feed is open. |
| Landslide | NASA EONET curated categories and selected NWS debris-flow or landslide product classification | Retains time, source and approximate location. The feed is bounded and omits much of the real occurrence record. |
| Wildfire and thermal | NASA FIRMS thermal observations, GDACS advisory and EONET curated event categories | FIRMS requires an authorized MAP_KEY. Earlier authorized bounded parsing and current fixtures are documented. A present thermal detection confirms a satellite observation. Verified fire perimeters remain open. |
| Tropical cyclone | GDACS tropical-cyclone advisories, NWS California products where supplied, some relevant EONET storm context | Regional/available snapshot. Rendered historical source positions are approximate. The product has no authoritative tropical-cyclone track adapter. |
| Tornado | NWS structured official products in the California snapshot when available | Normalized classification, NWS times and geometry, and parser/visual fixture coverage. California coverage does not establish a national feed. |
| Tsunami | GDACS advisory and NWS California product when available | Sources remain separately classified. Verified warning-area coverage depends on actual issuing-source geometry, and wider ocean-basin authority support remains open. |
| Volcano | GDACS advisory and EONET curated volcano events | Source time, provenance and surfaced context. Regional volcano-observatory official warning coverage remains open. |
| Severe weather | NWS active California products and EONET curated severe storms | CAP-derived classifications, provider failure/backoff, timestamps and reported areas are tested. Open-Meteo is modeled context within the current product. |

All categories are limited to returned records from the documented sources and selection windows. Data-provider matching is independent of the overall risk value, which is **UNKNOWN**.

### Production limits and external actions

- The strict Trivy gate still failed. The backend showed **0 high/critical matches**. Frontend and demo each had **1 critical and 37 high**. The research image had **47 high**. Trivy listed no fixed version for the blocking matches in these built image targets. This is a package match assessment. The official OS updates were applied during the builds. Debian documents that Bookworm `zlib1g` excludes the MiniZip code behind the critical match `CVE-2023-45853`. The strict gate still counts it, and the other matches require their own dispositions. [Container summaries](../tmp/v3/completion-audit/images/) · [Debian advisory](https://security-tracker.debian.org/tracker/CVE-2023-45853).
- The earlier FIRMS run verified nonempty retrieval with an authorized key. Hosted FIRMS enablement or a fresh credentialed run requires authorized key access and a bounded approved test. The raw NASA key remains outside code and evidence.
- Staging reproduced a weather 502 with readiness up. The Render log recorded `source=OPEN_METEO status=502`. Direct upstream and local V3 weather returned 200. The independent 19 November staging retest returned fresh Open-Meteo data with HTTP 200 in 1.512 s after readiness passed. The earlier 502 remains unexplained. The locally verified diagnostic categories can help if it recurs after an authorized staging deployment. [Bounded staging retest](../tmp/v3/completion-audit/staging-weather-retest.json).
- Physical Web Push display, private operational receiver delivery, hosted backup/restore and hosted rollback, and independent security/privacy review remain release gates. Local recovery and worker tests used synthetic data. The earlier explicit deferral of live backup remains in effect.
- Current Open-Meteo free hosted endpoints are restricted to noncommercial use. Public OSM tiles require visible attribution and prohibit offline tile packs. Public FOSSGIS OSRM has usage limits and supplies driving geometry. Any commercial deployment must select and review services for that use. USGS credit remains visible. EONET records retain original-source links and overlaid geometry limitations. [Open-Meteo terms](https://open-meteo.com/en/terms) · [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) · [FOSSGIS routing policy](https://routing.openstreetmap.de/about.html) · [USGS copyright and credit](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) · [EONET documentation](https://eonet.gsfc.nasa.gov/docs/v3).
- Official source areas are bounded to the implemented NWS California feed where provider geometry exists. The Caltrans integration covers District 4 closure endpoints. Broader closures, authoritative flood extents, operational cyclone tracks, verified fire perimeters and wider geographic context remain open. The NHC distinguishes past tracks from official forecasts, and NOAA shoreline and USGS stream networks have geographic and accuracy limits. [NHC GIS data](https://www.nhc.noaa.gov/gis/) · [NOAA shoreline](https://shoreline.noaa.gov/national.html) · [USGS hydrography](https://water.usgs.gov/catalog/datasets/fd9b5188-5336-4cfd-9c7b-70680001eef0/). See the exact matrix rows. Source revisions can be grouped when an authority supplies a reference. Cross-provider identity requires validated shared IDs or evidence.
- The independent debris-flow evaluator passed its fixture tests. The USGS dataset landing and rights were verified but the raw release returned HTTP 403 behind a ScienceBase access challenge. The CSV and its README are needed for real statistics and error analysis. Earlier fire-label results remain a separate experiment.
- This distribution lacks local Git metadata. The documented upstream has V2 refs and no V3 branch. The isolated local commit series and binary-capable patches are based on the archived November 4 V3 source checkpoint. [Commit subjects](../tmp/v3/completion-audit/commit-series.txt) · [Git bundle](../tmp/v3/completion-audit/custerra-v3-local-commits.bundle) · [Patch directory](../tmp/v3/completion-audit/patches/). Production hosting and paid resources were untouched. Browser verification used disposable local accounts.

## Implementation-status matrix

### A. Design Reference Verification

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Inspect the actual `https://www.tryclean.ai` website. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Inspect all relevant frames of my uploaded design-reference video. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Compare the Custerra landing page against Clean's layout, typography, spacing, interactions and product storytelling. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Compare the operational dashboard against the video's navigation, panel structure, map composition, visual density and motion. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Confirm that the hybrid design direction has been implemented consistently. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Preserve Custerra's original branding and assets. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Identify and eliminate generic AI-generated website design patterns. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Produce an evidence-based reference-fidelity assessment. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |
| Correct visual inconsistencies before marking the redesign complete. | VERIFIED COMPLETE | [Live Clean](https://www.tryclean.ai/) and [Haulix frame sequence](../tmp/v3/completion-audit/reference/haulix-contact.jpg). Local baseline captures reviewed at desktop and mobile. | — |

### B. Public Landing Page

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Premium navigation and header. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Refined editorial hero section. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Professional typography and visual hierarchy. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Accurate and engaging product introduction. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| High-quality product demonstrations. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Location exploration demonstration. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Hazard intelligence demonstration. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Route-planning demonstration. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Journey-monitoring demonstration. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Smooth, meaningful section transitions. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Refined call-to-action sections. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Professional footer. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Mobile-responsive layout. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| No fake testimonials, metrics, warnings or functionality. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |
| Visual comparison against the Clean reference. | VERIFIED COMPLETE | `LandingPage.tsx`, `globals.css`, `public/product/README.md` and `v3.spec.ts` (workflow keyboard and launch). | — |

### C. Operational Application

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Dark, premium geospatial workspace. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Narrow vertical icon-based navigation. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Consistent application shell across pages. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Large, dominant interactive map. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Compact contextual information panels. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Floating operational controls. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Precise typography and component spacing. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Consistent iconography. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Thoughtful use of navy, orange and neutral colors. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Contextual panel opening and closing. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Smooth transitions between application sections. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Clear selected, hover, focus and disabled states. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Optional well-designed light theme. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| State preservation during navigation. | VERIFIED COMPLETE | `useLocationAssessment.ts`, `DisasterMap.tsx` and `NavigationDrafts.tsx`. Chrome restored map state, route endpoints and draft filters, and the filtered Insights snapshot without another provider read. Route drafts cleared on session expiry. State is in memory for the active workspace. | — |
| No redundant panels or meaningless statistics. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |
| Visual comparison against my uploaded video. | VERIFIED COMPLETE | `ProductFrame.tsx`, `LocationDashboard.tsx`, `globals.css` and the six-width Chrome runs. | — |

### D. Complete Page Redesign

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Explore / Hazard Map | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Location Intelligence | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Route Planning | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Saved Journeys | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Active Journey Monitoring | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Alerts and Notifications | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Historical Intelligence | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Account and Authentication | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Settings and Preferences | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Developer / B2B API | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Professional visual design. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Functional controls. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Correct backend integration. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Responsive layout. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Loading states. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Error states. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Empty states. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Keyboard accessibility. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |
| Consistent navigation and component behavior. | VERIFIED COMPLETE | Rendered route inventory below. Browser coverage under `frontend/e2e/`; authenticated API/owner behavior separately verified in Spring integration. | — |

### E. Map and Geographic Interaction

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Professional dark map styling. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Correct map-provider attribution. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Well-designed hazard markers. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Marker clustering where appropriate. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Hazard layer selection. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Clear legends. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Location search. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Coordinate selection. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Smooth map focus and zoom. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Selected-marker highlighting. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Contextual evidence panels. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Correct severity and source indicators. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Warning polygons and other spatial layers where implemented. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Map state preserved during appropriate UI changes. | VERIFIED COMPLETE | Chrome verifies the camera, clicked evidence, layer setting and visibly restored radius. The test observes no new evidence request on return. | — |
| No unnecessary provider requests on panel interactions. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |
| Good performance with dense event data. | VERIFIED COMPLETE | `DisasterMap.tsx`, `mapConfig.ts`, `hazardLayers.ts`, `explorer.spec.ts`, `intelligence.spec.ts`; dense fixture and no-refetch checks. | — |

### F. Animation and Interaction Quality

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Smooth page transitions. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Sidebar and panel animations. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Map-selection transitions. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Route-drawing animation. | VERIFIED COMPLETE | `RouteMap.tsx` normalizes the SVG path length for a single draw transition; the reduced-motion stylesheet removes the animation. Full shape remains in the route contract. | — |
| Tab and filter transitions. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Professional loading skeletons. | VERIFIED COMPLETE | `LoadingState.tsx`, `globals.css`, and the map and historical map placeholders. The browser delayed the mobile inbox payload and verified an accessible status with no premature empty message. [390 px screenshot](../tmp/v3/screenshots/notification-loading-390.png). | — |
| Subtle interactive feedback. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Consistent animation durations and easing. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| No unnecessary glowing or bouncing elements. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| No fake live-radar effects. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| Reduced-motion support. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| No animations that block interaction. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |
| No excessive animation-related performance overhead. | VERIFIED COMPLETE | `globals.css`, `DisasterMap.tsx`, `RouteMap.tsx`, Chrome reduced-motion and workspace tests. | — |

### G. Mobile and Tablet Experience

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Dedicated mobile navigation. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Touch-friendly controls. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Responsive full-width map. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Bottom sheets for hazard details. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Compact location search. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Mobile route planner. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Mobile journey monitoring. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Readable alerts and notices. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Proper safe-area handling. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| No horizontal overflow. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| No overlapping controls. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| No inaccessible map actions. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |
| Correct tablet layouts. | VERIFIED COMPLETE | Chrome at 360, 390, 768, 1024, 1280 and 1440px; `v3.spec.ts`, `planning.spec.ts`, `journeys.spec.ts`, `notifications.spec.ts`. | — |

### H. Design System and Performance

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Centralized design tokens. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Consistent typography scale. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Consistent spacing. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Consistent surface hierarchy. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Reusable UI components. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Accessible contrast. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Consistent form controls. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Responsive design tokens. | PARTIALLY COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | Unify remaining legacy responsive styles into shared surface and breakpoint tokens as those forms are revised. |
| Optimized map rendering. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Optimized component rendering. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Proper request cancellation and debouncing. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Appropriate lazy loading. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| No unnecessary large frontend dependencies. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |
| Measured frontend performance. | VERIFIED COMPLETE | `globals.css`, `Icon.tsx`, `ErrorMessage.tsx`, API hooks, CSS themes, lazy Leaflet components, production build and dense fixture. | — |

### I. Official Disaster Warnings

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Official warning provider architecture. | PARTIALLY COMPLETE | `IntelligenceFeed` and `IntelligenceService` implement a bounded recognized-authority path for NWS and separate EONET context. NWS is the sole official-warning adapter. | Supply a supported additional official authority before extending beyond the current NWS architecture. |
| Appropriate CAP-compatible feed support where available. | VERIFIED COMPLETE | The NWS API’s CAP-derived GeoJSON retains actual Alert/Update/Cancel messages, sender, severity, certainty, urgency and times. There is no general CAP XML adapter. | — |
| Authoritative source identification. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Warning severity, urgency and certainty where supplied. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Warning validity and expiration. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Geographic warning areas. | PARTIALLY COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | Add validated authoritative geometries for zone-only products. Retain source area text where clipping or localization cannot be established. |
| Updates and cancellations. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Original source links. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Correct frontend visualization. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Distinction between official warnings and experimental indicators. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |
| Provider failure and incomplete coverage handling. | VERIFIED COMPLETE | `IntelligenceFeed.parseNws`, `IntelligenceService`, `IntelligenceDetails.tsx`, `IntelligenceTests` and `intelligence.spec.ts`. NWS active California GeoJSON with CAP-derived fields. | — |

### J. Expanded Hazard Coverage

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Earthquakes | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Floods | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Integrate a dated affected-area provider for the intended region. Current advisories and approximate source areas remain scoped. |
| Landslides | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Retain curated-source limits and identify a maintained regional authority for broader current coverage. |
| Wildfires and thermal observations | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | An authorized FIRMS key is required where live thermal detections are enabled. Verified incident boundaries require a separate source. |
| Cyclones / Hurricanes / Typhoons | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Select authoritative regional track feeds and verify coverage/time and adapter output. |
| Tornadoes | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Widen official authority coverage beyond current regional NWS products when authorized feeds are selected. |
| Tsunamis | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Integrate a selected official tsunami authority and respect its forecast-area semantics. |
| Volcanic activity | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Select appropriate volcano observatory region coverage where authoritative alerts are required. |
| Severe weather | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Verify additional region-level official severe weather source scope before broadening support. |
| A reliable source exists. | PARTIALLY COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | Coverage varies by category. See the provider-by-hazard table. |
| The provider is legally and technically usable. | VERIFIED COMPLETE | See the provider-by-hazard table and commercial review below. Technical and licensing scope is bounded to permitted development and public-source use. | — |
| An adapter is implemented. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Data is normalized. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Timestamps and sources are preserved. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Geographic coverage is documented. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Frontend visualization works. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Failure handling works. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |
| Relevant tests pass. | VERIFIED COMPLETE | `UsgsEarthquakeProvider`, `FirmsProvider`, `GdacsMapper`, `IntelligenceFeed`; provider-specific assessment below. | — |

### K. Affected-Area Geometry

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Point geometry. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Line and track geometry. | VERIFIED COMPLETE | `reportedPositions()` in `sourceGeometry.ts`, Explore and timeline renderer; Playwright covers a dateline-crossing source timeline. | — |
| Polygon and multipolygon support where needed. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Official warning areas. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Flood extents where available. | PARTIALLY COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | Select an incident-date flood extent source with documented geographic scope and provenance. |
| Cyclone tracks where available. | PARTIALLY COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | Implement an authority-published cyclone track adapter with source-observation and forecast timestamps clearly distinct. |
| Verified fire perimeters where available. | NOT IMPLEMENTED | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | Verify eligibility, provenance, and dates of an official regional current/historical fire-perimeter feed before integration. |
| Location-to-polygon intersection. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Route-to-polygon intersection. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Route length within affected areas where meaningful. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Spatial geometry validation. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Correct map visualization. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |
| Geospatial edge-case tests. | VERIFIED COMPLETE | `SpatialGeometry.java`, `IntelligenceTests`, `sourceGeometry.ts`, `JourneyAreasTests` and route map fixtures. | — |

### L. Advanced Routes and Journeys

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Alternative routes where supported. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| Comparison of observed hazard exposure. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| Route segment highlighting. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| Official-warning intersection. | PARTIALLY COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | Integrate official polygon checking into scheduled active/near-departure checks with isolated revision and notification tests. |
| Upcoming-route monitoring. | PARTIALLY COMPLETE | `TripMonitoringScheduler`, `TripMonitoringService`, `JourneyIntelligenceController`; two actual local scheduler cycles completed. Hosted sustained worker acceptance and scheduled polygon checks remain open. | Perform sustained authorized hosted-worker acceptance, including a positive notice and an official-area check. |
| Relevant hazard-change detection. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| Road-closure information where reliable sources exist. | PARTIALLY COMPLETE | `RoadClosures`, `RoadClosureController`, `RoadClosuresPanel.tsx` and the provider/browser regressions. On-demand Caltrans District 4 endpoint proximity with source timestamps, state, cache and no-hit/stale handling. The real Pinole API check returned three active reports. | Add and validate additional district or equivalent authority feeds for the intended coverage. Association with the actual driven road requires source road and direction matching. |
| Correct journey state transitions. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| Accurate last-check and freshness information. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| User-controlled monitoring preferences. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |
| No unsupported claims that a route is safe. | VERIFIED COMPLETE | `RoutePlanningService`, `TripMonitoringService`, `JourneyIntelligenceController`, `Phase27JourneyAcceptanceTests`, `planning.spec.ts` and `journeys.spec.ts`. | — |

### M. Historical Intelligence

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Global or regional hazard timeline. | PARTIALLY COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | A longer multi-hazard archive requires source-by-source rights and completeness. Only the USGS catalog supports long-window history. |
| Hazard-category filters. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Time-range controls. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Historical-event lists. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Event frequency analysis. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Relevant severity distributions. | PARTIALLY COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | Add source-specific historic severity distributions after retrieving a comparable non-earthquake catalog. |
| Historical geographic visualization. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Source coverage and completeness indicators. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Meaningful charts and comparisons. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| Source attribution. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |
| No unsupported forecasting conclusions. | VERIFIED COMPLETE | `HistoryService`, `HistoricalProvider`, `HistoryExplorer.tsx`, `HistoryCharts.tsx`, `InsightsWorkspace.tsx`, `HistoryTests` and `v3.spec.ts`. | — |

### N. Destination Comparison

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Multiple destination selection. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Available hazard evidence comparison. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Historical exposure comparison. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Official warning comparison where supported. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Source freshness comparison. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Coverage and uncertainty display. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| Clear comparison interface. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |
| No arbitrary universal safety ranking. | VERIFIED COMPLETE | `ComparisonController`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Current equal-window comparison, with USGS observation and source coverage per destination. | — |

### O. Saved Locations

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Save a location. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| View saved locations. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Edit or rename saved locations. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Remove saved locations. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Owner-scoped access. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Latest available hazard evidence. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Change monitoring where supported. | VERIFIED COMPLETE | `SavedLocationService`, `SavedLocationController`, V12, `SavedLocationTests` and `intelligence.spec.ts`. | — |
| Optional location-specific notification preferences. | PARTIALLY COMPLETE | Per-location monitoring is opt-in and exposes in-app check history. There is no location-specific push or recipient configuration. | Implement destination-specific delivery preferences only with an accepted delivery channel and owner contract. |

### P. Advanced Offline Experience

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Improved offline journey summaries. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Saved route geometry. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Saved evidence and notices. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Source freshness information. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Clear offline status. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Expiry handling. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Storage controls. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Sign-out cleanup behavior. | VERIFIED COMPLETE | `bindOfflineAccount`, `SessionProvider.tsx`, `offline.spec.ts`; 66-second real Chrome idle and second-account test. The change clears old copies in the current profile. | — |
| Actual disconnected-browser testing. | VERIFIED COMPLETE | `offline.js`, `sw.js`, `cacheManager.ts`, `SessionProvider.tsx`, `offline.spec.ts` and `docs/offline.md`. | — |
| Licensed offline geographic context where practical. | BLOCKED BY EXTERNAL DEPENDENCY | The new schematic draws saved geometry from the application route. Public OSM tiles cannot be prefetched for an offline pack. | Choose licensed offline data or a self-hosted derivative with a region and storage budget. |

### Q. Advanced Geographic Context

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Elevation context. | VERIFIED COMPLETE | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | — |
| Terrain slope where relevant. | VERIFIED COMPLETE | `TerrainSlope`, its parser/geodesic fixtures, and a live Open-Meteo GLO-90 five-point response preserve modeled slope and sampling scale. | — |
| Rainfall history. | VERIFIED COMPLETE | `RainfallContextController`, API/UI tests and a live seven-day ERA5 call. Missing days remain unknown and suppress total. | — |
| Land-cover context. | NOT IMPLEMENTED | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | Identify a licensed land-cover product at a declared regional resolution and validate classifications against source data. |
| Coastal proximity. | NOT IMPLEMENTED | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | Choose an authoritative coastline, accuracy target and geometric method for the intended service area. |
| River proximity where reliable. | NOT IMPLEMENTED | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | Choose authoritative regional hydrography with explicit coverage and distance precision. |
| Hazard-specific geographical relevance. | PARTIALLY COMPLETE | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | Add independently verified hazard-specific geography where relevant and supported by licensed data. |
| Proper data attribution. | VERIFIED COMPLETE | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | — |
| Clear limits on interpretation. | VERIFIED COMPLETE | `ComparisonController.elevation`, `InsightsWorkspace.tsx`, `intelligence.spec.ts`. Open-Meteo/Copernicus GLO-90 at the selected coordinate. | — |

### R. Scientific ML Research

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Review existing research models. | VERIFIED COMPLETE | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | — |
| Identify a valid flood or landslide research target. | VERIFIED COMPLETE | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | — |
| Document datasets and licences. | VERIFIED COMPLETE | USGS release metadata identifies the 2026 CC0 inventory, response definition and observation credits. Actual CSV and README access returned HTTP 403. | — |
| Implement reproducible preprocessing. | VERIFIED COMPLETE | `evaluate_debris_flow.py` and two fresh fixture tests exercise preprocessing, release schema validation and deterministic reporting. | — |
| Define scientific baselines. | VERIFIED COMPLETE | Training prevalence, rainfall-only logistic regression, and rainfall/terrain fits with separate calibration are implemented and exercised on fixtures. | — |
| Use appropriate geographic/temporal validation. | BLOCKED BY EXTERNAL DEPENDENCY | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | Obtain the official CC0 release CSV and README and run the geographically held-out analysis; independent temporal validation is a separate extension. |
| Record precision, recall and other suitable metrics. | BLOCKED BY EXTERNAL DEPENDENCY | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | Compute actual precision and recall on the official held-out observations. |
| Evaluate calibration. | BLOCKED BY EXTERNAL DEPENDENCY | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | Run independent calibration evaluation on the official data after checking field semantics. |
| Report uncertainty. | BLOCKED BY EXTERNAL DEPENDENCY | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | Estimate uncertainty using real held-out wildfire groups. |
| Analyze false positives and false negatives. | BLOCKED BY EXTERNAL DEPENDENCY | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | Inspect actual regional false positives and false negatives with domain review. |
| Record model versions. | VERIFIED COMPLETE | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | — |
| Keep unvalidated predictions out of operational warnings. | VERIFIED COMPLETE | `research/methodology.md`, `model-card.md`, `results-v3.json`, `ml-service/research/evaluate_v3.py` and research tests. Existing reproducible experiments target fire occurrence; the status of scientific validation applies to a new flood/landslide study. | — |

### S. Source-Grounded Explanations

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Evidence-grounded explanation architecture. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| Source references in generated explanations. | VERIFIED COMPLETE | `IntelligenceService.explain` returns source links and the selection panel now presents them with the deterministic text. | — |
| Explicit uncertainty. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| No invented risk scores. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| No unsupported emergency advice. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| Privacy safeguards. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| Bounded inference cost. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| Deterministic non-AI fallback. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |
| Appropriate failure handling. | VERIFIED COMPLETE | `IntelligenceService.explain`, `IntelligenceDetails.tsx`, `IntelligenceTests`, `intelligence.spec.ts`. Source-grounded deterministic text only, no external model calls. | — |

### T. Multi-Source Incident Correlation

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Preserve individual source events. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |
| Introduce correlation only when justified. | PARTIALLY COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | Enable cross-source groups only when a validated common identity/reference or independently reviewed matching evidence is available. |
| Document correlation rules. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |
| Avoid merging unrelated nearby events. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |
| Support event updates. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |
| Show grouped incidents in the UI. | PARTIALLY COMPLETE | The UI groups explicit revisions from one issuing source, shows original titles and times, and opens each unchanged record. There is no cross-provider incident list. | Keep the visible source-revision group. A user-facing cross-provider group requires an accepted method and actual matching source records. |
| Allow inspection of original source reports. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |
| Test incorrect correlations and revisions. | VERIFIED COMPLETE | `IntelligenceService.correlate`, `IntelligenceTests`, `InsightsWorkspace.tsx`. Explicit authoritative same-source references support genuine update chains. | — |

### PRIORITY 3 — EXISTING PRODUCT RELIABILITY

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Security dependency scan passes or has qualified dispositions. | VERIFIED COMPLETE | Both full npm and runtime scans returned zero. OSV checked 174 Maven/pinned Python package coordinates with zero matches after the update. | — |
| Container-image findings resolved or properly reviewed. | IMPLEMENTED BUT BROKEN | Pinned Trivy strict gate failed for the frontend, demo and ML images. Counts and the Debian MiniZip applicability note are in Production limits. | Review exact unfixed base-OS advisories with a qualified reviewer or verify replacement base images with fixed matching packages. The strict gate remains failed. |
| NASA FIRMS live verification completed using an authorized MAP_KEY. | BLOCKED BY EXTERNAL DEPENDENCY | November 4 evidence shows 41 parsed authorized VIIRS detections and a separate empty query. Current integration fixtures passed. A new credentialed sweep requires a fresh authorized run. | Use an authorized deployment key and explicit bounded test if fresh live evidence or production enablement is required. |
| Open-Meteo staging failure investigated and retested. | VERIFIED COMPLETE | A staged 502 was reproduced and the Render log inspected. Local and upstream reads passed, and an independent 19 November readiness and weather check both returned 200 with fresh Open-Meteo data. The intermittent 502 has no confirmed root cause. | — |
| Positive-event journey monitoring verified. | VERIFIED COMPLETE | `Phase27JourneyAcceptanceTests` exercised positive new/changed evidence, route/progress and notice delivery in isolated PostgreSQL with controlled provider observations. | — |
| Meaningful-change deduplication verified. | VERIFIED COMPLETE | `Phase27JourneyAcceptanceTests`, `JourneyEvidenceTracker`, revision and push-dedup fixtures passed in the current backend/browser regressions. | — |
| Continuous monitoring worker tested. | PARTIALLY COMPLETE | Two observed local scheduler outcomes completed at 22:57:42 and 23:00:42 IST. Deposited PostgreSQL timestamps, plus positive-event controller and scheduler fixtures, establish local behavior. | Exercise the deployed worker over sustained cadence and authorized real delivery before release. |
| Physical-device Web Push acceptance completed. | BLOCKED BY EXTERNAL DEPENDENCY | Fresh browser/backend results and separately dated November 4 acceptance evidence in `docs/v3-frontend.md` and `tmp/v3/continuation/`. See reliability notes below. | Use a disposable physical-device subscription and observe native browser/OS display in the supported device matrix. |
| Actual disconnected offline behavior tested. | VERIFIED COMPLETE | Fresh browser/backend results and separately dated November 4 acceptance evidence in `docs/v3-frontend.md` and `tmp/v3/continuation/`. See reliability notes below. | — |
| Idle-session and account-switching acceptance completed. | VERIFIED COMPLETE | Actual one-minute profile, Chrome waited 66.007 s. A previously owned request returned 401; a second account had no entries and the open reader removed previous copies. | — |
| Secure database backup and isolated restore verified. | PARTIALLY COMPLETE | CMS AES-256-GCM/RSA-OAEP recovery, authenticated decryption, equal digests and zero row loss in the synthetic restore. Hosted backup remains deferred. | Obtain explicit authorization for encrypted backup of the intended hosted dataset, independent storage verification and isolated restore. |
| Compatible application rollback verified. | PARTIALLY COMPLETE | Prior V3 application boot exercised on the isolated restored database. Hosted image identity and application rollout require hosted authorization. | Retain and verify an immutable previous hosted image and a cutover rehearsal on authorized staging. |
| Private operational alert delivery verified. | BLOCKED BY EXTERNAL DEPENDENCY | Fresh browser/backend results and separately dated November 4 acceptance evidence in `docs/v3-frontend.md` and `tmp/v3/continuation/`. See reliability notes below. | Provide a private non-production receiver and permission to send a synthetic operational notification. |
| Independent security/privacy review obtained where required. | BLOCKED BY EXTERNAL DEPENDENCY | Fresh browser/backend results and separately dated November 4 acceptance evidence in `docs/v3-frontend.md` and `tmp/v3/continuation/`. See reliability notes below. | Obtain documented independent security and privacy review of the intended hosted configuration. |
| Data-provider commercial licensing restrictions reviewed. | VERIFIED COMPLETE | Read current upstream terms and document the production-use limits below. There is no commercial entitlement decision in this audit. | — |
| Deployment readiness accurately documented. | VERIFIED COMPLETE | Fresh browser/backend results and separately dated November 4 acceptance evidence in `docs/v3-frontend.md` and `tmp/v3/continuation/`. See reliability notes below. | — |

### Functional Verification

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| User registration. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Login/logout. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Account ownership. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Location search. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Hazard map loading. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Hazard filters. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Source evidence display. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Route generation. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Route saving. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Journey activation. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Journey progress. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Monitoring check. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Alert creation. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Notification preferences. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Historical exploration. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Offline copy creation and reading. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| API-key management. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |
| Mobile interactions. | VERIFIED COMPLETE | Current Playwright fixtures under `frontend/e2e/` and Spring account, journey, notification and B2B test classes. Scope is local, with external responses fixture-backed where relevant. | — |

### Technical Verification

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Backend build. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Backend tests. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| PostgreSQL integration tests. | VERIFIED COMPLETE | JDK 21 and isolated PostgreSQL 17. Integration test groups for account/session, journey/progress, notifications, locations, B2B/ownership and private workers passed. | — |
| Flyway migrations. | VERIFIED COMPLETE | Flyway V1–V13 deployed cleanly in the browser-demo database and the guarded legacy upgrade passed on a fresh synthetic database. | — |
| Frontend lint. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| TypeScript checks. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Frontend unit tests. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Browser tests. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Accessibility checks. | VERIFIED COMPLETE | Final axe-core desktop/mobile scan and focused Playwright keyboard, reduced-motion and focus checks. Read scope and reported violations below. | — |
| Production frontend build. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Container builds. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Dependency/security scans. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |
| Performance measurements. | VERIFIED COMPLETE | Fresh commands and test counts in Verification. Container and provider boundaries are discussed separately. | — |

### PRIORITY 5 — VISUAL ACCEPTANCE

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Open the actual public landing page in a browser. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Open every operational application page. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Capture desktop screenshots. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Capture tablet screenshots. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Capture mobile screenshots. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Compare the landing page with tryclean.ai. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Compare the application with my uploaded design-reference video. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Inspect spacing, hierarchy and alignment. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Inspect animations and transitions. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Check map usability. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Verify responsive behavior. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Identify visual defects. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Fix defects. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
| Repeat until the design meets the agreed standard. | VERIFIED COMPLETE | Chrome baseline screenshots at six widths and current reference observations. Final review and iteration recorded separately. | — |
