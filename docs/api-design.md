V2 additive generated-journey/progress/history/worker APIs and B2B operation scopes are inventoried in [the consolidated report](custerra-v2-report.md).

# API contract

Base path: `/api/v1`. Responses are JSON. Public hazard, risk, weather and planning reads need no authentication. Journeys, history snapshots and notifications require an authenticated owner. All unsafe methods require a CSRF token.

## GET /api/v1/health

HTTP 200:

```json
{"status":"UP","service":"Custerra API"}
```

This is liveness only, not a hazard assessment or readiness check.

## MVC errors

Example HTTP 404:

```json
{
  "timestamp": "2026-09-07T00:00:00Z",
  "status": 404,
  "error": "Not Found",
  "message": "Not Found",
  "path": "/api/v1/unknown",
  "validationErrors": []
}
```

Request-body validation failures return 400, `message: "Request validation failed"` and `validationErrors` entries with `field` and `message`. Malformed JSON, missing parameters, invalid parameter types and method-constraint violations return 400 without reflecting submitted values. Unsupported methods return 405 with the `Allow` header. Unexpected exceptions return 500 with a generic message.

This contract applies to exceptions processed by Spring MVC. Requests rejected earlier by the HTTP server or CORS processor may use that component's response format. Client code must check status and content type before parsing JSON.

## GET /api/v1/hazards

Returns stored events; this does not query a live provider or imply events are active.

| Parameter | Default | Validation |
| --- | --- | --- |
| `page` | `0` | Integer, 0–10,000 |
| `size` | `20` | Integer, 1–100 |
| `hazardType` | All types | Optional exact enum name |
| `severity` | All severities | Optional exact enum name |

Filters combine with AND. Order is `startedAt DESC, id DESC`. Invalid nonempty enum values, invalid integers and out-of-range pagination return 400. An omitted or empty optional filter is unfiltered. These are offset pages, not a consistent snapshot during concurrent ingestion.

```sh
curl 'http://localhost:8080/api/v1/hazards?hazardType=EARTHQUAKE&severity=HIGH&page=0&size=20'
```

HTTP 200 on a new database:

```json
{"items":[],"page":0,"size":20,"totalElements":0,"totalPages":0}
```

Each item has the fields below. `totalElements` and `totalPages` describe the filtered query. A page beyond the available results has an empty `items` list. Empty results mean no matching stored records, not an absence of hazards or proof of safety. Live nearby observations use a separate endpoint and are not stored by this read operation.

## GET /api/v1/hazards/{id}

Takes the internal UUID, not a provider event identifier. HTTP 200 returns one HazardEventResponse; malformed UUID returns 400 and missing UUID returns 404 using the common error contract.

| Field | Meaning |
| --- | --- |
| `id` | Internal UUID |
| `externalId`, `source` | Provider-scoped identity; unique pair |
| `hazardType` | EARTHQUAKE, FLOOD, LANDSLIDE, WILDFIRE, TSUNAMI, CYCLONE, HURRICANE, TYPHOON, TORNADO, VOLCANIC_ERUPTION, SEVERE_WEATHER |
| `title`, `description` | Source description; description may be null |
| `severity` | UNKNOWN, INFO, LOW, MODERATE, HIGH, CRITICAL; not location risk |
| `informationType` | OBSERVED_EVENT, ADVISORY, OFFICIAL_WARNING, MODELED_RISK, EXPERIMENTAL_PREDICTION |
| `latitude`, `longitude` | Point coordinates in degrees, [-90,90] and [-180,180] |
| `affectedRadiusKm` | Optional approximate extent in km; null means unknown |
| `startedAt`, `endedAt` | ISO-8601 timestamps; endedAt may be null and must not precede startedAt |
| `observedAt` | ISO-8601 timestamp when the record was observed by ingestion; distinct from event onset |
| `sourceUrl` | HTTP(S) source evidence link; clients must render external text safely |
| `confidence` | UNKNOWN, LOW, MEDIUM, HIGH; not a numerical probability |

