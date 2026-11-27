# Custerra V2 — Consolidated technical report

November 1, 2026. Local source/build acceptance only; the previously hosted demo has not received these changes.

Historical Milestones 21–26 record. For current Phase 27 hosted test/provider results and unresolved release blockers, see the local [External Acceptance Report](v2-external-acceptance/final-acceptance-report.md). Live backup is deferred by the user and production remains unchanged.

## 1. Executive summary

Milestones 21–26 add generated-route journeys, optional expiring progress, conservative remaining-route monitoring, provider backoff/cache controls, source-scoped revision history, durable worker diagnostics, notification lifecycle safeguards, compact private offline copies and per-key B2B permissions. The supplied original Custerra logo is integrated into the masthead and icon metadata; navy/orange branding was adjusted around it.

Security patch releases, source-identical builds, all eleven migrations, bounded concurrency, restored fixtures and actual disposable-container HTTP/outage/replacement checks are verified. Final backend: **202 passed, zero failed, three opt-in live checks skipped**; frontend: **27 unit and 26 browser tests passed**; research: **5 passed**. Local engineering evidence does not establish live provider acceptance, independent security approval, scientific operational validity or a production service level.

Immediate external priority: the free database was reported to expire **November 24, 2026**. A live encrypted independent backup and restore acceptance have not been performed. Production rollout, continuous workers, real notifications, paid infrastructure and commercial launch remain separately authorized activities.

## 2. Current architecture

Java 21 / Spring Boot 4.0.9 / Maven; PostgreSQL 17 / Flyway; Next.js 16.4.3 / React 19.3 / TypeScript / Zod 4.6.7 / Leaflet. Python 3.14 research remains a separate private FastAPI service. No framework rewrite or global hazard ingestion platform was introduced.

```mermaid
flowchart LR
  Browser[Browser: maps, journeys, optional progress] --> Web[Next.js same-origin proxy]
  Web --> API[Spring API and security]
  API --> DB[(PostgreSQL: owned records, evidence, jobs, quotas)]
  API --> Providers[Bounded provider adapters]
  DB --> Workers[Optional scheduled journey and delivery workers]
  Workers --> API
  Research[Private research experiment] -. no operational alert integration .-> API
```

The selected existing hosted target is a sleeping free demo with monitoring/dispatch disabled. Optional separate service containers remain available. Process-local provider controls are bounded and durable work state is in PostgreSQL; distributed provider quotas, global correlation and an independent always-on worker service remain future architecture decisions.

## 3. Milestone implementation history

| Milestone | Locally implemented / evidence | External acceptance |
| --- | --- | --- |
| 21 | [V1 audit](v1-audit.md), strict JDBC TLS parsing, no-redirect transport, aggregate diagnostics, safe recovery tooling, legacy migration preservation, original logo | Live data preservation and independent storage pending |
| 22 | [Journey intelligence](milestone-22.md): full generated geometry/lifecycle, optional progress, conservative matching/indexing, remaining-route checks, desktop/mobile flows | Real-world progress/device/route accuracy not certified |
| 23 | [Provider reliability](milestone-23.md): exact-query/source cache timestamps, concurrency/backoff, material revision ledger, freshness/completeness separation and hazard coverage table | FIRMS key/nonempty rows/current full terms pending |
| 24 | [Research audit](milestone-24.md): frozen experiment reproduced, baselines/calibration/errors/abstention/model cards | RESEARCH_ONLY; no operational release |
| 25 | [Mobile/offline/notifications](milestone-25.md): compact geometry, position omission, durable worker outcomes, pause/terminal cancellation and restart-safe ambiguity | Always-on operation and physical push-device matrix pending |
| 26 | [Release hardening](milestone-26.md): B2B scopes, patched dependencies, dependency-aware web readiness, prepared CI, controlled load/recovery and acceptance matrix | Hosted CI, deployment, independent security and commercial/legal acceptance pending |

