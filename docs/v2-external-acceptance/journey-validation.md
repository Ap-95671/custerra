# Phase 27.6 — Journey monitoring validation

Status: VERIFIED WITH LIMITATIONS locally/in hosted fixtures; actual deployed end-to-end staging acceptance PENDING.

New `Phase27JourneyAcceptanceTests` executes registration/login, geocoding, driving-route planning, saving all **2,001 vertices**, activation, optional progress, remaining-route assessment, baseline/new evidence, notice deduplication, synthetic dispatch, provider timeout with checkpoint preservation, recovery/revision, pause cancellation, resume deduplication and terminal cancellation through real controllers/security/services and PostgreSQL. It uses MockMvc, synthetic provider boundaries and a mocked push gateway. No synthetic disaster is inserted into the public demo. One focused local run passed after a Mockito restubbing error was corrected; current hosted suite results are recorded separately.

Existing real HTTP session tests verify cookie flags, CSRF and session-ID rotation; browser tests exercise desktop/mobile origin/destination/save/progress/completion with intercepted APIs. Headless UI fixtures and controller persistence tests are distinct from a single complete hosted browser workflow.

Current geometry tests include dense/generated storage, long-route bounds, conservative spatial indexing versus exhaustive matching, curves/dateline/polar/crossings, duplicates/invalid points, inaccurate/off-route/stale/future progress and original segment-index preservation. The offline suite includes a **20,000-vertex** lossless geometry/remaining-assessment round trip. Shared location remains optional, latest-only and expiring, with full-route fallback; no background GPS tracking is introduced.

Concurrency/revision/failure tests preserve owned checkpoints and suppress duplicate/new-scope disappearance notices. Failed/missing source evidence remains explicit. Completing/cancelling prevents reactivation and cancels pending deliveries; in-flight sends cannot be recalled.

Actual hosted staging still needs: independent test account, real place/route source, exact deployed revision, full geometry/save/reload, active worker proof, progress consent/fallback, controlled source-change replay confined to staging, notice/queue observation, restart and ownership checks. Workers and real dispatch remain disabled on the existing live demo.

Final hosted suite: 207 discovered / 204 passed / three opt-in live checks skipped; the new Phase27JourneyAcceptanceTests passed. Frontend 27 unit and 26 browser tests passed. These counts do not convert controlled synthetic workflow evidence into deployed end-to-end acceptance.
