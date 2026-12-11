# API reference

Base URL: same origin as the UI (`/api`). The Vite dev server proxies `/api` to `http://127.0.0.1:3002`.

All mutation routes accept an optional `Idempotency-Key` header (8–200 chars, `[A-Za-z0-9:_-]`). Repeating the same key + method/path/body returns the stored response; a different request with the same key returns `409`.

Errors use:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "…", "requestId": "…" } }
```

Codes: `VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `EMAIL_TAKEN` 409, `INVALID_STATE` 409, `IDEMPOTENCY_CONFLICT` 409, `RATE_LIMITED` 429 (hosted payments), `FIBER_UNAVAILABLE` 502, `SETTLEMENT_PENDING` 409, `INTERNAL` 500.

## Health and readiness

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | none | Process liveness + DB/Fiber status; may be `degraded` |
| GET | `/api/ready` | none | Strict testnet contract; `200` only when every check passes, else `503` |

## Auth (creator)

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/api/auth/register` | none | `{ email, password, displayName? }` | Creates a `CREATOR`, sets httpOnly `holdly_session`, `201`; duplicate email `409` |
| POST | `/api/auth/login` | none | `{ email, password }` | scrypt verification; sets httpOnly `holdly_session` |
| GET | `/api/auth/session` | cookie | — | `{ creator }` or `401` |
| POST | `/api/auth/logout` | cookie | — | Revokes the session, clears cookie, `204` |

## Deals

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/api/deals` | creator session/bearer | — | Creator's deals, newest first; no buyer-token hash |
| POST | `/api/deals` | creator session/bearer | `{ title, description, clientName, clientEmail, amountUsd, deliveryDays }` | Creates `DRAFT` with a **15% bond**; returns one-time `buyerToken` |
| POST | `/api/deals/:publicId/buyer-token` | owning creator | — | Rotates buyer capability; previous link invalid |
| GET | `/api/public/deals/:publicId` | buyer capability or owning creator | — | Public deal projection; buyer-token hash stripped |

Buyer capability is sent as `x-holdly-buyer-token: <43-char token>`. The raw token is never stored; only its SHA-256 hash and expiry (30 days) are persisted.

## Vault reads

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/deals/:publicId/vault` | buyer capability or owning creator | Status, invoice projections, delivery metadata + manifest, dispute summary |
| GET | `/api/deals/:publicId/vault/delivery-key` | buyer capability or owning creator | Returns `{ deliveryKey }` only after `RELEASED` + key `REVEALED` |
| GET | `/api/deals/:publicId/vault/delivery-artifact` | buyer capability or owning creator | Streams the encrypted artifact; `404` if not stored |

The general vault projection never includes preimages.

## Creator actions

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/api/deals/:publicId/vault/payment-hold` | owning creator | `{ deliveryKeyCommitment: "0x…64" }` | Commitment-first Fiber hold; moves deal to `AWAITING_PAYMENT` |
| POST | `/api/deals/:publicId/vault/bond-hold` | owning creator | — | Requires payment `RECEIVED`; issues the separate bond invoice |
| POST | `/api/deals/:publicId/vault/pay` | buyer capability (`PAYMENT`) or owning creator (`BOND`) | `{ role, confirm: true }` | Pays an OPEN invoice from the shared testnet payer node; capped by `HOSTED_PAY_MAX_USD_CENTS` (default 100000 = $1000); 5 attempts/minute/deal/IP; optional `HOSTED_PAY_ALLOWED_DEAL_IDS` allowlist; disabled unless `HOSTED_PAY_ENABLED=true` |
| POST | `/api/deals/:publicId/vault/delivery` | owning creator | `{ deliveryKey, manifest, ciphertextBase64?, note? }` | Requires `FUNDS_LOCKED`; one delivery; ciphertext required when storage is configured; 10 MiB cap |

## Buyer actions

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/api/deals/:publicId/vault/approve` | buyer capability | — | Settles payment, returns bond, marks `RELEASED`, reveals key |
| POST | `/api/deals/:publicId/vault/dispute` | buyer capability | `{ reason?, evidence? }` (each ≤2000 chars; evidence is text/links) | Moves `DELIVERED`/`FUNDS_LOCKED` to `DISPUTED`; idempotent while open |

Creator sessions are rejected for buyer mutations.

## Operator actions

All require `x-holdly-operator-token` matching `VAULT_OPERATOR_TOKEN`. If the env var is unset, routes return `403`.

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/deals/:publicId/vault/release` | — | Release after delivery |
| POST | `/api/deals/:publicId/vault/refund` | — | Refund held funds; idempotent |
| POST | `/api/deals/:publicId/vault/seize` | — | Requires overdue `FUNDS_LOCKED`, held bond, no delivery |
| POST | `/api/deals/:publicId/vault/bond-payout` | `{ buyerInvoice }` | Second leg after seizure; retry-safe |
| POST | `/api/deals/:publicId/vault/dispute/resolve` | `{ resolution: "release"\|"refund", note? }` | Reuses release/refund; restores `DISPUTED` on failure |
| GET | `/api/operator/disputes` | — | Up to 50 unresolved disputes with public ID, title, reason, evidence, and age |

## Internal reconcile trigger

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/internal/reconcile` | `x-holdly-reconcile-token` | Runs one reconcile pass. Disabled with `403` unless `RECONCILE_TRIGGER_TOKEN` is configured. Used by the GitHub Actions cron when Render has no paid worker. |

## Idempotency behavior

- Only `POST` requests with the header are affected.
- The reservation is created before the handler runs; a concurrent duplicate gets `409` “already in progress”.
- Successful JSON responses are stored and replayed with their original status.
- Failed (5xx) or non-JSON responses release the reservation so a retry can run.
- Keys currently do not expire or get garbage-collected.

## Not present

No CORS middleware, CSRF tokens, buyer accounts, email, webhooks, card payments, M-Pesa, or RUSD endpoints.

Rate limits: sign-in 20 attempts / 5 min per IP+email, registration 5 / 10 min per IP, session reads 120 / min per IP, hosted payment 5 / min per deal+IP. Other reads are unlimited.

Every sensitive mutation writes an `AuditEvent` row (actor, action, entity, IP, user agent). Writes are fire-and-forget and cannot fail the request.