Stored events are observations or source assessments, not Custerra emergency instructions. Null end time does not indicate that an event is still active. An observed earthquake must not be presented as an ongoing official warning.

There are no hazard write or active-warning APIs in this milestone. Test-only routes and synthetic fixtures are absent from the production JAR.


## GET /api/v1/hazards/nearby

Live, on-demand query through the selected USGS, FIRMS and GDACS adapters (Milestone 12). This route takes precedence over the stored UUID lookup. No database writes occur and no internal UUID is assigned: nearby results use `source` + `externalId`, not a stored `/hazards/{id}` link.

| Parameter | Default | Bounds |
| --- | --- | --- |
| `latitude` | Required | Finite degrees, -90 to 90 |
| `longitude` | Required | Finite degrees, -180 to 180 |
| `radiusKm` | 100 | Finite km, 1 to 1,000 |
| `days` | 7 | Integer lookback, 1 to 30 |
| `provider` | All connected sources | USGS, FIRMS, GDACS |
| `hazardType` | All supported types | HazardType enum; unsupported coverage stays UNKNOWN |

Invalid or missing required values return 400 using the common error structure. The server fixes the UTC interval once per request. The result contains:

- `query`: latitude, longitude, radiusKm, `from` and `to` (UTC timestamps).
- `fetchedAt`: completion timestamp for this query.
- `items`: objects containing `event` and `distanceKm`, sorted nearest first.
- `truncated`: true when any selected provider reaches its event bound; per-source limits and limitations are documented below. Truncated responses need not contain all nearest events.
- `sources`: provider ID, attribution, documentation URL, licensing URL and refresh policy.
- `coverage`: human-readable coverage limitation.

Each `event` is provider-neutral and contains externalId, hazardType, title, severity, informationType, latitude, longitude, affectedRadiusKm, startedAt, endedAt, source, sourceUrl, observedAt, sourceUpdatedAt, confidence, measurements, retrievedAt and attributes. USGS measurements include depthKm and magnitude when available. `observedAt` is event observation time; `retrievedAt` is retrieval time; `sourceUpdatedAt` is the source revision timestamp. For USGS, severity/confidence are UNKNOWN; affected radius/end time are null because the adapter does not establish those values. Missing magnitude is omitted from measurements.

HTTP 200 includes explicit per-source and aggregate coverage. An empty list may mean no matching retrieved events, unsupported coverage, or source unavailability: inspect coverageStatus and providerStatuses. It never establishes safety. Nearby provider errors are isolated in those statuses; the separate earthquake risk, route and history APIs retain 502/504 failures.

Nearby uses spherical surface distance (mean Earth radius 6371.0088 km), not depth-adjusted distance, travel distance or impact radius. The application rechecks distances and timestamps after normalization. Small discrepancies at the boundary can arise from provider distance conventions. USGS non-earthquake records are excluded by its mapper; other adapters supply their supported families. The API provides observations and advisories, not Custerra emergency orders or predictions.


## GET /api/v1/risk/location

Accepts the same latitude, longitude, radiusKm and days parameters and bounds as nearby. Retrieves one live observation snapshot and evaluates versioned, deterministic strategies. Provider errors remain 502/504; input errors remain 400. No writes or additional provider fetches are performed during scoring.

The response contains:

- `modelVersion`: `location-risk-v1-experimental`; `informationType`: `MODELED_RISK`.
- `query` and `assessedAt`: evidence scope and snapshot completion time.
- `overallRisk`, `score`, `confidence`: currently UNKNOWN, null, UNKNOWN, because all-hazard risk cannot be established.
- `explanation`: why overall risk is unavailable.
- `hazards`: eleven hazard entries. Each includes hazardType, scope, modelVersion, riskLevel, score, confidence, explanation, factors and limitations.
- `dataSources`: attribution and source metadata from the query.
- `sourceResultsTruncated`: whether the upstream result cap was reached.
- `limitations` and `safetyNotice`: missing evidence and safety constraints.

