# Custerra B2B API — v1

This foundation provides authenticated external access to the existing USGS evidence, experimental earthquake-activity indicator and supplied-route exposure calculation. It does not expose personal journeys/history, the retrospective research model, billing or unrestricted redistribution rights to every integrated provider.

## Credentials and ownership

An ordinary signed-in account can manage personal clients at `/api/v1/developer`. Workspace owners and administrators can also manage organization credentials at `/api/v1/organizations/{tenant}/developer`, where `tenant` is the workspace ID. Both management paths use the existing session cookie and `X-CSRF-TOKEN` for writes. API keys access the fixed external evidence operations.

| Method/path | Behavior |
| --- | --- |
| `POST /api/v1/developer/clients` | JSON `{"name":"Integration","scopes":["nearby"]}`; 201 with `{id,apiKey,expiresAt}` |
| `GET /api/v1/developer/clients` | Latest 100 owned client metadata records; no key or hash |
| `DELETE /api/v1/developer/clients/{id}` | Revoke; 204; foreign IDs return 404 |
| `POST /api/v1/developer/clients/{id}/rotate` | Atomically revoke old key and return a new credential |
| `GET /api/v1/developer/usage` | Organization ID, plan, limits and admitted requests today |

The same five paths under `/api/v1/organizations/{tenant}/developer` provide tenant-wide quota and key management. Each workspace starts with a separate development plan and is limited to five active credentials. When an administrator leaves, is removed, or loses the role, credentials that administrator issued are revoked in the membership transaction. Admission also checks the current issuer’s role. Re-admission uses a new credential. Key creation, explicit revocation and rotation are recorded in the organization audit.

Keys are shown only at creation or rotation with `Cache-Control: no-store`. Each uses 32 cryptographically random bytes. Storage contains a SHA-256 hash and eight-character identification suffix. Keys expire after 90 days. A personal developer plan is limited to five active credentials. Store credentials in a server-side secret manager.

V11 adds explicit operation scopes: `nearby`, `location`, and `route`. Supply a nonempty subset when creating a key. Omitted scopes and pre-existing keys retain all three operations for compatibility. Client listings include granted scopes; rotation preserves them. Empty/unknown scopes return 400. Requests lacking the operation's scope return 403 before quota reservation/provider work. Unsupported B2B paths are rejected as out-of-scope without a quota charge. Keys cannot grant operations outside this fixed set. Revoke/recreate a key to change its permissions.

## External authentication

Send `Authorization: Bearer <apiKey>` on `/api/v1/b2b/*`. This security chain is stateless: browser cookies cannot substitute for an API key, and API keys do not create consumer sessions. CSRF is disabled only for this bearer-only namespace (and separately authenticated operations endpoints). Consumer writes retain CSRF protection.

Example (an environment variable supplies the secret):

```sh
curl --fail-with-body -H "Authorization: Bearer $CUSTERRA_API_KEY" \
  'https://YOUR_CUSTERRA_HOST/api/v1/b2b/hazards/nearby?latitude=32.24&longitude=77.19&radiusKm=100&days=7'
```

## Mature services exposed

| Endpoint | Inputs | Result |
| --- | --- | --- |
| `GET /api/v1/b2b/hazards/nearby` | latitude −90…90, longitude −180…180, radiusKm 1…1000 (default 100), days 1…30 (default 7) | USGS observations, distances, source links, retrieval timestamps and query coverage |
| `GET /api/v1/b2b/risk/location` | Same coordinate/radius/day bounds | Experimental earthquake-activity indicator and evidence; overall risk remains UNKNOWN |
| `POST /api/v1/b2b/risk/route` | 2–20 ordered points, corridorKm 1…100, days 1…30, minMagnitude 0…10 | Epicenter-to-segment exposure with matching segment indexes and provenance |

Route body:

```json
{"points":[{"latitude":32.2,"longitude":77.1},{"latitude":32.4,"longitude":77.3}],"corridorKm":25,"days":7,"minMagnitude":4}
```

