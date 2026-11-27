# Signed organization webhooks

Owners and administrators manage endpoints under **Organizations → Organization webhooks**. The account session and CSRF protection apply to changes. The live and sandbox API keys have no access to this workspace.

1. An operator enables `CUSTERRA_WEBHOOK_ENABLED`, adds exact lowercase approved HTTPS hostnames to `CUSTERRA_WEBHOOK_HOSTS`, and loads a secret-manager value into `CUSTERRA_WEBHOOK_MASTER_KEY`. The master key is standard base64 encoding of 32 cryptographically random bytes. Replicas sharing a database need the same wrapping key. Keep an independently recoverable copy in the secret manager. Endpoint rotation only changes one signing key. Replacing the master key requires coordinated re-enrollment or an explicit rewrapping migration.
2. Register an approved HTTPS URL and choose asset events. Record the displayed signing secret in the receiver's secret store. The secret appears once at registration or rotation. Use a project-controlled receiver.
3. On that host, respond with status 200 and the exact token as plain text at `/.well-known/custerra-webhook/{endpointId}` within 30 minutes. Use **Verify ownership** in Custerra. Remove the challenge after verification. A fresh challenge replaces an expired one.
4. Queue a test event. Check the destination receipt and Custerra's delivery and attempt history. Confirm that repeated delivery of the same ID applies changes once. Revoke obsolete endpoints promptly.

## Wire format

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json` |
| `Custerra-Delivery` | Stable lowercase UUID for the intended delivery |
| `Custerra-Timestamp` | Unix epoch seconds for the current attempt |
| `Custerra-Key-Version` | Positive signing-key version |
| `Custerra-Signature` | `v1=` followed by the lowercase hex HMAC-SHA256 digest |

Decode the endpoint secret as base64url. Compute the digest over the ASCII prefix `v1.<epoch>.<delivery-id>.<key-version>.` followed by the original JSON bytes. Authenticate those bytes before parsing or changing whitespace. Validate the expected key version and require a timestamp within 300 seconds of the receiver's UTC clock. Compare digests in constant time. The [JavaScript](../sdk/javascript/index.js), [Python](../sdk/python/custerra_client/__init__.py), and [Java](../sdk/java/src/main/java/com/custerra/sdk/WebhookVerifier.java) SDKs include the signature validator.

The verification helper also calls a receiver-owned atomic delivery-ID store. Keep accepted IDs at least seven days and record acceptance in the same transaction as the side effect or an outbox write. Roll back the ID if processing fails. A previously processed valid delivery can receive a 2xx response without applying the event again. Send 2xx only after durable acceptance.

Subscription types are `ASSET_CREATED`, `ASSET_UPDATED`, and `ASSET_REMOVED`. The payload contains identity, event and time fields and the asset UUID for asset events. Coordinates, routes, private account details and operational evidence are excluded. Test events require an idempotency UUID and use the same delivery machinery as asset events.

## Operations

- Each organization has up to five active destinations, a bounded pending queue and at most 120 reserved attempts per UTC day. Retries reuse the delivery ID and exact body. The worker uses a new timestamp and the active key version for each attempt. After six attempts a delivery needs explicit requeue, up to three times. Delivery and attempt history is retained for 30 days.
- An endpoint or subscription revocation cancels associated queued delivery. Removing a delegated admin role revokes endpoints issued by that admin. A request already accepted by a receiver cannot be recalled.
- The sender accepts canonical approved HTTPS hosts and a simple endpoint path on port 443. It checks DNS and TLS, uses a pinned public answer for that request, refuses redirects, and bounds the response and timeout. Configure outbound network restrictions as well.
- Set `CUSTERRA_WEBHOOK_POLLING=false` to pause outbound worker dispatch while investigating. Set `CUSTERRA_WEBHOOK_ENABLED=false` to disable management actions that initiate outbound delivery, including ownership verification, during rollback. Keep staging webhooks disabled until an approved receiver and wrapping key are provisioned.

Local tests cover ownership challenges, HMAC, retry, concurrent lease claims, delivery history, rotation, revocation and address policy with controlled transport. A public HTTPS receiver with TLS and a real destination controls the hosted acceptance test.