Earthquake scope is `RECENT_EARTHQUAKE_ACTIVITY`; its strategy version is `earthquake-activity-v1-experimental`. Its optional 0–100 score describes recent observed activity and is not a probability, forecast, official warning or travel-safety determination. Each factor carries its source event reference and numeric calculation inputs. Unsupported hazards have scope NOT_ASSESSED, null score/modelVersion, UNKNOWN risk/confidence and explicit unknown geographical relevance.

Empty/truncated evidence or unusable magnitudes withhold the earthquake aggregate score while retaining any available factors. Clients must render null as unknown, never coerce it to zero or a green safe state. LOW earthquake activity must be displayed with its scope and LOW confidence, alongside the overall UNKNOWN status. See [model rules and worked example](risk-model.md).


## GET /api/v1/weather/location

Required `latitude` (−90 to 90) and `longitude` (−180 to 180) must be finite. Radius and historical lookback are not weather inputs. Fetches current modeled conditions from Open-Meteo once, without persistence or risk scoring.

| Field | Meaning |
| --- | --- |
| `query` | Requested latitude and longitude |
| `gridLatitude`, `gridLongitude` | Provider model grid coordinates, which can differ from the selection |
| `informationType` | `MODELED_WEATHER` |
| `validAt`, `fetchedAt` | Model validity and API retrieval timestamps, ISO-8601 UTC |
| `intervalSeconds` | Provider aggregation interval; rain/precipitation apply to the preceding interval |
| `temperatureC` | Nullable temperature at 2 m, degrees Celsius |
| `rainMm`, `precipitationMm` | Nullable rain and total precipitation, millimeters |
| `windSpeedKmh` | Nullable wind speed at 10 m, kilometers/hour |
| `partial` | At least one of the four measurements is missing |
| `stale` | Validity is more than two hours before retrieval; an application freshness convention |
| `source`, `license`, `limitations` | Attribution, documentation/terms links, refresh description, CC BY 4.0 and interpretation limits |

Provider epoch seconds are converted to UTC instants. The adapter validates explicit units, grid coordinates, UTC offset and a 1–3,600 second interval. Invalid numbers, negative rain/precipitation/wind, or validity more than 15 minutes in the future fail normalization. Null measurements are preserved, never converted to zero. All-null measurements produce a partial response with unavailable values.

Invalid query inputs return 400. Upstream HTTP errors, malformed/oversized data or invalid units return 502; provider timeouts return 504 through the common error contract. Weather is model output, not a station observation, official warning, or flood/landslide prediction. Weather availability does not change the experimental earthquake indicator or overall UNKNOWN risk.


## Milestones 8–10 APIs

Historical snapshot creation/retrieval, route assessment and saved-journey lifecycle/check/notice APIs are documented with bodies, bounds and error semantics in [history-and-journeys.md](history-and-journeys.md). These introduce JSON POST/PATCH/DELETE operations. Stateless provider requests retain 502/504; a saved journey check records provider failures in `lastError` and returns the updated journey.

## Milestone 12: nearby multi-hazard evidence

`GET /api/v1/hazards/nearby` keeps latitude, longitude, radiusKm (1–1000) and days (1–30, default 7). It now queries USGS, FIRMS and GDACS by default, optionally filtered by `provider=USGS|FIRMS|GDACS` and/or a valid `hazardType` enum value. Unknown provider/type names return the centralized 400 error. Valid hazard types without a connected source return `coverageStatus=UNKNOWN` and no source claims.

Existing response fields remain. Added fields:

- `coverageStatus`: COMPLETE, PARTIAL, TRUNCATED, UNAVAILABLE or UNKNOWN for the **selected source query**, not real-world completeness.
- `providerStatuses[]`: provider, coverageStatus, retrievedAt (null on failure), limitations.
- Event `retrievedAt` and `attributes`: acquisition context and source metadata. USGS `observedAt` now correctly uses the event time; retrieval is explicit. Previously serialized records without these additive fields still deserialize.

