# Phase 27.5 — Real provider acceptance

Status: VERIFIED WITH LIMITATIONS for the keyless probes; FIRMS PENDING. Executed November 1, 2026 using candidate Java adapters and public test locations, without a production account/database or real notifications.

| Provider | Actual bounded result | Acceptance limits |
| --- | --- | --- |
| USGS | Tokyo query returned explicit empty COMPLETE result. A second California query parsed **42 observations**, untruncated, with valid normalized coordinates/source/identity/timestamps | Two finite one-day/200 km queries, no retries; real revision/rate-limit/outage behavior not deliberately induced |
| GDACS | Current HTTPS feed downloaded once for diagnosis; the adapter initially rejected all 252 rows because report citations used HTTP. After the focused fix, the identical captured feed parsed **243 advisories**, with **9 unsupported/rejected items**, PARTIAL coverage | Two feed downloads total across initial probe and diagnostic capture; no additional polling for fix validation; feed is recent/selected major events, not comprehensive coverage or official warnings |
| Open-Meteo weather | One Berlin request mapped a current, non-stale, non-partial MODELED_WEATHER response; expected units validated | One snapshot; no severe-weather-warning or travel-safety inference |
| Open-Meteo geocoding | One public Berlin search parsed five candidates with attribution | No global/geographic accuracy certification |
| FOSSGIS/OSRM | One short Berlin driving route parsed **191 vertices**, polyline precision 6, **3.5794 km / 367.4 seconds** | No live traffic, closure, impact-area or safe-route guarantee; one request only |
| FIRMS | No request | No authorized MAP_KEY was supplied/used; fixture-tested adapter remains pending live/nonempty/authentication acceptance |

Evidence: [initial provider probe](evidence/provider-probe.json), [nonempty USGS](evidence/usgs-nonempty.json), [captured GDACS acceptance](evidence/gdacs-live-parse.json). Initial GDACS connectivity is not counted as successful nonempty mapping. The later actual captured-feed regression establishes the corrected result.

The GDACS fix upgrades only legacy HTTP citations to the known GDACS `/report.aspx` endpoint. HTTP is never fetched; evidence links remain HTTPS, with original URL/provenance recorded. Other HTTP paths, foreign hosts, userinfo and explicit ports remain rejected. XML entity/network access remains disabled. Eighteen focused provider-control/normalization/failure-isolation tests passed, including current-feed nonempty mapping. The feed hash is recorded; all re-parsing used that same local copy.

Existing deterministic tests cover USGS/GDACS/FIRMS/weather failures, malformed/oversized data, partial results, exact cache timestamps, timeout/backoff, stale feeds and source-specific checkpoints. Those are simulated failure tests, not deliberate upstream outages/rate-limit abuse. Empty or unavailable coverage is never accepted as proof of no hazards. No live disaster data was altered or fabricated.
