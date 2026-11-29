<p align="center"><img src="docs/assets/custerra-logo.jpg" width="88" alt="Custerra logo"></p>

<p align="center"><img src="docs/assets/custerra-banner.svg" width="100%" alt="Custerra — understand hazards, navigate uncertainty"></p>

Custerra is a geospatial natural-hazard intelligence platform for exploring reported disasters, understanding potential exposure and monitoring journeys. It brings official advisories, satellite products, historical observations and geographic evidence into a shared workspace for individuals, researchers and organizations.

[Get started](docs/getting-started.md) · [Architecture](docs/overview.md) · [API and SDKs](docs/b2b-api.md) · [Mobile](mobile/README.md) · [Cycle 6 evidence](docs/custerra-cycle-6-2026-11-28.md)

> **Release status — Cycle 6 candidate (Flyway V32).** This branch contains the reviewed source through 29 November 2026. [Draft PR #20](https://github.com/Ap-95671/custerra/pull/20) records the responsive map correction, independent security checks and split-service runtime acceptance. Hosted GitHub verification passed at [61b6f1f](https://github.com/Ap-95671/custerra/commit/61b6f1fb0a778002fcf1345fbed755391724a776). The full combined demo passed its 2 GiB / one vCPU rehearsal; the legacy 512 MiB / 0.15 vCPU configuration is unsupported for full Cycle 6 functionality. Hosted beta acceptance is pending. [CI correction evidence](docs/release-acceptance/cycle-6-ci-corrections.md) The [older V2 preview](https://custerra-v2-staging.onrender.com) does not represent this candidate.

## Platform

| Workspace | Supported capabilities and limits |
| --- | --- |
| Hazard explorer | Interactive 2D Leaflet map and MapLibre globe; source-linked earthquake observations, thermal detections, advisories, wildfire perimeters and regional official warnings. Coverage varies by provider. |
| Travel and journeys | Driving alternatives, route-area and time-window checks, saved journeys, remaining-route monitoring, assessment history and consent-based family notices. Multimodal and broader live impact data remain open. |
| Satellite and history | NASA GIBS and OPERA browse imagery, date comparison, historical earthquake replay and bounded multi-hazard archives. Two pinned Copernicus flood footprints and Beryl cyclone advisory replay are available; these are not live flood forecasts. |
| Exposure | Potential population overlap for India, Nepal and Bhutan; mapped US facilities and a versioned airport inventory. Estimates are not confirmed damage or casualties. |
| Emergency and community | Country-specific emergency references, supported US facility and shelter searches, offline guidance, private trusted contacts, community observation submission and moderation. Public intake needs operational staffing. |
| Research and decision support | Source-grounded assistant, historical climate indicators where authorized, reproducible flood-screening scenarios, separate streamflow, wildfire and debris-flow experiments. No experimental model issues operational warnings. |
| Enterprise | Tenant roles, asset inventories, scheduled reports, consented travel portfolios, audited API credentials, entitlements and usage metering. No live payment collection. |
| Developer platform | Scoped APIs, isolated synthetic sandbox, signed organization webhooks and Java, Python and JavaScript SDKs. External receiver acceptance remains open. |
| Web and mobile | Responsive web/PWA, prepared offline copies, English and partial Hindi localization, Expo Android/iOS source with foreground account workflows. Signed binaries and device push remain unverified. |

## Product previews

These Cycle 6 captures use public locations and disposable test accounts. The [full gallery](docs/assets/screenshots/README.md#cycle-6-candidate) includes the landing page, satellite comparison, flood and cyclone intelligence, exposure, emergency mode, enterprise workspace, developer portal and mobile preview.

### Hazard explorer

![Custerra Cycle 6 map with San Francisco selected and source coverage in the evidence panel](docs/assets/screenshots/cycle-6/explorer.jpg)

### Route planning

![Berlin–Potsdam driving route and assessment from the Cycle 6 route workspace](docs/assets/screenshots/cycle-6/routes.jpg)

### 3D Earth

![Custerra Cycle 6 interactive globe with layer controls](docs/assets/screenshots/cycle-6/earth.jpg)

[Archived journey monitoring](docs/assets/screenshots/v3-monitor.jpg) · [Historical catalog](docs/assets/screenshots/v3-history.jpg) · [Regional road closures](docs/assets/screenshots/v3-road-closures.png)

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Earthquake observations: [USGS](https://earthquake.usgs.gov/fdsnws/event/1/). Driving geometry: OSRM / OpenStreetMap contributors.

## Architecture

```mermaid
flowchart TD
    Web["Next.js web / PWA"] --> Proxy["Same-origin API proxy"]
    Proxy --> API["Spring Boot API"]
    Mobile["Expo native client"] --> API
    SDK["Java / Python / JavaScript SDKs"] --> API
    subgraph Core["Modular backend"]
        API --> Access["Sessions / native tokens / API keys / tenant access"]
        Access --> Geo["Hazards / geospatial exposure / journeys"]
        Access --> Org["Organizations / entitlements / community"]
        Geo --> Jobs["Leased background workers"]
        Org --> Jobs
    end
    Geo --> Sources["Official feeds / pinned datasets / routing"]
    Geo --> DB[("PostgreSQL 17 / Flyway V32")]
    Org --> DB
    Jobs --> DB
    Jobs --> Delivery["Opt-in push / signed webhooks"]
    Research["Separate Python research service"] --> Experiments["Versioned datasets / model artifacts"]
```

The backend is a modular Spring Boot application, not a fleet of domain microservices. Browser access uses an allowlisted same-origin proxy. Provider reads are bounded, source timestamps and coverage are retained, and private operations metrics stay behind an authorization boundary. The research service remains separate from operational alert decisions.

[Architecture details](docs/overview.md) · [API design](docs/api-design.md) · [Database design](docs/database-design.md) · [Staging runbook](docs/release-acceptance/cycle-6-staging.md)

## Technology

| Layer | Stack |
| --- | --- |
| Web | TypeScript, React, Next.js, Leaflet, MapLibre GL, Zod |
| API | Java 21, Spring Boot, Spring Security, Maven, JPA/JDBC, JTS |
| Storage | PostgreSQL 17, Flyway migrations V1–V32; PostGIS used in independent spatial validation |
| Mobile | Expo SDK 58, React Native, Hermes, secure device storage |
| Research | Python, FastAPI, NumPy, scikit-learn, Rasterio-based reference workflows |
| Delivery | Docker, GitHub Actions, private Prometheus monitoring rules |
| Verification | JUnit, PostgreSQL integration fixtures, Vitest, Playwright, Python tests and SDK contract checks |

## Data and coverage

| Source | Use |
| --- | --- |
| USGS, GDACS | Bounded earthquake observations and disaster advisories |
| NASA FIRMS, EONET, GIBS, OPERA | Thermal detections, historical events and dated satellite browse layers |
| NOAA/NWS, NHC, NIFC | US warnings, cyclone advisories and US wildfire perimeters |
| Copernicus EMS | Two pinned historical flood extent products |
| WorldPop | Modeled population estimates for India, Nepal and Bhutan |
| OurAirports, USGS facilities, FEMA | Airport inventory, supported US facilities and shelter listings |
| Open-Meteo / ERA5 | Environmental context and gated historical climate profiles |
| OpenStreetMap / OSRM | Attributed maps and driving geometry |
| NDMA SACHET | RSS/CAP adapter; republication remains disabled pending approval |

Data coverage is incomplete. A successful empty response is different from an unavailable source. Dataset licences and provider service rights are separate from the application's Apache-2.0 licence. See the [provider rights register](docs/provider-rights-and-access.md), [publication audit](docs/cycle-6-source-publication.md) and [owner actions](docs/release-acceptance/cycle-6-provider-actions.md) before enabling restricted integrations.

## Local development

Requirements: JDK 21, Maven, Node.js 24/npm and a dedicated PostgreSQL 17 database. Python is optional for research.

```sh
git clone --branch release/cycle-6-candidate https://github.com/Ap-95671/custerra.git
cd custerra
cp .env.example .env
```

Create an isolated local database and role, configure the trusted `.env` file, then start the API:

```sh
set -a
. ./.env
set +a
mvn -f backend/pom.xml spring-boot:run
```

In another terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The local API normally binds to port 8080. Keep outbound notifications, restricted providers and experimental workflows disabled unless deliberately configured. Never use production records in development.

[Full setup and troubleshooting](docs/getting-started.md) · [Mobile setup](mobile/README.md) · [Research setup](docs/ml.md)

## Developer access

```sh
curl 'http://localhost:8080/api/v1/hazards/nearby?latitude=52.52&longitude=13.405&radiusKm=25&days=1'
```

Public data requests expose source limitations. Account-owned operations require authorization. Scoped external credentials, sandbox usage and webhook management are separate from personal sessions.

[Consumer API](docs/api-design.md) · [B2B API and SDKs](docs/b2b-api.md) · [OpenAPI](docs/b2b-openapi.yaml) · [Signed webhooks](docs/webhooks.md)

## Engineering evidence

Results reported for the locally verified Cycle 6 V32 candidate:

| Check | Result |
| --- | --- |
| Java / PostgreSQL | 293 passed; 8 opt-in checks skipped |
| Web | 49 unit tests and 100 hosted Chromium tests passed; 2 live-capture skips |
| Research | 16 Python research and 17 geospatial/recovery script tests passed |
| SDKs / Expo | Three-language authenticated smoke; 8 native contract checks and both Hermes exports passed |
| Split-service capacity | 15,360 successful mixed requests; p95 33.44 ms sustained / 37.60 ms burst on the documented ARM64 fixture |
| Recovery | Encrypted synthetic V32 restore, database TLS and restricted runtime-role checks passed |
| Security scans | No high/critical matches in the named API, web and research image scans; medium/low findings and independent security review remain |

Capacity and recovery figures above are scoped local measurements, not production service guarantees. Hosted verification at the reviewed source revision passed, including strict HIGH/CRITICAL advisory enforcement across all four container images and seven monitoring-rule checks. See the [successful verification run](https://github.com/Ap-95671/custerra/actions/runs/46186954063) and [monitoring run](https://github.com/Ap-95671/custerra/actions/runs/46186953730). See [Cycle 6 report](docs/custerra-cycle-6-2026-11-28.md), [source publication](docs/cycle-6-source-publication.md) and [PR checks](https://github.com/Ap-95671/custerra/pull/20/checks).

## Release roadmap

- Integrate the reviewed candidate after checks on the current PR head; retain split-service acceptance and independent strict image advisory enforcement.
- Complete private hosted staging, independent recovery storage, authorized external delivery and device receipt.
- Expand live impact feeds, routing, infrastructure inventories and regional enterprise workflows.
- Complete localization, qualified Hindi safety review, native parity and signed device builds.
- Validate research against independent outcomes before considering operational use.

[Development checklist](docs/custerra-development-checklist.md) · [Issues](https://github.com/Ap-95671/custerra/issues)

## Safety, contributing and licence

Custerra does not predict earthquakes, guarantee travel safety or replace emergency authorities. Missing observations do not establish safety. Potential exposure is not observed damage; historical footprints, forecasts and simulations are separate evidence classes. Follow current official instructions.

Read [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Do not disclose vulnerabilities, credentials or private locations in public issues.

Owner-controlled application code is licensed under [Apache-2.0](LICENSE). See [LICENSING.md](LICENSING.md), [NOTICE](NOTICE) and [third-party notices](THIRD_PARTY_NOTICES.md) for separate data, imagery and component terms.

Maintained by [Abhishek Prajapati](https://github.com/Ap-95671) · [LinkedIn](https://www.linkedin.com/in/abhishek-prajapati-a05252254/)
