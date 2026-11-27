# Notification acceptance by platform and delivery stage

Date: November 1, 2026. Overall **BLOCKED** for fresh real-device acceptance.

Local browser regression ran headless on installed **Google Chrome 155.0.8059.85, macOS 27.0.1**: 26/26 tests pass after an authentication-fixture ordering fix; affected case repeated 5/5. These tests use controlled API/push fixtures, including a stub for native `showNotification`. They do not prove supported-device push acceptance.

| Platform | Actually exercised | Native receipt/display result |
| --- | --- | --- |
| Desktop Chrome on this Mac | Existing headless UI/offline/service-worker/dedup fixtures | PENDING; no native test push sent |
| GitHub-hosted Chromium | Existing browser suite 26/26 on current candidate | PENDING; simulated native display |
| Desktop Firefox | No current device/browser run | PENDING |
| Desktop Edge | No current device/browser run; backend push allowlist does not establish WNS support | PENDING; no support claim |
| Android Chrome | No accessible physical-device acceptance session | PENDING |
| Installed iOS/iPadOS web app | No accessible installed-web-app acceptance session | PENDING; no support claim |

| Stage | Current evidence | What remains |
| --- | --- | --- |
| Message queued | Synthetic PostgreSQL notice/preferences/subscription/queue tests | Owned staging subscription/account |
| Dispatch attempted | Controlled gateway, claims/retries, paused/cancelled journey, stale lease and duplicate tests | Named authorized device and isolated staging VAPID pair |
| Push provider accepted | Mock success only for this pass | Real provider HTTP response, correlated test message ID |
| Browser/device received | Service-worker fixture event only | Actual device/browser receipt with timestamp |
| Notification displayed | Native display stub only | Human/native observation or authorized device evidence; receipt alone is insufficient |

Registration/permission granted/denied/revocation/refresh, logout/account switch, browser restart, interruption, subscription expiry, retries/dedup and multiple-device behavior must be recorded on real supported browsers. Existing fixtures cover portions of these semantics, not physical operating-system/browser policy.

No ordinary user was contacted, permission silently granted, live VAPID secret reused, subscription extracted from live data or real notification sent. Before a live test, identify the owner-authorized test account/device; use a separate staging key and a harmless payload explicitly titled **Custerra TEST notification**. The alert must say it is a delivery test and is not a disaster warning. Keep continuous dispatch disabled outside that controlled window and record all five stages separately, including failures/unknown outcomes.

Historical delivery smoke in earlier project records remains historical evidence only and is not a newly passed device matrix.

## V3 local Desktop Chrome follow-up — 4 November 2026

Five messages were individually authorized by the owner and sent through the actual WebPushGateway using a disposable local account and separate VAPID pair. Every push service response was accepted. The exact first three IDs were observed in the actual Chrome service-worker IndexedDB dedup store; browser receipt is confirmed for those messages. The owner reported no visible banner. Chrome macOS notification permissions and desktop/Notification Center presence were observed enabled. Do Not Disturb was observed **On** with cross-device Focus sharing; the owner subsequently reported turning it off. No global Focus setting was changed by the agent.

**Visible display is not accepted.** The latest accepted test was separately recorded in the isolated app's inbox and visually verified as DELIVERY_TEST / SYNTHETIC_DELIVERY_TEST. This does not establish native banner display. Direct gateway tests do not prove the full production queue/click/restart/revocation matrix. No ordinary user, production database, production VAPID pair or other physical platform was used. No automatic test retries were enabled.
