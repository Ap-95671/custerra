# Milestone 23 — Multi-hazard data reliability

Local implementation and fixture acceptance: November 1, 2026. Live FIRMS acceptance remains pending; no credentials were used and no continuous polling was enabled.

## Implemented / architecture

`HazardProviderAccess` adds request-triggered per-provider concurrency limits (USGS 2, FIRMS 1, GDACS 1), exponential failure backoff of 5–60 seconds, bounded snapshot caching (32 entries and 5,000 events maximum), and no stale fallback after expiry/failure. GDACS's global query-independent feed is cached for 60 seconds. Other providers are cached for 15 seconds only for identical query geometry and exact time bounds; moving windows are never silently rounded. There is one upstream attempt per admitted request, with later user/worker requests retrying after backoff. No thread sleeps, periodic provider fetches or broad automatic download was added.

Cached source retrieval times are preserved separately from the response assembly time and a `CACHED_SNAPSHOT` limitation identifies reuse. Consumer provider statuses now distinguish availability, completeness and freshness. Old GDACS publication timestamps remain STALE; stale feeds cannot advance journey baselines or trigger notices. Rate/busy/backoff failures remain visible and do not erase other source results. Existing read/connect limits and no-redirect transport remain. These limits are per process, not distributed provider quotas or whole-request deadline guarantees; weather/geocoding/routing retain their existing controls.

V9 adds `journey_evidence_revision`, a source-scoped, per-journey ledger of material versions, presence state, evidence and recording time. Existing current evidence is imported once at migration time; past revisions are not fabricated. Retrieval-only changes do not append history. Unchanged evidence avoids unnecessary writes; newer provider revision timestamps still update the comparison checkpoint. `GET /api/v1/journeys/{id}/evidence-history?page=0` is owned, paginated to 50 records, and cascades on journey deletion. No global ingestion/catalog or speculative incident-correlation layer was added. Nearby observations remain distinct across sources, even if geographically close.

## Contracts and licensing recheck

Primary documentation was inspected November 1, 2026. Provider URLs/semantics are preserved:

- [USGS catalog](https://earthquake.usgs.gov/fdsnws/event/1/) documents UTC windows, coordinate/radius parameters, limits and revisions; [USGS credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) distinguishes USGS public-domain work from marked third-party material. Summary feeds remain preferable for repeated global displays; Custerra uses bounded spatial requests.
- [FIRMS Area API](https://firms.modaps.eosdis.nasa.gov/api/area/) documents west/south/east/north bounds, 1–5 calendar days, acquisition products and a 5,000-transaction/10-minute MAP_KEY budget. Thermal rows remain observations with detection confidence, not confirmed fire incidents. The NASA data-use page returned HTTP 403 during review; its current complete terms were **not** independently verified. Commercial redistribution approval remains pending.
- [GDACS feeds](https://www.gdacs.org/feed_reference.aspx) describe approximately six-minute updates. [GDACS terms](https://www.gdacs.org/About/termofuse.aspx) explain automated potential-impact estimates, uncertainty and official-authority precedence. The recent feed remains PARTIAL, not an exhaustive catalog. Linked resource rights still require individual review.
- [Open-Meteo terms](https://open-meteo.com/en/terms) retain non-commercial free API restrictions and attribution, with published free limits of fewer than 10,000 daily, 5,000 hourly and 600 minutely calls. Paid/commercial setup is not implemented or authorized.
- [FOSSGIS routing](https://routing.openstreetmap.de/about.html) requires attribution, identification, no heavy use and at most one request per second. Existing single-process routing pacing remains. Shared hosting/multiple replicas need a shared budget or an authorized replacement service.

## Actual hazard coverage

All live sources have variable real-world detection/reporting completeness. No connected source is promoted to an official local-warning channel.

| Category | Connected source/type | Geography/history and gaps | Official-warning integration |
| --- | --- | --- | --- |
| EARTHQUAKE | USGS observation; GDACS advisory | Global catalogs/reporting vary; bounded USGS historical snapshots; recent GDACS feed | None |
| FLOOD | GDACS advisory | Selected globally reported major events, recent feed only; no local inundation model | None |
| LANDSLIDE | None | No connected terrain/rainfall/incident model or history | None |
| WILDFIRE | FIRMS thermal observation; GDACS advisory | One VIIRS product, at most five dates; clouds/overpasses and false thermal sources; recent advisories | None |
| TSUNAMI | GDACS advisory | Recent representative points, no coastal propagation/inundation coverage | None |
| CYCLONE | GDACS TC advisory | Recent major tropical-cyclone reports, no validated traveler-specific impact | None |
| HURRICANE | No separate adapter | TC evidence remains CYCLONE; do not fabricate separate category coverage | None |
| TYPHOON | No separate adapter | Same TC naming limitation; no separate coverage claim | None |
| TORNADO | None | No connected warnings/history | None |
| VOLCANIC_ERUPTION | GDACS advisory | Recent major reports, no ash/airspace/affected-area model | None |
| SEVERE_WEATHER | None as hazard source | Open-Meteo is modeled weather context, not severe-weather alerts | None |

## Verification / external acceptance

Java 21/PostgreSQL: **193 passed**, zero failed, four skipped (three opt-in live checks and fresh-database upgrade). Provider-control tests verify original cache timestamps, expiry, failure backoff/recovery, independent concurrency and configuration/freshness distinctions. Existing fixture adapters, source failures, revision ordering, deduplication and geometry tests pass. Revision history preserves both material versions without retrieval-only duplicates. Stale-feed tests verify no notice or checkpoint advancement. Frontend lint/typecheck and 24 unit tests pass; source freshness display is included in the next browser build.

`FirmsLiveSmokeTests` is opt-in with `CUSTERRA_FIRMS_LIVE_AUTHORIZED=true` plus a privately supplied authorized `FIRMS_MAP_KEY`. It performs one small bounded request, never prints the key, and accepts explicit empty responses without claiming nonempty row validation. Authentication, genuine nonempty rows, real rate limits and service failure behavior still require operator acceptance; fixture cases are not live acceptance. No cross-source incident correlation is claimed because no defensible release rules have been validated.

Next: Milestone 24 reproduces the existing research experiment and adds model/dataset audit, false-positive and calibration evidence, abstention reporting and release gates.
