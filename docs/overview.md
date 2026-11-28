# Architecture overview

Custerra's Cycle 6 candidate uses a modular Spring Boot API, a Next.js/React web interface, an Expo native client foundation and a separate Python research service. The schema is managed through Flyway V32. The current [release candidate](custerra-cycle-6-2026-11-28.md) has scoped local acceptance; hosted release gates remain open.

```mermaid
flowchart TD
    Web[Next.js / Leaflet / MapLibre] --> Proxy[Same-origin proxy]
    Proxy --> API[Spring Boot API]
    Mobile[Expo native client] --> API
    SDK[Scoped SDK clients] --> API
    API --> Auth[Session / native token / API key / tenant boundaries]
    Auth --> Domain[Geospatial / journey / enterprise / community services]
    Domain --> Sources[Official feeds and versioned datasets]
    Domain --> DB[(PostgreSQL 17 / Flyway V32)]
    Domain --> Workers[Leased workers]
    Workers --> DB
    Workers --> Delivery[Opt-in push / signed webhooks]
    Research[Separate Python research API] --> Models[Research artifacts only]
```

The arrows show logical request and data boundaries, not independently deployed domain microservices.

## Earlier V3 workspace preview

The evidence inspector shows the selected observation, original source, and retrieval time alongside the map. The V3 candidate also adds [journey monitoring](assets/screenshots/v3-monitor.jpg), [historical catalogs](assets/screenshots/v3-history.jpg), and [regional closure reports](assets/screenshots/v3-road-closures.png).

![Custerra V3 workspace with a selected USGS earthquake around San Francisco and its source evidence](assets/screenshots/v3-explorer.jpg)

Earthquake observations: [USGS](https://earthquake.usgs.gov/fdsnws/event/1/). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). [Browse the V3 screenshot gallery](assets/screenshots/README.md).

## Request and data boundaries

The hosted browser calls a same-origin Next.js API proxy. It forwards an allowlisted consumer/B2B API surface to the backend; private actuator and internal operations paths are not publicly proxied. The combined free demo runs the API on loopback. Separate deployment configurations can keep API, database and research services on a private network.

Spring controllers validate request DTOs and delegate to services. Account sessions and CSRF protect owned workflows; repository queries constrain journeys, historical snapshots and inbox items by owner. B2B credentials use a separate stateless boundary with hashed keys, operation scopes, revocation, quotas and usage records.

PostgreSQL stores accounts, owned journeys/history, provider checkpoints/revision evidence, notices, notification queue/attempts and API-client data. Cycle 6 also includes expiring consent grants, community moderation, tenant organizations and travel portfolios, signed webhook delivery, environment-separated sandbox credentials, usage entitlements and hashed native session tokens. Flyway owns schema changes; Hibernate validates. On-demand nearby provider reads do not automatically populate a shared persistent hazard catalog.

```mermaid
sequenceDiagram
    participant User
    participant Web as Next.js browser/proxy
    participant API as Spring Boot
    participant Source as Geocoder / OSRM / USGS
    participant DB as PostgreSQL
    User->>Web: Choose places and analyze route
    Web->>API: Validated same-origin request
    API->>Source: Bounded provider requests
    Source-->>API: Geometry, evidence or explicit failure
    API-->>Web: Route, provenance, timestamps, UNKNOWN exposure
    User->>Web: Save Journey
    Web->>API: Session + CSRF + generated geometry
    API->>DB: Store full geometry under account owner
    DB-->>API: Planned journey
    API-->>Web: Saved journey
```

## Providers and conservative failure behavior

Adapters normalize USGS earthquakes, FIRMS thermal detections and GDACS advisories while preserving provenance and per-source availability. Weather and geocoding use Open-Meteo; driving geometry uses OSRM; the browser loads attributed OpenStreetMap tiles separately. Timeouts, bounds and source failures remain visible. Additional adapters and pinned inputs include NOAA/NWS and NHC products, NIFC wildfire perimeters, NASA EONET/GIBS/OPERA, historical Copernicus EMS flood footprints, WorldPop regional grids and OurAirports inventory. India SACHET and climate archives remain permission-gated. These sources are not a complete inventory of hazards or official warnings. See the [provider register](provider-rights-and-access.md).

## Journey checks and delivery

Manual checks work for active owned journeys. The optional scheduler performs bounded checks on active journeys, with independent source baselines and durable worker diagnostics. A recent, accurate matched position can restrict a check to remaining segments; otherwise it uses the full route. Only the latest explicit position is retained, with expiry and immediate clearing on relevant lifecycle changes.

Eligible notices create owned inbox records and optional delivery rows transactionally. A separate dispatcher claims queue rows and records attempts around bounded external network calls. Queued, attempted, provider-accepted, received and displayed are distinct outcomes. Scheduling/dispatch are disabled on the free staging demo.

## Tenant and native boundaries

Tenant travel registration requires explicit journey-owner consent and expiry; revoked grants invalidate affected results. Leased scheduled reports and travel workers enforce tenant access. Webhook destinations are subject to verification, authorization and bounded transport. Native access tokens are short-lived; refresh credentials rotate and are stored in platform secure storage. The native app is a locally exercised foundation, not a signed device-accepted release. See [webhooks](webhooks.md), [developer access](b2b-api.md) and [mobile setup](../mobile/README.md).

## Offline and research

An explicit browser action saves a bounded read-only journey copy with timestamps and expiry. It omits the shared position and downloads no tile packs. It does not monitor while disconnected; signing out removes local copies.

The Python research service and offline studies include historical classification, streamflow evaluation, wildfire and debris-flow experiments, and geospatial reference workflows with explicit scope and versioned artifacts. The browser flood-screening simulation is hypothetical and isolated from operational alerts. No live API risk strategy or notification consumes its score. See the [model card](ml.md).

Detailed contracts: [backend decisions](architecture.md), [API](api-design.md), [frontend](frontend.md), [database](database-design.md), [journeys](history-and-journeys.md) and [verification](verification.md). For deployment and current evidence see the [Cycle 6 staging runbook](release-acceptance/cycle-6-staging.md) and [publication audit](cycle-6-source-publication.md).