Additional geometric bounds from the consumer route evaluator still apply (including maximum total route length). The route is supplied geometry, not turn-by-turn navigation. See [history and journey calculation semantics](history-and-journeys.md).

All successes use an envelope with `apiVersion`, `calculationVersion`, `scope`, `coverageStatus`, `confidence`, `limitations` and `data`. Scope is `USGS_EARTHQUAKE_OBSERVATIONS_ONLY`; confidence remains UNKNOWN. `data` preserves the existing source response and calculation versions, rather than presenting an unexplained synthetic score. COMPLETE means the selected query was not reported incomplete; it is not a complete inventory of real hazards. A source failure returns an error, not an empty success. No externally exposed output establishes safe travel or predicts earthquakes.

## Quotas, usage and errors

| Plan | UTC daily requests per organization | Requests per UTC minute per organization |
| --- | ---: | ---: |
| DEVELOPMENT (default) | 100 | 20 |
| STANDARD | 10,000 | 120 |

All keys in an organization share these limits. PostgreSQL organization locks atomically reserve both windows before provider work; multiple keys/workers cannot spend the last slot twice. Authorized admitted requests count even when validation or a provider fails. Invalid/revoked/expired credentials, scope failures and quota-rejected requests do not consume quota. Usage records store a fixed endpoint label, start time, status and duration; never coordinates, raw query strings or credentials. A crash or failed completion write can leave status/duration null; the reservation remains counted.

Successful admission returns `X-Request-ID` for correlation. Quota rejection returns 429 with `Retry-After` until the exhausted minute/day window resets. Limits are not billing. An operator can set an organization's plan via `PUT /api/internal/organizations/{organizationId}/plan` with JSON `{"plan":"STANDARD"}` and the separate operations token. Ordinary users and API clients cannot select their own plan.

Errors retain the common timestamp/status/error/message/path format. Typical statuses: 400 invalid input; 401 missing/invalid/expired key; 403 consumer CSRF/authorization failure; 404 unknown or foreign resource; 409 active-client limit; 429 quota exhausted; 502/504 provider failure/timeout; 503 authorization storage unavailable. Do not retry malformed requests; honor Retry-After and use bounded backoff for temporary failures. Rotation may require updating multiple application instances; an already admitted request may finish after revocation.

## Attribution and rollout limits

Retain USGS source credit, evidence URLs, information type, retrieval times, model versions, incomplete coverage and limitations in downstream displays. See [provider attribution/licensing](data-sources.md). FIRMS, GDACS, Open-Meteo and routing-provider content are deliberately excluded from this B2B surface until their applicable commercial terms and intended usage are reviewed. No warranty, emergency-service reliability, validated risk probability or production SLA is provided by this prototype.

Automated PostgreSQL tests cover key secrecy, ownership, credential boundaries, rotation/revocation/expiry, request validation, evidence response contracts, usage accounting and concurrent quota exhaustion. Hosting, load tests, backup recovery and a production API-client onboarding process remain deployment acceptance work.

A machine-readable [OpenAPI 3.1 contract](b2b-openapi.yaml) describes the external endpoints, authentication, limits, envelope and errors. Detailed existing evidence payloads remain documented in the consumer API contracts rather than being inaccurately simplified into a generic risk score.

## API explorer and client examples

### Isolated sandbox and SDKs

Organization owners and administrators can issue scoped keys from **Organizations → Organization API keys → Synthetic sandbox**. The management API accepts `?environment=SANDBOX` on clients, usage and request history. Sandbox requests use `Authorization: Bearer <sandbox key>` under `/api/v1/sandbox` with the same three operation paths as the live API.

Each successful fixture response has `scope: SYNTHETIC_FIXTURE` and `X-Custerra-Environment: SANDBOX`. Fixture coordinates may reflect test input. The sandbox does not invoke live providers, create personal alerts or debit live quota. Organizations have 500 daily and 60 per-minute sandbox requests. History shows operation, time, status, duration and last eight key characters for up to 100 records within 30 days. Use the live and sandbox credentials only with their respective environment.