Historical milestone counts remain dated records. The final patched-source results below supersede them for the current local revision.

## 4. API inventory

Consumer JSON APIs use `/api/v1`; session-authenticated mutations require CSRF. Existing manual routes remain bounded to 20 points. Generated/stored geometry can contain up to 20,000 vertices. New fields/endpoints are additive; no existing migration was edited.

| API family | Methods and paths | Access / scope |
| --- | --- | --- |
| Process health | `GET /api/v1/health` | Public process-only health |
| Dependency readiness | `GET /health` on web; `GET /actuator/health/readiness` on API | Public minimal 200/503; API/database dependency included |
| Stored hazards | `GET /hazards`, `GET /hazards/{id}` | Public, paginated database reads; no claim of continuously ingested global catalog |
| Nearby observations | `GET /hazards/nearby` | Public bounded geography/time/source/type filters |
| Location assessments | `GET /risk/location`, `GET /risk/multi-hazard` | Experimental scoped indicators with coverage/provenance |
| Weather | `GET /weather/location` | Modeled context, separate from observations/warnings |
| Planning | `GET /geocoding/search`, `POST /routes/plan`, `POST /routes/assessment` | Bounded geocoding/driving geometry/segment exposure; POSTs retain CSRF |
| Authentication | `GET /auth/csrf`, `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Cookie sessions; account identity protected |
| Historical snapshots | `POST /history/earthquakes`, `GET /history/earthquakes/{id}` | Owned catalog snapshots, not prediction |
| Journey lifecycle | `POST /journeys`, **`POST /journeys/generated`**, `GET /journeys`, `GET/PATCH/DELETE /journeys/{id}` | Owned manual/generated journeys |
| Journey progress | **`PUT/DELETE /journeys/{id}/progress`** | Owned, ACTIVE-only updates; explicit location input and freshness policy |
| Journey checks/evidence | `POST /journeys/{id}/check`, `GET /journeys/{id}/notices`, **`GET /journeys/{id}/evidence-history`**, `GET /journeys/monitoring` | Owned, bounded/paginated evidence and actual scheduler state |
| Notifications | `GET /notifications`, `GET /notifications/{id}`, `POST /notifications/{id}/read` | Owned inbox/read state |
| Preferences/push | `GET/PATCH /notifications/preferences`, `GET /notifications/push`, `POST /notifications/subscriptions`, `POST /notifications/subscriptions/remove` | Owned opt-in preferences/subscriptions; real setup remains operator controlled |
| Developer management | `POST/GET /developer/clients`, `DELETE /developer/clients/{id}`, `POST /developer/clients/{id}/rotate`, `GET /developer/usage` | Owned sessions; optional operation scopes at creation |
| B2B evidence | `GET /b2b/hazards/nearby`, `GET /b2b/risk/location`, `POST /b2b/risk/route` | Stateless bearer key, matching permission and shared atomic organization quota |
| Private operations | `GET /api/internal/operations/providers`, `/workload`, **`/workers`**; `GET /actuator/prometheus` | Separate operations token; never proxied as consumer API |
| Private plan administration | `PUT /api/internal/organizations/{id}/plan` | Operations only; no self-selected paid entitlement/billing |

Paths in the table without `/api/v1` or `/api/internal` prefixes are relative to `/api/v1`. Private research endpoints stay in the isolated research service, with experimental metadata and out-of-domain abstention. [API design](api-design.md), [journey semantics](history-and-journeys.md) and [B2B OpenAPI](b2b-openapi.yaml) provide detailed contracts.

## 5. Database migration history

| Version | Purpose |
| --- | --- |
| V1 | Initial stored-hazard schema |
| V2 | Historical snapshots, journeys and seen evidence |
| V3 | Explicit ADVISORY information type |
| V4 | Multi-provider monitoring checkpoints |
| V5 | Accounts and ownership; legacy unowned data remains hidden and paused |
| V6 | Notification preferences, subscriptions, queue and attempt audit |
| V7 | Developer organizations, hashed clients and quota/accounting records |
| **V8** | Generated encoded geometry, labels/lifecycle and latest expiring progress |
| **V9** | Per-journey source/evidence revision ledger, importing current known state once |
| **V10** | Durable worker execution start/completion/outcome |
| **V11** | Per-client fixed operation scopes, retaining existing permissions by default |

Flyway validation, fresh creation, V4→V11 legacy upgrade, repeat no-op migration and deliberately invalid transactional migration rollback passed on isolated PostgreSQL 17. Applied SQL remains immutable. Production cutover uses pre-change backup, compatible application rollback and forward repair migrations; no live schema migration occurred.

## 6. External data providers

USGS supplies earthquake observations; FIRMS supplies thermal detections when configured; GDACS supplies selected recent multi-hazard advisories. Open-Meteo supplies modeled weather/geocoding context, FOSSGIS supplies driving geometry, and OpenStreetMap supplies attributed map tiles. The [eleven-category coverage matrix](milestone-23.md) records actual source availability, geography/history gaps and the absence of connected official-warning channels.

Provider failure, stale publication, partial/truncated results and missing configuration remain explicit. Only exact spatial/time queries share non-GDACS cache entries; cached retrieval timestamps are preserved. GDACS's query-independent feed can be reused briefly. Failure backoff is caller-driven and provider-specific. Expired/failed evidence is not silently relabeled fresh, complete or LOW risk. Nearby cross-source observations are not merged into a fictitious incident.

Commercial/capacity review for every service, source attribution, linked-resource restrictions and current terms are documented in [Milestone 26](milestone-26.md). Map tiles are not prefetched for offline use. Free-service availability and budgets do not establish commercial redistribution rights or an SLA.

## 7. Scientific models and validation status

Operational earthquake activity/proximity remains a heuristic description of observations; aggregate travel risk stays UNKNOWN when comprehensive evidence is absent. Weather modeling, observations, advisories and research outputs retain distinct semantic types. No connected output predicts earthquakes or certifies a safe route.

The separate historical Algerian fire-label experiment is **RESEARCH_ONLY**. A fixed two-region/2012 split produced 30 held-out September examples. Uncalibrated logistic F1 was 0.828/Brier 0.151; calibration worsened Brier to 0.241 and produced 12 false positives among 14 negatives. The feature-envelope filter withholds 9/30 examples and does not establish reliability for the retained subset. No thresholds were tuned on held-out results. See [methodology](../research/methodology.md), [evaluation](../research/evaluation-report.md), [error analysis](../research/error-analysis.md) and [model cards](../research/model-card.md).

## 8. Journey monitoring capabilities

Generated road routes retain the complete original polyline6, labels and version metadata. Generated journeys start PLANNED; manual routes retain PAUSED defaults. ACTIVE/PAUSED/COMPLETED/CANCELLED transitions are owned and terminal states cannot be reactivated. Saved maps display complete and eligible remaining geometry without requiring GPS.

Progress is a user-triggered browser reading or explicit manual coordinate, with no automatic background tracking. Only the latest position is stored; stale/uncertain/off-route input falls back to the full route. Ambiguous loops choose the earliest plausible segment and retain its entire length. Remaining checks preserve original segment indexes and do not convert passed observations into disappearance notices. Updates expire; physical cleanup depends on application scheduling. Route/progress privacy, consent, matching limits and offline implications are documented in [Milestone 22](milestone-22.md).

## 9. Notification reliability

Notices are informational evidence updates, not official emergency warnings. PostgreSQL stores owner-scoped inbox records, preferences, subscriptions, delivery claims, bounded explicit retries, outcomes and attempts. Unique identities and concurrent claims suppress duplicate dispatch. Ambiguous network/lease outcomes become UNCERTAIN rather than being blindly retried. Expired notices/subscriptions and disabled preferences suppress dispatch.

Pausing/completing/cancelling a journey cancels pending deliveries; the dispatcher checks ACTIVE status again before network activity. Already in-flight messages cannot be recalled. Persisted worker status exposes interrupted runs after restart. Local fixtures prove these transitions, not actual device delivery or continuous hosted uptime. No real notification was sent during V2 implementation.

Offline copies preserve full compressed geometry and saved evidence, omit raw shared position, show saved/expiry/freshness/storage state and permit deletion. They are bounded browser-local snapshots with no live monitoring, tile download, encryption claim or guarantee that browser storage survives cleanup.

## 10. Authentication and security review

Session authentication, fresh CSRF, HttpOnly/SameSite cookies, production secure-cookie/CORS guards, owned repository predicates and hidden legacy data remain in force. A real HTTP test verifies session-ID rotation at login. B2B keys cannot authenticate consumer or operations endpoints; normal sessions cannot substitute for bearer keys. Keys are generated at high entropy, hashed at rest, shown once, expiring/revocable and permission-scoped. Separate operations credentials protect private diagnostics/plan administration.

Strict JDBC `sslmode=verify-full` parsing rejects misleading substring/duplicate/insecure-verifier options. Provider redirects are disabled. Proxy/request bounds, sanitized errors, private push credentials and safe backup diagnostics preserve existing controls. No live secret was read/rotated or embedded in artifacts.

Dependency updates resolve the discovered critical/high frontend matches and Maven matches: current runtime npm audit is zero; current Maven/Python lookup is zero across 173 coordinates. Twelve moderate lint/development-tool findings remain. These dated reports do not replace independent review, base-image scanning or threat modeling. [Detailed security evidence and limitations](milestone-26.md).

## 11. Deployment architecture

Non-root multi-stage API, frontend and private research images build. The API/frontend pair passed disposable HTTP and replacement/outage checks with an internal API/database network and loopback web exposure. The combined sleeping demo architecture remains available for the existing free deployment; V2 was not published or rolled out. Research remains separate.

Prepared CI verifies source, PostgreSQL integration, migrations, browser flows, research, containers and dependencies, with no deploy job. Workflow syntax was checked locally; hosted execution/branch protection are pending because this workspace has no Git metadata. Provider budgets remain per process, runtime and migration database roles are not split, metrics need a private collector/alerts, and durable hosting/independent backups require operator decisions. [Deployment runbook](deployment.md), [release checklist](milestone-26.md).

## 12. Backup and disaster recovery

The preservation tool creates a custom archive with checksum/size manifest, private permissions and verified remote TLS. It refuses existing output directories and rejects warnings/failed acceptance manifests. Restore accepts only an empty actual loopback database with the required name, runs transactionally and refuses corrupt/remote/populated destinations without destructive cleanup. Backups require encryption and trusted independent storage; checksums alone do not provide either.

The final V11 synthetic drill verified every public table's row digest, unchanged source and eight safety checks, with zero observed row loss. Restore took 0.397 seconds; complete fixture drill 1.731 seconds. Another 26 application/security/notification tests passed on the restored synthetic database, with one load-only test skipped. Final container DB outage/restart recovered in 1.225 seconds; API replacement in 4.804 seconds preserved the synthetic account-row digest. These small local measurements exclude production data size, upload, key recovery, host provisioning and cutover.

Live database preservation remains **pending**. `/tmp` fixture artifacts are not durable backups. Proposed RPO 24 hours/RTO four hours require scheduled encrypted independent copies and representative restore/cutover proof. [Procedure](backup-and-recovery.md), [machine-readable drill](verification/backup-recovery.json), [container drill](verification/container-rehearsal.json).

## 13. B2B API capabilities

The versioned foundation exposes USGS earthquake evidence, experimental location activity and supplied-route exposure with provenance, query coverage, limitations and UNKNOWN confidence. It excludes personal journey/history data, operational ML, payments and unsupported multi-hazard resale claims.

Each consumer owner has one developer organization; there are no shared memberships/team invitations yet. Multiple keys share atomic UTC minute/day quotas and admitted-request accounting. Rotation revokes the old key and preserves permissions; expiration/revocation/foreign ownership and the five-active-client bound are enforced. Scope failures/unsupported paths do not spend quota. Fixed operation labels omit coordinates/raw queries/credentials. Plan administration stays operations-only. [Guide](b2b-api.md), [OpenAPI](b2b-openapi.yaml).

## 14. Automated testing results

| Final check | Actual result |
| --- | --- |
| Java 21 / Boot 4.0.9 full suite and JAR | 205 discovered; **202 passed**, 0 failed/errors, 3 live checks skipped |
| PostgreSQL 17.10 migrations | V1–V11 fresh/upgrade/validation/repeat/failed SQL rollback passed |
| Patched frontend lint / TypeScript / production build | Passed |
| Frontend unit/service tests | **27 passed** |
| Chromium desktop/mobile/offline/notification/journey flows | **26 passed** |
| Python pinned research suite | **5 passed** |
| Bounded load | 56 in-process requests, concurrency 8 per category, zero failures; 20 synthetic deliveries/four workers, zero duplicates |
| Connection pool exhaustion | Bounded timeout and recovery passed on isolated two-slot pool |
| API/web/research image builds | Passed; final API/web HTTP/outage/replacement rehearsal passed |
| Final synthetic backup/restore | Eight checks passed; all-table equality; 26 additional restored-app checks passed |
| Current dependency reports | Production npm 0; Maven/Python 0 matches; 12 moderate development npm findings remain |
| Hosted CI, live FIRMS and production deployment | Not performed / pending acceptance |

The backend's final clean build used a byte-identical source copy outside the synced Desktop directory after generated duplicate `.class` files interfered with scans. No source files were removed to obtain a pass. Full-run counts are preserved separately from the later restored-app subset. Unit/load fixtures never contacted public providers. Results are engineering verification, not disaster accuracy. [Test summary](verification/test-summary.json), [load measurements](verification/local-load-results.json), [full release evidence](milestone-26.md).

## 15. Known limitations

No comprehensive incident ingestion/catalog, official local-warning adapter, validated impact-area/arrival-time model, road closure routing, cross-source incident correlation or operational forecast exists. FIRMS real acceptance remains deferred; other services retain geographic/reporting/budget gaps. Progress is approximate and optional; sleeping hosts delay checks/retention. Provider budgets and authentication/public request guards are process-local; distributed deployment needs shared controls. Notification receipt cannot be guaranteed; uncertain outcomes remain visible. Offline storage is unencrypted browser-profile data and may disappear.

The free database's reported expiry remains unresolved externally. No sustained hosted load, 30-day availability evidence, independent security approval, physical device matrix, live restore, current hosted CI result, paid commercial entitlements or production cutover was established.

## 16. Production-readiness assessment

**Ready for review and further controlled staging acceptance; not fully accepted for production.** Local implementation, builds, migration safety, fixture recovery and bounded load are evidenced. Source provenance and scientific limitations are documented. Independent security, production observability/backup operations, external providers/devices, current deployment acceptance and commercial/legal review remain open categories.

Proposed availability/latency/freshness/check-delay/dispatch-delay/recovery objectives and their measurement windows are in [Milestone 26](milestone-26.md); none is presented as an achieved production SLO. Before rollout: preserve live data, prove hosted CI, agree durable hosting and source budgets, validate licensed external services/devices, configure independent monitoring/backups, obtain operational/security/legal acceptance, then authorize deployment.

## 17. Future research opportunities

Prioritize independent multi-season/multi-region labels, prospectively available predictors and prespecified blocked evaluation before changing the research release gate. Study calibration and false-positive costs with larger independent samples. Separately investigate physically justified affected-area/time models, official authority integrations, conservative incident correlation with revision/provenance rules, distributed source budgeting, representative sustained load and an independently operated durable worker architecture. These remain research/design directions, not shipped capabilities.
