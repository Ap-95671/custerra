# Phase 27.7 — Notification and device acceptance

Status: VERIFIED WITH LIMITATIONS for current synthetic queue/service-worker tests; real device acceptance PENDING. No real notification was sent in Phase 27.

| Evidence boundary | Current actual evidence | Real-world gate |
| --- | --- | --- |
| Queued | Owned notices/preferences/subscriptions and SQL delivery tests; full synthetic journey workflow | Owned staging account and subscription |
| Dispatch attempted | Mocked gateway calls, claims, retries, cancellation, lease recovery and twenty-delivery/four-worker fixture load | Explicitly authorized test recipient/device and disabled-by-default staging configuration |
| Push service accepted | Synthetic gateway SENT outcome only in this phase | Real push endpoint acceptance not exercised |
| Browser/device receipt | Chromium service-worker push events and IndexedDB deduplication exercised; **native display is stubbed** | Physical/native receipt not established |
| User interaction | Owned notice link/UI fixtures | Real notification click/deep-link remains pending |

Current tests cover disabled preferences, unknown severity, ownership, subscription replacement/removal/expiry, logout/account switching, concurrent claims, transient rejection, ambiguous outcomes, worker reconstruction, age expiry and journey pause/terminal cancellation. Browser fixtures explain unavailable setup and preserve UNCERTAIN delivery state. Permission/device boundaries must not be conflated with gateway acceptance.

| Environment | Fresh acceptance status |
| --- | --- |
| Headless Chromium | VERIFIED WITH LIMITATIONS: UI/service-worker protocol with native display stub |
| Native desktop Chrome | PENDING: historical smoke is not a fresh Phase 27 receipt |
| Android Chrome | PENDING: no physical-device path exercised |
| Other desktop browsers | PENDING |
| Installed mobile contexts / iOS | PENDING: no support claim without actual compatible-device evidence |

Any future real test needs explicit authorization, a named owned device/account and a clearly labeled harmless test message. Do not send fake public disaster warnings, contact other users, enable continuous dispatch or reuse a live VAPID secret merely because a local file exists.
