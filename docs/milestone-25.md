# Milestone 25 — Mobile, notification and offline reliability

Locally verified November 1, 2026. No real notifications or continuous hosted processing were enabled.

## Implemented / architecture

Mobile controls now provide minimum 44 px targets, and generated/manual journey flows preserve permission-denial and no-location fallback. Offline shell v4 adds connection state, storage usage, a 24-hour age reminder, route endpoints and a bounded 100-vertex display. Full generated geometry remains stored losslessly as polyline6; redundant assessment geometry is stored as an exact range of the saved route and reconstructed on read. Legacy copies remain readable. Corrupt compressed geometry is rejected. Shared position data is stripped at the storage layer, not merely hidden by the viewer.

The five-copy, 1 MiB and seven-day expiry limits remain explicit. Oversized copies fail without evicting unrelated journeys. No tiles, API responses or confidential credentials are cached. Browser-profile access, session-expiry visibility and logout deletion limitations remain explained; no encryption benefit is claimed. Saved assessments may expose route/progress context even though the raw shared position is omitted.

V10 adds durable `worker_execution_status`. Journey/notification schedulers record start/completion/outcome; older overlapping runs cannot overwrite a newer run's completion. `GET /api/internal/operations/workers` is protected by operations credentials and returns persisted status after process reconstruction. A RUNNING entry left by an interrupted worker is intentionally visible, not relabeled successful. Underlying due journeys, per-provider checkpoints, unique notices and notification leases remain durable in PostgreSQL. Scans are bounded; per-provider backoff suppresses outage storms. Completed execution describes the worker loop, not successful provider retrieval or notification receipt. Source/queue outcomes remain separate diagnostics.

Pausing, completing or cancelling a journey cancels pending push deliveries transactionally. The dispatcher rechecks ACTIVE status before network dispatch. Already accepted/in-flight sends cannot be recalled. Existing preferences, notice expiry, multiple subscriptions, queue claims, bounded explicit retries and UNCERTAIN outcomes are preserved. Restart recovery never blindly resends an ambiguous leased delivery.

## Verification

Java 21/PostgreSQL: **197 passed**, zero failed, four skipped (three live checks and the separately gated fresh-database migration test). New cases cover pause cancellation, reconstructed-dispatcher lease recovery, multiple-device expiry, durable worker status and protection against an earlier execution overwriting a later one. Existing simultaneous dispatcher claims, subscription ownership/replacement/removal, preferences and provider failure tests continue to pass.

Frontend lint, production build and **25 unit/service tests** passed. **26 Chromium browser tests** passed, including desktop/mobile generated journeys, permission denial, notifications, offline disconnected navigation/reload, storage removal, safe text rendering and expiry. The shell cache was inspected: only the five intended reader assets were cached. No real cross-device receipt was exercised; device-specific Web Push acceptance remains pending.

## Limitations and next milestone

The sleeping free demo is still unsuitable for dependable continuous processing. Worker reconstruction tests establish persisted state/recovery behavior, not a production uptime or delivery guarantee. There is no new independent worker service, distributed provider budget, live alerting service or physical mobile-device certification. A durable always-on deployment, retention policy and real delivery matrix require separate operational acceptance.

Next: Milestone 26 local container/recovery/load rehearsal, CI configuration, B2B scopes and consolidated release readiness with explicit blockers.