Partial and even total provider failures return a structured HTTP 200 nearby response with explicit source status, rather than discarding successful evidence. This is a deliberate evolution of the former all-or-nothing nearby failure behavior. Do not infer success from HTTP status alone. All failures aggregate to UNAVAILABLE; a mixture of success and failure/incomplete sources is PARTIAL. A bounded source sets `truncated` independently, even when aggregate status is PARTIAL. Per-provider COMPLETE only means the selected query was returned without detected omission. The recent GDACS feed remains PARTIAL. Empty arrays, UNKNOWN and UNAVAILABLE never mean safety.

Identity is `(source, externalId)`; revisions prefer later `sourceUpdatedAt`, and providers remain distinct even at identical coordinates/times. FIRMS row identities are deterministic surrogates, not fire incident IDs. Nearby events remain on-demand and unpersisted. No global deduplication or incident grouping is claimed.

Examples:

```sh
curl 'http://localhost:8080/api/v1/hazards/nearby?latitude=32.24&longitude=77.19&radiusKm=100&days=7'
curl 'http://localhost:8080/api/v1/hazards/nearby?latitude=32.24&longitude=77.19&provider=FIRMS&hazardType=WILDFIRE&days=1'
curl 'http://localhost:8080/api/v1/hazards/nearby?latitude=32.24&longitude=77.19&provider=GDACS&hazardType=FLOOD'
```

Location scoring, supplied-route assessment, history and existing journey monitoring remain USGS-only through an explicit earthquake query path. USGS errors still produce 502/504 for those consumers; failed checks cannot silently advance their successful checkpoint. Multi-hazard risk and journey monitoring are separate later milestones.

## Milestone 13: places and generated routes

- `GET /api/v1/geocoding/search?q=Delhi`: 2–120 non-control characters, up to five `{id,name,region,country,location:{latitude,longitude}}` candidates plus source and retrievedAt. Empty results are valid. A short per-process provider throttle returns 429; repeated cached queries retain their original retrieval timestamp.
- `POST /api/v1/routes/plan`: body `{origin:{latitude,longitude},destination:{latitude,longitude},mode:"DRIVING",corridorKm:25,days:7,minMagnitude:4}`. Coordinate/filter limits match the supplied-route API. No implicit default travel mode; unsupported modes return 400. The response includes full `geometry` (polyline6), `geometryPrecision:6`, provider distanceKm/durationSeconds, bounds, segmentCount, source/retrievedAt, limitations, and a compact exposure assessment. Match segment indices refer to the decoded geometry. Full geometry is not persisted by this endpoint. Manual `POST /routes/assessment` remains unchanged.
- Route-not-found, provider distance over 900 km or snapping over 5 km returns 422. Rate limit returns 429. Provider transport/parse failures return 502/504. If route retrieval succeeds but USGS hazard retrieval fails, the route response is preserved with `assessment:null` and `assessmentError:HAZARD_PROVIDER_TIMEOUT|HAZARD_PROVIDER_UNAVAILABLE`. This must never be rendered as zero exposure.

The existing segment-distance evaluator consumes every decoded provider point (up to 20,000), rather than reducing a curved route to manual waypoints. Empty matches are phrased as absence in currently retrieved monitored earthquake evidence under the requested filters, never “safe”. Truncation and overall UNKNOWN remain explicit. Generated-route saving/monitoring is not yet connected; existing manual saved journeys continue to work.

## Milestone 14: multi-hazard assessment

