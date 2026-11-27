# Milestone 22 — End-to-end journey intelligence

Implemented and locally verified November 1, 2026. No live deployment or automatic provider polling was enabled.

## Implemented and architecture

Generated driving geometry can now be saved directly from route planning, then started, paused, completed or cancelled. Manual waypoint creation retains its original API and PAUSED default. Generated journeys start PLANNED. V8 adds compact polyline6 storage, version 1 metadata, origin/destination labels and a single expiring progress record. V1–V7 are unchanged; existing states are preserved. Terminal journeys cannot be reactivated.

New owned APIs: `POST /api/v1/journeys/generated`, `PUT /api/v1/journeys/{id}/progress`, and `DELETE /api/v1/journeys/{id}/progress`. Existing PATCH status accepts COMPLETED/CANCELLED. Consumer mutations remain CSRF-protected. Responses add nullable `generatedGeometry` and `progress`; manual request geometry is still limited to 20 points. Stored/generated response geometry supports up to 20,000 vertices.

The original encoded geometry is preserved without simplification or truncation. Parameters are stored separately from its decoded vertices, which are reconstructed for analysis/response. Bounds remain 200,000 encoded characters, 20,000 vertices and 0.001–900 km. A spherical segment-block index uses path length as a conservative radius around each block's initial point. It prunes only blocks that cannot contain a nearer segment. All retained candidate segments use the existing great-circle distance calculation; no extra geometric approximation is introduced. Provider polyline precision, spherical Earth approximation and source road accuracy still limit interpretation. This is a bounded in-memory spatial index, not a PostGIS ingestion/indexing system.

Progress accepts one explicit manual position or a foreground browser reading after a user action and browser permission. It rejects impossible/nonfinite coordinates, malformed accuracy, timestamps more than 60 seconds ahead or 24 hours old, and non-increasing updates. The earliest plausible segment is selected at loops/crossings; the entire matched segment remains in scope. Accuracy worse than 100 m, route distance over 500 m, or age beyond five minutes falls back to full-route monitoring. A tiny terminal suffix also falls back to full geometry. Progress is a conservative estimate, not turn-by-turn navigation.

Remaining-route checks preserve original segment indices in evidence. Narrowing scope does not classify passed observations as disappeared or re-notify them when full-route fallback resumes. Existing transactional row locks and notice uniqueness remain in force. The UI shows scheduler enablement, last complete/source checks, coverage limitations, notices, saved geometry and progress freshness on desktop/mobile.

## Privacy, security and limitations

Only the latest position is retained; no movement-history table exists. Pause, completion, cancellation and explicit clearing remove it immediately. Records older than 24 hours are hidden from consumers; hourly maintenance removes them while the app runs, beginning one minute after startup. A sleeping host delays physical cleanup. Offline saves omit the shared coordinate record; saved assessment scope/route geometry remains private data visible within the browser profile. Existing offline byte limits can reject very large copies explicitly.

Saved generated geometry is submitted by the authenticated client and validated structurally; it is not a signed guarantee of OSRM origin, road accessibility, or safe navigation. Driving is the only currently supported provider travel mode. No background GPS, automatic safer-route selection, affected-area polygons or live continuous worker deployment is claimed. Full-response lists remain bounded to 50 journeys but may be large for high-resolution geometry; load review remains Milestone 26 work.

## Verification

- Java 21/PostgreSQL verification: **188 passed**, zero failed, three skipped (two live checks and the separately gated fresh-database upgrade drill). New tests cover 201-vertex persistence, lifecycle, progress expiry, stale fallback, remaining geometry, source-state deduplication, CSRF and cross-user ownership.
- Index distances match exhaustive calculation within 1e-9 km across 300 deterministic queries, including dateline and polar routes. Progress tests cover loop ambiguity, inaccurate/off-route/stale readings, future timestamps and invalid coordinates. Existing concurrency/manual journey tests continue to pass.
- Frontend lint, TypeScript, 24 unit/service tests and production build passed. **26 browser tests passed**, including generated route saving, permission denial without sending coordinates, explicit manual position, clearing and completion at 1280 px and 390 px widths.
- V8 was applied to the isolated V7 test database; existing backend integration tests and migration checks passed. No live migration, FIRMS call or real notification performed.

## Next milestone

Milestone 23 strengthens provider request control, freshness, revisions and coverage documentation, with FIRMS live acceptance remaining dependent on an explicitly authorized MAP_KEY.