The [sandbox OpenAPI 3.1 contract](b2b-sandbox-openapi.yaml) defines its distinct bearer credential, response envelope, fixture schemas and quota headers.

The local SDKs support JavaScript on Node.js 22+, Python 3.11+ and Java 21+. The Java SDK returns JSON text for parsing by the application's existing library. Each SDK refuses redirects and accepts plain HTTP only on a loopback origin.

| Language | Local package | Verification |
| --- | --- | --- |
| JavaScript | [sdk/javascript](../sdk/javascript) | `node --test sdk/javascript/index.test.js` |
| Python | [sdk/python](../sdk/python) | `PYTHONPATH=sdk/python python3 -m unittest discover -s sdk/python` |
| Java | [sdk/java](../sdk/java) | `mvn -f sdk/java/pom.xml package` |

With a disposable local preview and JDK 21, `python3 scripts/smoke-cycle-five.py --origin http://127.0.0.1:3001` exercises all three SDKs and removes its own fixture account. For inbound webhook verification see [Signed webhooks](webhooks.md).

The signed-in Developer API workspace sends requests to the same-origin API relay. Configure the relay's existing `BACKEND_INTERNAL_URL` when running the web application locally. The explorer accepts a key for one request, uses the API's existing scopes and quota, and displays a bounded response preview. A direct integration can use the versioned endpoint from its own backend. Keep the secret in the calling application's environment.

JavaScript on Node.js

```js
const url = new URL('/api/v1/b2b/hazards/nearby', process.env.CUSTERRA_API_ORIGIN);
url.search = new URLSearchParams({ latitude: '37.77', longitude: '-122.42', days: '7', radiusKm: '100' });
const response = await fetch(url, { headers: { Authorization: 'Bearer ' + process.env.CUSTERRA_API_KEY } });
if (!response.ok) throw new Error('Custerra response ' + response.status);
console.log(await response.json());
```

Python

```python
import json
import os
from urllib.parse import urlencode
from urllib.request import Request, urlopen

origin = os.environ["CUSTERRA_API_ORIGIN"].rstrip("/")
query = urlencode({"latitude": 37.77, "longitude": -122.42, "days": 7, "radiusKm": 100})
request = Request(origin + "/api/v1/b2b/hazards/nearby?" + query,
                  headers={"Authorization": "Bearer " + os.environ["CUSTERRA_API_KEY"]})
with urlopen(request, timeout=15) as response:
    print(json.load(response))
```

Java 21

```java
var url = java.net.URI.create(System.getenv("CUSTERRA_API_ORIGIN").replaceFirst("/$", "")
        + "/api/v1/b2b/hazards/nearby?latitude=37.77&longitude=-122.42&days=7&radiusKm=100");
var request = java.net.http.HttpRequest.newBuilder(url).timeout(java.time.Duration.ofSeconds(15))
        .header("Authorization", "Bearer " + System.getenv("CUSTERRA_API_KEY")).GET().build();
var response = java.net.http.HttpClient.newHttpClient()
        .send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
if (response.statusCode() != 200) throw new IllegalStateException("Custerra response " + response.statusCode());
System.out.println(response.body());
```

## Public embeds

The public widget uses the installation’s same-origin API relay and existing read limits. It sends no session cookies or API keys. The iframe is available to HTTPS sites and does not load personal records.

```html
<iframe title="Maryland official weather alerts"
  src="https://YOUR_CUSTERRA_ORIGIN/hazard-widget.html?view=warnings&amp;area=MD&amp;theme=light"
  width="420" height="360" loading="lazy"></iframe>
<iframe title="Area earthquake observations"
  src="https://YOUR_CUSTERRA_ORIGIN/hazard-widget.html?view=earthquakes&amp;latitude=37.77&amp;longitude=-122.42&amp;radiusKm=100"
  width="420" height="360" loading="lazy"></iframe>
```

Set the U.S. area code for NWS, or set public coordinates and a 1–1,000 km search radius for USGS observations over the prior seven days. The widget shows up to five linked records, labels source coverage and drops stale or expired warnings from display. The host controls frame dimensions. Use only public coordinates in an embed URL.