`GET /api/v1/risk/multi-hazard` accepts the same coordinate/radius/days inputs as `/risk/location`. The older endpoint remains supported. The new response keeps familiar hazard results and adds `dominantHazards`, `assessedHazardCount` (scorable categories), `unassessedHazardCount`, per-provider coverage/status and `weatherStatus`. Hazard results add normalized `evidence` and `environmentalContext`; existing fields remain compatible. Provider failures are represented by coverage/UNKNOWN rather than converting them to LOW. Overall score remains null pending a calibrated aggregation. See risk-model.md for exact scope and thresholds.

### Multi-hazard journey monitoring (Milestone 15)

Journey checks now return `route-proximity-v2-multi-hazard` assessments with `coverageStatus` and `providerStatuses`. The journey adds `providerCheckpoints: [{ provider, lastSuccessfulCheck }]`; notice payloads add `stateVersion` and distinguish new, updated, returned and no-longer-matching evidence. Existing routes/assessment stays USGS-specific. Full semantics and migration compatibility are documented in [history and journeys](history-and-journeys.md).

## Milestone 16: authentication and ownership

See [session endpoints and ownership contract](authentication.md). Registration/login/logout/CSRF/current-user endpoints are under `/api/v1/auth`. Private resource requests return 401 without a session and 404 for another owner’s ID. API clients must retain session cookies and obtain CSRF tokens before writes; this is an intentional security requirement added to earlier write APIs.

## Milestone 17 notifications

