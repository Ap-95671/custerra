# Privacy review and unresolved controls

Internal source review, November 1, 2026. Not an external privacy assessment or legal approval.

| Data | Current behavior | Limitation / release requirement |
| --- | --- | --- |
| Place searches and route coordinates | Sent to configured geocoder/router to obtain results | Explain third-party disclosure and provider logs; do not describe as private on-device routing |
| Saved journeys/history | Account-owned PostgreSQL records with explicit deletion operations | No complete account-level erasure/export workflow or agreed default retention policy |
| Optional progress | Opt-in, latest-only; stale after 5 minutes for route narrowing; expires after 24h | Hourly cleanup runs only while host is awake; physical deletion can lag; snapshots/backups can retain prior values |
| Offline journeys | Explicit copy in unencrypted browser storage; expiry up to 7 days; raw shared position excluded | Route/evidence still reveal travel plans. Shared browser profiles/OS access can read copies; expiry is not cryptographic erasure |
| Push subscriptions | Owned endpoint/key material; logout/account switch revocation/expiry and queue lifecycle tests | Push provider/browser sees metadata; no general retention program for subscription/attempt records |
| Notifications | Queue/provider-accepted/displayed are separate stages; payloads can be shown on lock screen | Confirm consent and minimum visible content on actual devices; no fake emergency messages |
| API credentials/usage | Key hash stored, operation/status/duration accounting; no raw coordinates in usage record | Define expiry/pruning/access for key metadata and usage audit records |
| Sessions | HttpOnly, SameSite, secure in production profile; in-memory server sessions | Process replacement can require sign-in; deployed proxy/cookie behavior unverified |
| Logs/analytics | Sanitized application errors and aggregate diagnostics reviewed; no new analytics added | Render/provider/browser/network logs were not audited for retention or sensitive identifiers |
| Backups | Existing tooling supports authenticated encryption/private modes | No independently stored live encrypted backup or custodial access/retention verified; user deferred live export |

## Decisions still required

- Define retention by record type, lawful use/consent, operator access, incident response and user deletion/export procedures with a qualified reviewer.
- Document third-party location/route disclosure before commercial use; review hosting regions and vendor agreements for intended users/jurisdictions.
- Verify erase/revoke propagation, browser offline cleanup, pending-delivery cancellation and backup expiry in an approved synthetic staging drill.
- Protect backup recovery keys separately from encrypted archives; agree authorized destination and reviewer access before any live export.

The current interface supports account-owned deletion of individual saved material; it does **not** constitute a complete account erasure capability. This limitation must remain visible in release decisions. No live private user record was read, exported, copied to staging or added to evidence during this work.

## V3 local data-flow addendum — 4 November 2026

Saved locations add owner-scoped names, coordinates, radius/lookback, explicit monitoring preference and source-check history in PostgreSQL. Saving starts with monitoring off. The server scheduler is independently disabled by default. Individual deletion cascades checks; the application still has no complete account-level erasure/export or agreed long-term retention program. History is bounded to 30 checks/location and baselines to 1,000 source identities; the latest saved journey-area assessment remains until replacement or journey deletion.

NWS/EONET snapshot URLs do not contain user coordinates. Comparison queries use selected coordinates for USGS; terrain queries send coordinates to Open-Meteo. Normal application/API/provider access logs can reveal request coordinates and require separate hosted retention review. No new analytics service or LLM processing was introduced.

Offline copies can now contain source instructions, areas and original remaining-segment references. Raw shared GPS position is removed, but the saved route and segment context can still reveal past travel/progress. Copies remain unencrypted, explicit, locally removable and expiring; these additions do not create live offline monitoring. The physical Chrome test used a disposable account and separate key pair; browser receipt was observed, while native banner display remains unconfirmed. The subscription was removed after the test.