`/api/v1/notifications` exposes the owned inbox, individual evidence, read state, preferences and browser subscription management. Every mutation requires CSRF. Delivery states distinguish push-service acceptance from uncertain outcomes; there is no device-delivery receipt. See the [notification API and setup](notifications.md#api) for endpoints and payloads.

## Milestone 20 external API

The separate bearer-only `/api/v1/b2b` namespace exposes USGS nearby evidence, the existing experimental earthquake indicator and supplied-route exposure. Account sessions manage clients under `/api/v1/developer`; those endpoints retain CSRF and owner checks. See [B2B authentication, quotas and examples](b2b-api.md) and [OpenAPI](b2b-openapi.yaml). Personal journey/history resources are not accessible through API keys.

## V3 source intelligence (local candidate, 4 November 2026)

These additive APIs preserve the older point-observation contracts. New source records use their own schema, with original classifications and optional GeoJSON geometry. They do not change overall risk from UNKNOWN.

| Endpoint | Contract and limits |
| --- | --- |
| `GET /intelligence/nearby` | Latitude/longitude, radius 1–1,000 km, days 1–30. Source-geometry intersection/distance. U.S. NWS active coverage. Published zone boundaries can be used when installed; area-text-only products without a corresponding polygon remain unassessed. EONET geometry is approximate context. |
| `GET /intelligence/timeline` | At most 700 available-feed records. U.S. NWS active snapshot; EONET one 30-day page of at most 200 events. This is not a complete global archive. |
| `GET /intelligence/wildfire-perimeters` | Public NIFC WFIGS snapshot with up to 100 validated wildfire polygons. Returns separate mapping, source update and retrieval dates, explicit coverage, source-body digests, rejection categories and counts of repaired or finer-source rows. Prescribed fires are excluded. |
| `POST /intelligence/wildfire-perimeters/route` | Public route evidence read with CSRF. Accepts one `geometry` polyline6 or `points` array of up to 20,000 vertices, up to 900 km. Returns up to 30 matching incident records with the original intersecting segment indices and approximate length within each perimeter. The national provider request contains no route coordinates. |
| `GET /intelligence/warnings/california` | Public, `no-store` bulletin with up to 30 current, timed NWS notices ordered by source severity and issue time. Returns source, retrieval time, original instructions and descriptive coverage. An unavailable feed returns `UNAVAILABLE` and an empty list. |
| `POST /intelligence/route` | Exactly one of full `geometry` (polyline6) or `points` (2–20,000). Route 0.001–900 km; at most 60 candidate geometries and 8 million coordinate-work units. Returns original segment indices, nullable intersection/length, method and explicit truncation. |
| `POST /intelligence/compare` | Two or three named destinations, identical radius/day filters. Separate USGS observations and source-geometry evidence; no safety ranking. |
| `GET /intelligence/elevation` | Valid latitude/longitude. Open-Meteo/Copernicus GLO-90 elevation, source, time and limitations. One request/second process throttle; exact-location cache up to 24 hours/200 entries. Context is not susceptibility. |
| `POST /intelligence/explain` | `{source,id}` must identify retrieved server evidence. Deterministic source summary with references. No LLM or user-provided forecast. |
| `POST /routes/alternatives` | Existing route-plan request. One provider request, up to three distinct complete geometries; provider can return one. Separate evidence timestamps and failures. No safer-route recommendation. |
| `GET/POST /locations` | Authenticated private list/create, at most 20 locations. Name, coordinates, radius and days are required. Monitoring starts off. |
| `GET/DELETE /locations/{id}` | Owner-only; foreign IDs return 404. Delete cascades check history. |
| `PATCH /locations/{id}/monitoring` | Required boolean `enabled`; explicit per-location opt-in. Does not turn on the server scheduler. |
| `POST /locations/{id}/check`, `GET /locations/{id}/history` | Manual source check; at most 30 retained checks, independent source baselines and NEW/UPDATED changes. Failed/partial sources cannot establish disappearance. Baselines retain at most 1,000 identities/source. In-app history and optional eligible place notifications. |
| `GET /locations/configuration` | Actual scheduler state and supported in-app history channel. Optional scheduler: ten due locations per cycle, ten-minute eligibility, globally disabled by default. |
| `GET/POST /journeys/{id}/areas` | Owner-only saved source-area assessment. Active journeys use recent reliable progress, otherwise full route. Remaps to original segment indices. Complete source failure retains earlier evidence/time with an error and new attempt time. |

All paths above are relative to `/api/v1`. Unsafe methods retain CSRF checks. Public intelligence reads retain process-local throttling. Source text is rendered as text. HTTPS source URLs are checked and upstream URLs are fixed. NWS and EONET snapshots use a 60-second cache, exponential retry delays capped at 15 minutes, and a 2 MB base response limit, extended to 12 MB for the U.S. national NWS snapshot. Source fetches exclude user coordinates. Source classifications are preserved. Explicit NWS update and cancellation references can change the status of earlier records from the same authority when both records are present.

| Account API | Contract |
| --- | --- |
| `GET /history/earthquakes?page=0` | Up to 20 owned summaries with query, count, truncation and retrieval time plus `hasNext`. Pages from 0–1,000. Existing snapshot reads by ID remain available. |
| `PATCH /locations/{id}` | CSRF-protected update of name, radius, lookback and per-place inbox filters. An empty hazard list accepts all alert types. A radius or lookback change resets the matching baseline. |
| `GET /notifications?includePlaces=true` | Returns journey notices and owned saved-place notices. The default result continues to contain journey notices only. Place alerts have a `locationNotice` with original source severity, issue time and expiry. |

Geometry uses JTS 1.20.0 for bounded planar topology with longitude unwrapping and spherical lengths. Polygon holes, boundaries and date-line crossings are supported; polar geometry beyond ±85° and work-limit cases are unassessed. Geometry intersection is not actual impact, a verified flood perimeter or a road closure. No down migrations were added. V12 adds private saved locations/checks; V13 adds saved journey-area evidence.

### November 18 audit additions

- `POST /api/v1/intelligence/compare` accepts an optional `history` object with `from`, `to` and `minMagnitude`. The past UTC window includes `from` and excludes `to`, spans 1–3,660 days, and starts in 1900 or later. The comparison applies its existing radius and one shared historical window to every requested destination. It preserves per-destination USGS retrieval and coverage. A truncated count is a lower bound and has no annual frequency. An unavailable result has null count and frequency. The opt-in history lookup creates no saved snapshot. Requests without `history` retain their preceding response shape.
- `GET /api/v1/intelligence/rainfall?latitude=…&longitude=…` returns seven UTC daily modeled rainfall totals from Open-Meteo/ECMWF ERA5, ending eight UTC days before retrieval. It includes model-grid coordinates, source and retrieval timestamp. A missing day is null, and any missing day withholds the window total. Malformed units, dates or data fail the request. The endpoint uses a bounded 12-hour in-process cache, a one-request start per second budget and one in-flight request. This evidence provides delayed rainfall context.
- `GET /api/v1/intelligence/elevation?latitude=…&longitude=…&includeSlope=true` optionally reports a central-difference slope from four Copernicus GLO-90 samples 225 m from the point, using a single provider request. Unusable neighbor samples and high latitudes withhold slope while preserving valid center elevation. The stencil describes broad modeled relief. The source resolution and service terms are returned with the result.
- Linked source revisions remain based on explicit references from the same authority. Map trails connect reported positions as contextual display. The route intersection engine continues using supplied source geometry.

### November 19 road-closure check

`POST /api/v1/intelligence/road-closures` accepts one polyline6 `geometry` or `points` array, using the existing 2–20,000-point and 0.001–900 km route limits. This is an on-demand read for Route Planning and Saved Journeys. The backend fetches a fixed Caltrans District 4 JSON URL with a five-minute cache, a one-minute retry window and a bounded payload. It does not send the trip coordinates to Caltrans or store the result. Routes outside a conservative Bay Area envelope skip the upstream request.

The endpoint displays reported closure start or end points up to 500 m from an original route segment. It retains source road, facility, direction, reported closure type, start status, schedule, and source/retrieval times. A started closure requires the source start flag. Ended and canceled revisions are excluded. A source snapshot older than 30 minutes suppresses matching and reports `STALE`. Missing source data reports `UNAVAILABLE`. The check returns at most 30 results and explicitly flags work/item truncation. It does not establish that a route uses the reported road, direction or ramp or that unlisted roads are clear. The Caltrans portal publishes the data for applications and states its update schedule. [Feed](https://cwwp2.dot.ca.gov/lane-closure.html) · [Field definitions](https://cwwp2.dot.ca.gov/documentation/lcs/lcs-field-description.html).

## Expansion continuation

All paths are relative to `/api/v1`.

| Path | Contract |
| --- | --- |
| `GET /intelligence/warnings/nws/{area}` | Bounded active bulletin for a valid U.S. state or served territory code. The California alias remains available. National active products supply the main intelligence feed. A regional read can report unavailable during a source outage or local provider backoff. |
| `GET /intelligence/warnings/india` | NDMA SACHET CAP bulletin, unavailable until `SACHET_REPUBLICATION_APPROVED` is enabled. Preserves the original warning text and source time. A 304 reuses its corresponding cached source data rather than inserting a duplicate. |
| `GET /intelligence/emergency/facilities` | Public fixed-category USGS or FEMA directory lookup. User-selected location is represented by 0.1-degree cells. USGS points are inventory records. Current shelter availability is time-sensitive and displayed only while fresh. |
| `GET /intelligence/exposure/facilities?alertId=…&category=HOSPITAL` | Public lookup of USGS inventory points covered by a current NWS source polygon. Categories include hospital, fire/EMS and police. A missing warning, unsupported boundary or unavailable inventory returns no count. A limited inventory returns a partial count. |
| `GET /history/events?from=YYYY-MM-DD&through=YYYY-MM-DD` | Session-authenticated, inclusive UTC date window of up to 90 days. Returns bounded EONET evidence and overlapping NWS history from approximately the last seven days, with per-source coverage. Public-source snapshot cache is bracketed by date window and has a bounded record count. |
| `POST /intelligence/cascades` | CSRF-protected retrieval of source-backed mechanisms for a known server report. Results may include bounded source reports with overlapping times and geometry. This API has no connection to emergency alert generation. |
| `GET /intelligence/climate?latitude=…&longitude=…` | On-demand, no-store ERA5 climatology at a 0.25-degree grid cell for UTC 1991–2020. Returns annual summaries, monthly normals, descriptive trends and missing-day counts. Off by default. Where authorized, `CUSTERRA_CLIMATE_ARCHIVE_ENABLED=true` enables the fixed Open-Meteo endpoint under a per-instance daily request budget and a bounded 30-day cache. |

See the [NWS warning-zone guide](nws-zone-boundaries.md) for configuration and match semantics, and [place notifications](notifications.md) for quiet hours and delivery policy.

The wildfire snapshot requests EPSG:4326, using the GeoJSON longitude/latitude order. The first query uses `maxAllowableOffset=0.0002` degrees. At most 16 rejected provider IDs can receive one follow-up at `0.000025` degrees. Finer geometry is used only when the revision's published properties match and topology validates. Normalization removes exact backtracks or collinear rings only if the repaired surface is valid, nonempty and its planar area stays within a relative tolerance of `1e-9`. Each perimeter retains the digest of the chosen source geometry. The snapshot digests cover the original HTTP body bytes. An instance refreshes after five minutes and can retain a `STALE` snapshot for up to one hour after retrieval. The route and maps use the same geometries. Route matching skips work beyond eight million coordinate/route parts. A no-match result is limited to checked perimeters. [NIFC WFIGS source](https://www.arcgis.com/home/item.html?id=d1c32af3212341869b3c810f1a215824) · [ArcGIS query parameters](https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service-layer/)

## Third-cycle workspaces

All account, family, community, and organization subresources require the Spring session. Mutating requests use the existing CSRF token. Private responses are served without browser caching.

| API | Behavior |
| --- | --- |
| `GET /api/v1/auth/account/export` | Streams JSON format version 1 from an account-consistent snapshot. It excludes authentication credentials, reusable keys, and other users' private share content. |
| `DELETE /api/v1/auth/account/location-history`, `POST /api/v1/auth/account/delete` | Clears retained journey positions, place checks and outgoing family location grants. Account deletion requires the current password, discards owned data, and invalidates old account IDs across sessions. Transfer owned organizations first if their data must remain available. |
| `/api/v1/family/contacts` and `/api/v1/family/shares` | Username invitations, acceptance and revocation, separately authorized grants, explicit open and access logging, and acknowledgements. Location grants last at most 60 minutes, with at most one active location per contact and sender. Other grant types last at most 24 hours. Audit history is bounded to 90 days. |
| `/api/v1/community/reports`, `/api/v1/community/moderation`, and `/api/v1/community/observations` | Owner reports and versioned edits, moderator queue, decisions, review history, flags, and a sanitized verified-observation projection. Photos are private re-encoded PNGs. Assign moderation to a reviewed account UUID through `community_moderator`; the application has no self-grant path. |
| `/api/v1/organizations` | Tenant-scoped membership, invitations, ownership transfer, asset inventory and evidence, audit, and export. Existing personal developer plans and scoped API keys retain their current behavior. |
| `GET /api/v1/organizations/{tenant}/developer/clients`, `POST /api/v1/organizations/{tenant}/developer/clients`, `POST …/clients/{id}/rotate`, `DELETE …/clients/{id}`, `GET …/usage` | Workspace owner and administrator access to scoped API keys and tenant-wide usage counters. Personal quotas and tenant quotas use different rows. Management writes require CSRF. Credential creation and rotation return the key once with `Cache-Control: no-store`. |
| `GET /api/v1/intelligence/exposure/population/datasets`, `GET /api/v1/intelligence/exposure/population`, `POST /api/v1/intelligence/exposure/population` | Metadata and bounded center-of-cell WGS84 Polygon or MultiPolygon screening with the optional `dataset` parameter. Supported IDs are `worldpop-npl-2020` (default for existing clients) and `worldpop-btn-2020`. Results report potential population overlap, coverage and masks. |
