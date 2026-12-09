# Architecture

> **Scope:** this document describes the repository as it exists today, not the intended production system. The UI is primarily a mock-data prototype with an opt-in testnet create-deal/public-lookup API integration; the Express API exposes a Neon-backed testnet vault integration with hold invoices, the dual-hold bond policy, reconciliation, encrypted delivery, release, refund, and delivery-key reveal. The CKB path has been run end to end against Fiber v0.10.1.

---

## 1. System context

Holdly is a testnet **bonded delivery vault** for small cross-border creative deals. The system has four distinct layers:

1. **React SPA** — the interactive demo. It reads local mock fixtures by default and can create/load API deals when the explicitly testnet-only frontend token is configured.
2. **Express API** — a testnet scaffold with a health endpoint, a Prisma-backed public-deal lookup, and vault routes wired to the service layer.
3. **PostgreSQL / Prisma** — the persistence layer. The committed migrations have been applied to the configured Neon testnet database; local development remains optional.
4. **Fiber / CKB testnet** — a live integration that has proven the dual-hold lifecycle, reconciliation worker, encrypted delivery, release, refund, bond return, and delivery-key reveal against Neon PostgreSQL and Fiber v0.10.1. The browser integration now creates drafts, reads vault state, and submits bounded locally encrypted ciphertext to the testnet artifact store; settlement mutations remain server-side.

The separation is deliberate for the demo: the UI can still be explored without a database, Fiber node, wallet, or frontend API token.

```mermaid
flowchart TB
  subgraph Actors["Actors"]
    CR["Creator\n(Kenya)"]
    BU["Buyer\n(international)"]
    AD["Operator / admin"]
  end

  subgraph Demo["Current demo"]
    SPA["React SPA\nVite + TypeScript"]
    FIX["Mock fixtures\n9 deals, one per state"]
    SPA --> FIX
  end

  subgraph Backend["Backend scaffold"]
    API["Express API"]
    PRISMA["Prisma Client"]
    API --> PRISMA
  end

  subgraph Storage["Storage"]
    PG[("PostgreSQL\noptional")]
    PRISMA --> PG
  end

  subgraph Chain["CKB testnet — manual spike"]
    MN["Fiber merchant node\nRPC :8237"]
    BN["Fiber buyer node\nRPC :8227"]
    CKB["CKB testnet (Fibt)"]
    MN <-->|"hold invoice / TLC"| BN
    MN <--> CKB
    BN <--> CKB
  end

  CR --> SPA
  BU --> SPA
  AD --> SPA
  SPA -.->|"not wired"| API
  API -.->|"health only"| MN
```

**Current reality:** the browser calls only the draft-creation and public-deal lookup API routes when the explicitly testnet-only frontend token is configured. The rest of the SPA remains local mock state, and vault mutations are exercised through direct HTTP calls.

---

## 2. Repository map

| Path | Responsibility |
|---|---|
| `src/App.tsx` | Router: 12 routes plus a 404. |
| `src/pages/` | Route-level screens: landing, login, dashboard, create deal, creator detail, receipt, public deal, checkout, client status, admin, demo gallery. |
| `src/components/holdly/` | Deal-specific components: `StateBadge`, `CustodyStepper`, `BondPanel`, `EncryptedDeliveryCard`, `FeeBreakdown`, `Money`, `DealTimeline`, `EscrowReceiptSlip`, `EscrowFlow3D`, `PreviewStateSwitcher`, `CopyLink`, `DemoActionButton`, `TestnetBanner`. |
| `src/components/ui/` | Primitive button, card, dialog, and input components. |
| `src/features/deals/` | Domain types, constants, fee math, bond math, validation, mock fixtures, and tests. |
| `src/server/deals/` | State machine, hold/bond policy, reconcile logic, vault service, Prisma repository adapter, HTTP router, and reconcile worker. |
| `src/server/delivery/` | AES-256-GCM encrypted delivery and manifest validation. |
| `src/server/fiber/` | Fiber RPC client, preimage encryption, and hold-invoice lifecycle. |
| `src/server/workers/` | Reconcile worker entry point (polling loop). |
| `prisma/schema.prisma` | PostgreSQL schema for users, deals, dual invoices, bond state, preimages, deliveries, disputes, and ledger. |
| `prisma/migrations/` | Initial vault migration, including the `citext` extension. |
| `scripts/ui-sweep.mjs` | Headless Chrome/Edge responsiveness and smoke sweep. |
| `scripts/fiber-spike/` | Manual CKB testnet setup, node scripts, and observed results. Local node data, keys, logs, and binaries are gitignored. |
| `docs/` | Architecture, getting started, deployment, Fiber evidence, and screenshots. |

---

## 3. Frontend

### Rendering and routing

- Vite builds a single-page React app.
- `BrowserRouter` provides client-side routes; a static host must rewrite unknown paths to `index.html`.
- The app has no server-side rendering and no data-fetching layer.
- `src/main.tsx` mounts `App` into `#root`; `src/index.css` imports Tailwind and defines the editorial design tokens.

### Data

All deal data comes from `src/features/deals/mock-data.ts`:

- 9 fixtures, one per `DealState`.
- Integer USD cents (`amountUsdCents`) plus explicit settlement-asset semantics in the server domain (`CKB` or `RUSD`).
- Bond terms: `bondBps`, `bondAmountUsdCents`, `bondState`, `bondInvoiceState`, and funding deadline.
- Delivery-key state: `deliveryKeyCommitment` and `deliveryKeyState`.
- Timeline events, audit entries, invoice references, held-TLC expiries, and demo transaction hashes.
- `getDealById`, `getDealByToken`, `isDealState`, `computeDashboardSummary`, and formatting helpers.

The fixtures are not persisted. Refreshing the browser resets any local state.

### Interactive behavior

| Screen | Interaction | Implementation |
|---|---|---|
| Dashboard | Search, filter, empty-state toggle | `useState` + `useMemo` over fixtures |
| Create deal | Validation, live fee preview, bond preset, vault totals, placeholder link | `validateNewDealInput`, `calculateDealFees`, `calculateVaultTotals`, `getDemoAppUrl` |
| Creator detail | Preview state switcher; demo bond funding and encrypted-delivery key note | `useSearchParams`; no transition or invoice call is executed |
| Public deal | Buyer total, fee breakdown, bond terms, key commitment | `calculateDealFees`, `calculateVaultTotals` |
| Checkout | Demo card modal; routes to `AWAITING_BOND` or `FUNDS_LOCKED` | Local dialog state; no payment call |
| Client status | Preview all states; encrypted delivery card; bond panel | `?preview=STATE`; `PreviewStateSwitcher` |
| Receipt | Print receipt with a separate bond line | `window.print()`; mock invoice and tx hash |
| Admin | Select a fixture and view payment/bond invoice states; live operator console | Local selection plus operator-token actions |
| Demo gallery | All 9 states | `MOCK_DEALS`; sets a `noindex` meta tag |

### Fee engine

`src/features/deals/money.ts` is the only shared financial logic used by both the UI and the server:

- All amounts are integer USD cents; no floating-point arithmetic.
- `calculateDealFees(grossCents)` applies basis points to the gross amount and derives the displayed total-fee percentages.
- `usdCentsToRusdBaseUnits` / `rusdBaseUnitsToUsdCents` are RUSD-only 8-decimal UDT conversions. `usdCentsToCkbShannons` converts native CKB amounts to shannons; `usdCentsToSettlementBaseUnits` selects the explicit deal asset. The CKB live demo uses a fixed 1,000,000 shannons per USD cent display conversion.
- `parseUsdInputToCents` parses decimal strings without float drift.
- `validateNewDealInput` enforces title, description, client, email, positive amount, and 1–60 delivery days.

### Bond engine

`src/features/deals/bond.ts` keeps the bond out of the buyer total:

- Presets: 10%, 15% (default), 20%; maximum 25%.
- `calculateBondAmountCents(grossCents, bps)` rounds the bond to integer cents.
- `calculateVaultTotals(grossCents, bps)` returns the buyer checkout total, the separate bond, and the refund-plus-bond total.
- A 15% bond on a $750 deal is $112.50; the buyer pays $783.75; a missed deadline returns $896.25.

The bond is a **performance bond**, not insurance. Seizure settles the bond hold to the merchant node; paying the buyer is a separate Fiber payment and is not atomic.

### Frontend security boundary

- The browser receives only `VITE_*` variables from Vite.
- No private keys, preimages, database URLs, or Fiber RPC credentials are exposed.
- `getDemoAppUrl()` falls back to `https://demo.holdly.test` when `VITE_APP_URL` is unset. This is a placeholder, not a live domain.

---

## 4. Backend

### Express app

`src/server/http.ts` creates the app:

- JSON body limit: 64 KB.
- Request ID middleware: `X-Request-Id` plus `req.id`.
- `GET /api/health`: parallel `checkDbConnection()` and `checkFiberHealth()`; returns `ok` only when both are healthy.
- `GET /api/public/deals/:publicId`: Zod-validated `publicId`, Prisma lookup, 404 when missing.
- 404 handler and centralized error handler with `{ error: { code, message, requestId } }`.
- No CORS, auth, rate limiting, or idempotency middleware.

### Environment

`src/server/env.ts` loads `.env` through `dotenv/config` and validates with Zod:

| Variable | Behavior |
|---|---|
| `NODE_ENV` | Defaults to `development`. |
| `PORT` | Defaults to `3002`. |
| `DATABASE_URL` | Optional; passed to `PrismaClient` when present. |
| `FIBER_RPC_URL` | Defaults to `http://127.0.0.1:8237` (merchant node). |
| `FIBER_BUYER_RUSD_ADDRESS` | Optional; reserved, not read by the current app. |
| `FIBER_MERCHANT_RUSD_ADDRESS` | Optional; reserved, not read by the current app. |
| `LOG_LEVEL` | Defaults to `info`. |

`VITE_APP_URL` is a frontend build-time variable only; the API does not require it, and there is no `APP_URL` server variable.

### Fiber RPC client

`src/server/fiber/client.ts`:

- Sends JSON-RPC 2.0 POST requests to `FIBER_RPC_URL` with `params` as an array (`[]` for no-argument methods).
- Uses a 10-second `AbortController` timeout.
- Maps non-2xx responses and JSON-RPC errors to `AppError('FIBER_UNAVAILABLE', ..., 503)`.
- Validates responses with Zod and maps Fiber wire statuses (`Open`, `Received`, `Paid`, `Cancelled`, `Expired`) to the app enum.
- Exposes `getNodeInfo`, `getInvoice`, `listChannels`, `findPendingTlcExpiryAt`, `settleInvoice`, and `cancelInvoice`.

`checkFiberHealth()` feeds `/api/health`. Invoice creation, settlement, cancellation, and payment are now called by the vault service and worker, but those paths have not been executed against a live node.

### Error model

`src/server/errors.ts` defines `AppError` with codes:

`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_STATE`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `FIBER_UNAVAILABLE`, `INTERNAL`.

The error handler logs 5xx errors as JSON and returns the code, message, and request ID. It does not leak stack traces.

### Logging

`src/server/logger.ts` uses Pino with `service: 'holdly-api'` and `LOG_LEVEL`. The API is started by `src/server/index.ts` via `tsx` (`npm run start:server`) or `tsx watch` (`npm run dev:server`).

---

## 5. Data model

`prisma/schema.prisma` targets PostgreSQL and uses `citext` for case-insensitive emails. The initial migration is committed at `prisma/migrations/20261209000000_init/` and creates the extension plus the vault schema. It has been schema-validated offline but not applied to a live database in this environment.

```mermaid
erDiagram
  User ||--o| CreatorProfile : has
  User ||--o{ Deal : creates
  Deal ||--o{ FiberInvoice : has
  FiberInvoice ||--o| Preimage : protects
  Deal ||--o{ Delivery : has
  Deal ||--o| Dispute : has
  Deal ||--o{ LedgerEntry : has
  Deal ||--o{ DealEvent : has
```

The diagram shows the core deal relationships. A deal has up to two Fiber invoices (payment and bond), and each invoice has at most one encrypted preimage. `AuditEvent`, `Job`, and `IdempotencyKey` are standalone models and are not connected to `Deal` in the schema.

| Model | Purpose | Key notes |
|---|---|---|
| `User` | Creator/admin identity | `email` is `citext`; passwords use scrypt; browser sessions are hashed, revocable records. |
| `CreatorProfile` | Creator country, bio, payout method | Defaults to `KE` and `M_PESA_MOCK`. |
| `Deal` | Project scope, amount, deadline, status, bond terms | `amountMinor` is `BigInt`; status defaults to `DRAFT`; `bondBps`, `bondAmountMinor`, `bondStatus`, and `bondFundingDeadlineAt` model the separate bond. |
| `FiberInvoice` | Payment or bond hold invoice | `role` distinguishes `PAYMENT`/`BOND`; `settlementAsset` identifies native CKB or RUSD UDT; `amountBaseUnits` is a `BigInt` in the selected asset's units; `paymentHash` is unique; `finalExpiryDeltaMs` defaults to 7 days; stores `tlcExpiryAt` and `holdDeadlineAt`; unique per `(dealId, role)`. |
| `Preimage` | Encrypted settlement secret, scoped to one invoice | AES-256-GCM ciphertext (`v1:iv:tag:ciphertext`) and key version; written by the vault service when a hold invoice is created or settled. |
| `Delivery` | Delivery note/file metadata and encrypted manifest | Stores file metadata, `encrypted`, `manifest`, `ciphertextHash`, and `plaintextHash`; file storage is not implemented. |
| `Dispute` | Buyer dispute and resolution | Status enum; admin resolution is not implemented. |
| `LedgerEntry` | Buyer charge, platform fee, creator payable, cash-out, refund, Fiber fee, and bond deposit/return/seizure/payout | The vault service writes release/refund/bond entries; the CKB live run verified these writes against Neon PostgreSQL. |
| `DealEvent` | Timeline/audit events | Written by the vault service and reconcile worker. |
| `AuditEvent` | Admin/system audit log | Includes optional IP/user agent. |
| `Job` | Background work queue | Reserved for queued work; the current worker polls in-process and does not use this table. |
| `IdempotencyKey` | Request replay protection | `Idempotency-Key` middleware reserves a key per `(method, path, body)`; completed responses replay and conflicts return `409`. |

**Important:** the frontend does not read any of these tables. The only API route that touches the database is the public-deal lookup, and there is no route to create a deal.

---

## 6. Fiber integration

### Topology used in the spike

- **Buyer node:** RPC `127.0.0.1:8227`, P2P `8228`.
- **Merchant node:** RPC `127.0.0.1:8237`, P2P `8238`.
- 500 CKB private channel, buyer → merchant.
- CKB testnet (`Fibt`), Fiber `v0.10.1`.
- The merchant/escrow and creator share the merchant node in the demo topology. Production would separate them.

### Hold-invoice lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant C as Creator
  participant A as Holdly API (intended)
  participant M as Fiber merchant node
  participant B as Buyer
  participant N as CKB testnet

  C->>A: Create deal
  A->>M: new_invoice(payment_hash, hash_algorithm=sha256, amount, final_expiry_delta=7d)
  M-->>A: Encoded hold invoice
  A-->>B: Checkout link
  B->>M: send_payment(invoice)
  M-->>A: get_invoice → Received
  A->>A: Verify TLC expiry, set FUNDS_LOCKED
  C->>A: Deliver
  B->>A: Approve
  A->>M: settle_invoice(payment_hash, preimage)
  M-->>A: OK (preimage stored; TLC settlement queued)
  M-->>N: Settle held TLC
  A->>M: get_invoice (poll)
  M-->>A: Paid
  A->>A: RELEASED
```

Refund path:

```mermaid
sequenceDiagram
  autonumber
  participant A as Holdly API (intended)
  participant M as Fiber merchant node
  participant B as Buyer

  Note over A: Deadline reached, no delivery<br/>or admin upholds a dispute
  A->>M: cancel_invoice(payment_hash)
  M-->>A: Cancelled (status updated; TLC release queued)
  M-->>B: Held TLC failed/returned
  A->>A: REFUNDED
```

### Vault extension (implemented, not run live)

The vault wraps the proven hold invoice with two additional mechanisms:

1. **Dual holds.** The buyer's payment and the creator's bond are separate hold invoices with unique payment hashes. The deal moves `AWAITING_PAYMENT → AWAITING_BOND → FUNDS_LOCKED`. The bond funding window is 24 hours and is capped before the deal hold deadline. If it lapses, the payment hold is cancelled and the buyer is refunded.
2. **Commitment-first key flow.** The creator generates a 32-byte key `K` and sets `payment_hash = SHA256(K)`. The invoice uses `hash_algorithm: "sha256"`. The deliverable is AES-256-GCM encrypted under `K`; the manifest commits to the ciphertext hash, plaintext hash, and key commitment. The platform stores `K` encrypted only when delivery is submitted, and reveals it to the buyer only after settlement. The buyer can verify `SHA256(K)` against the invoice before decrypting.

Bond outcomes:

- Delivered + approved: payment settles; bond is cancelled/returned to the creator; key revealed.
- Delivery deadline missed with no delivery: payment hold is cancelled (buyer refunded) and the funded bond is seized, then paid to the buyer in a separate Fiber payment.
- Delivered but hold deadline reached without approval: payment is refunded; bond returns to the creator.
- Missing, expired, or prematurely paid bond: `ADMIN_ALERT`; the worker does not guess.

The full design, including failure modes and open questions, is in [`docs/vault.md`](vault.md). No dual-hold or encrypted-delivery round trip has been executed on testnet.

### What was actually proven

The spike in `docs/fiber.md` proves:

- `new_invoice` with `payment_hash` only.
- `send_payment` → `Inflight` → invoice `Received`.
- `settle_invoice` → `Paid`; buyer payment `Success`.
- `cancel_invoice` → `Cancelled`; buyer payment `Failed`; balances restored.
- Unpaid invoice → `Expired`.
- 7-day `final_expiry_delta` → ~172-hour held TLC; cancel still works.

### Critical behavior

A paid hold does **not** auto-expire at the invoice’s `expiry_time`. A 30-second invoice was still `Received` at 35 seconds. After `Received`, the app owns the refund deadline and must call `cancel_invoice` at `hold_deadline_at`.

### What is not implemented

- No route or worker calls `new_invoice`, `send_payment`, `settle_invoice`, or `cancel_invoice`. `src/server/fiber/client.ts` exposes typed helpers; `src/server/fiber/holdInvoice.ts` uses them for create/settle/cancel/inspect, but only `checkFiberHealth()` is called by the running API.
- No route or worker issues the second bond hold invoice, returns it, or seizes it. `bondPolicy.ts` and `reconcile.ts` decide what should happen; nothing executes those decisions.
- Preimage generation and AES-256-GCM encryption exist in `src/server/fiber/preimage.ts`; encrypted preimages are not yet stored in Postgres or retrieved by a route/worker.
- Encrypted delivery exists in `src/server/delivery/encryptedDelivery.ts`; there is no upload/download route, object storage, or live key-reveal flow.
- No worker polls invoices or enforces the hold deadline. Settlement polling exists only inside `settleHoldInvoice()` for the duration of that call.
- Bond seizure pays the merchant node first; the separate buyer payout is modeled but not implemented live.
- No RUSD UDT invoice has been created.
- No wallet or node management UI exists.

---

## 7. Deal state machine

`src/server/deals/stateMachine.ts` defines the allowed transitions and guards. The UI’s `?preview=STATE` switcher can display any state; it does not execute these transitions.

| From | To | Actor | Guard |
|---|---|---|---|
| `DRAFT` | `AWAITING_PAYMENT` | `CREATOR` | Required fields valid, amount positive |
| `AWAITING_PAYMENT` | `AWAITING_BOND` | `SYSTEM` | Invoice `Received`, TLC covers the required hold, bond required |
| `AWAITING_PAYMENT` | `FUNDS_LOCKED` | `SYSTEM` | Invoice `Received`, TLC covers the required hold, no bond required |
| `AWAITING_PAYMENT` | `EXPIRED` | `SYSTEM` | Invoice `Expired` |
| `AWAITING_PAYMENT` | `REFUNDED` | `SYSTEM` | Observed hold is too short; cancel immediately |
| `AWAITING_BOND` | `FUNDS_LOCKED` | `SYSTEM` | Payment and bond invoices both `Received` |
| `AWAITING_BOND` | `REFUNDED` | `SYSTEM` | Bond funding deadline reached, cancelled, or expired |
| `AWAITING_BOND` | `REFUNDED` | `CREATOR` | Cancellation allowed, payment not settled |
| `FUNDS_LOCKED` | `DELIVERED` | `CREATOR` | Delivery exists before deadline |
| `FUNDS_LOCKED` | `REFUNDED` | `CREATOR` | Cancellation allowed, invoice not settled |
| `FUNDS_LOCKED` | `REFUNDED` | `BUYER` | Delivery deadline missed and the bond is funded |
| `FUNDS_LOCKED` | `REFUNDED` | `SYSTEM` | Delivery deadline missed or hold deadline reached |
| `DELIVERED` | `RELEASED` | `BUYER` | Buyer approved, invoice `Received` |
| `DELIVERED` | `DISPUTED` | `BUYER` | Within review window |
| `DELIVERED` | `RELEASED` | `SYSTEM` | Review window elapsed, TLC settle buffer available |
| `DISPUTED` | `RELEASED` | `ADMIN` | Evidence supports creator |
| `DISPUTED` | `REFUNDED` | `ADMIN` | Evidence supports buyer |
| `DELIVERED` | `REFUNDED` | `SYSTEM` | Hold deadline reached |

Terminal states: `RELEASED`, `REFUNDED`, `EXPIRED`. `resolveTransition` returns an allowed/blocked result; `assertTransition` throws `InvalidTransitionError` for illegal transitions.

### Reconcile mapping

`src/server/deals/reconcile.ts` maps Fiber observations to actions:

| Deal state | Invoice state | Condition | Action |
|---|---|---|---|
| Any terminal | Any | — | `NOOP` |
| Any | Bond `PAID` | Bond settled before the payment decision | `ADMIN_ALERT` + `ALERT` |
| `AWAITING_PAYMENT` | `RECEIVED` | TLC expiry missing or required hold unknown | `ADMIN_ALERT` |
| `AWAITING_PAYMENT` | `RECEIVED` | TLC already expired | `ADMIN_ALERT` |
| `AWAITING_PAYMENT` | `RECEIVED` | TLC expiry < required hold | `REFUNDED` (`hold_too_short`) |
| `AWAITING_PAYMENT` | `RECEIVED` | Bond required, TLC covers hold | `AWAITING_BOND` + `REQUEST_FUNDING` |
| `AWAITING_PAYMENT` | `RECEIVED` | No bond, TLC covers hold | `FUNDS_LOCKED` |
| `AWAITING_PAYMENT` | `EXPIRED` | — | `EXPIRED` |
| `AWAITING_PAYMENT` | `OPEN` | Past invoice expiry | `EXPIRED` |
| `AWAITING_BOND` | `RECEIVED` | Bond `RECEIVED` | `FUNDS_LOCKED` |
| `AWAITING_BOND` | `RECEIVED` | Bond TLC expired | `ADMIN_ALERT` + `ALERT` |
| `AWAITING_BOND` | `RECEIVED` | Bond cancelled/expired/funding deadline | `REFUNDED` + `RETURN` |
| `AWAITING_BOND` | `PAID` | Payment settled before bond | `ADMIN_ALERT` + `ALERT` |
| `FUNDS_LOCKED` / `DELIVERED` | `RECEIVED` | Required bond missing or expired | `ADMIN_ALERT` + `ALERT` |
| `FUNDS_LOCKED` / `DELIVERED` | `RECEIVED` | TLC expired first | `ADMIN_ALERT` |
| `FUNDS_LOCKED` | `RECEIVED` | Delivery deadline missed, bond funded | `REFUNDED` + `SEIZE` |
| `FUNDS_LOCKED` / `DELIVERED` | `RECEIVED` | Hold deadline reached, TLC still live | `REFUNDED` + `RETURN`/`SEIZE` |
| `DELIVERED` | `PAID` | — | `RELEASED` + `RETURN` |
| `AWAITING_BOND` / `FUNDS_LOCKED` / `DELIVERED` | `CANCELLED` | — | `REFUNDED` + `RETURN` |
| `DISPUTED` | `RECEIVED` / `CANCELLED` | — | `NOOP` (admin path) |

The module is pure decision logic. It does not call Fiber or write to the database. `SEIZE` means settle the bond to the merchant node and then pay the buyer in a separate Fiber payment.

---

## 8. Hold policy and deadlines

`src/server/deals/holdPolicy.ts` computes:

```text
reviewWindowEndsAt   = deliverableDeadlineAt + reviewWindowHours
requiredHoldAt       = max(now + buffer, reviewWindowEndsAt + buffer)
tlcExpiryMinusBuffer = tlcExpiryAt - bufferHours
holdDeadlineAt       = min(reviewWindowEndsAt, tlcExpiryMinusBuffer)
```

If no TLC expiry is known, `holdDeadlineAt` is `reviewWindowEndsAt`, but `canAcceptHold` returns false. The demo factory uses 48 review hours, a 1-hour buffer, and a 7-day final expiry delta.

### Implementation

`docs/fiber.md` §5.2 specifies:

```text
required_hold_at = max(now + 1 hour, deadline + review_window + 1 hour)
if tlc_expiry_at < required_hold_at: cancel_invoice immediately
```

`holdPolicy.ts` implements `requiredHoldAt` and `canAcceptHold`. `reconcile.ts` enforces the result:

- missing or already-expired TLC → `ADMIN_ALERT`;
- TLC earlier than `requiredHoldAt` → `AWAITING_PAYMENT → REFUNDED` (`hold_too_short`);
- expired TLC takes precedence over a refund decision.

Unit tests cover the review window, the TLC-expiry cap, the boundary condition, the missing-TLC case, and the short-hold refund path.

### Bond funding policy

`src/server/deals/bondPolicy.ts` computes the creator's funding window:

```text
bondFundingDeadlineAt = min(now + 24h, holdDeadlineAt)
```

The window is 24 hours by default. It is capped before the deal's hold deadline so the creator cannot fund a bond that would outlive the payment hold. If the deadline passes without a funded bond, the worker refunds the buyer and cancels the bond invoice. Unit tests cover the cap, the default, and boundary timestamps.

---

## 9. Fees and ledger

### Fee basis

All basis points apply to the gross project amount:

| Fee | bps | $750 example |
|---|---:|---:|
| Buyer fee | 450 | $33.75 |
| Creator escrow fee | 300 | $22.50 |
| Total fees | 750 | $56.25 |

The 2% cash-out fee (950 bps total) is a **post-hackathon** model value only. It is not charged, implemented, or shown in the UI.

### Ledger intent (from the build reference)

On payment:

- Debit buyer charge (amount + buyer fee).
- Credit platform fee (buyer margin + creator escrow).
- Credit creator payable (amount − creator escrow).

On refund:

- Reverse the creator payable and platform fee.
- Return the buyer charge, including the 4.5% client fee.

The `LedgerEntryType` enum and `LedgerEntry` model exist, but no ledger-writing code is implemented.

---

## 10. Security and trust boundaries

| Boundary | Current state | Required before real money |
|---|---|---|
| Browser → API | No calls; no CORS | Same-origin proxy or explicit CORS; CSRF protection for cookie auth |
| API → database | Prisma with optional `DATABASE_URL` | Auth, least-privilege DB role, migrations, backups |
| API → Fiber RPC | Health check only; localhost default | Private network, auth, request timeouts, retry policy |
| Preimage | Generate/encrypt service exists; no storage or route wiring | Persist AES-256-GCM ciphertext with a key version; never log or return the preimage to the browser before settlement |
| Bond seizure | Funds settle to the merchant node first; buyer payout is a separate payment | Persist each leg, alert on partial failure, and reconcile manually |
| Encrypted delivery | AES-GCM implementation and manifest validation exist; no storage or route wiring | Store ciphertext out of band, serve it only after key release, verify hashes on download |
| Fiber node keys | Testnet keys under gitignored `scripts/fiber-spike/node-*` | Separate production keys; secret manager; rotation |
| Deal access | No auth; public ID is the only lookup key | Creator sessions, buyer link tokens, rate limits, audit trail |
| Idempotency | `Idempotency-Key` middleware persists reservations and responses; one delivery per deal is enforced by a unique index | Extend keys to webhook receivers and add rate limits |
| Logging | Pino; no PII policy | Redact emails, tokens, preimages, and RPC credentials |

### No smart contracts

There is no contract layer to audit. The escrow primitive is a Fiber hold invoice. Do not add contract addresses or ABIs to this repository without an actual deployment.

---

## 11. Dependencies and constraints

- **Node.js 22.12+** — required by Vitest 5; Node 24 is tested.
- **Prisma 6.19.3** — pinned intentionally. `npm audit` reports 4 high-severity advisories in Prisma 6 dev tooling; the suggested fix is a Prisma 7 major upgrade.
- **RUSD decimals** — testnet RUSD uses 8 decimals (`RUSD_DECIMALS = 8`), confirmed by the 2026-11-05 faucet output (`20 RUSD = 2,000,000,000` base units) and the official Fiber guide. The RUSD settlement leg remains unproven. See `docs/fiber.md` §6 and `src/features/deals/constants.ts`.
- **No migrations gap** — the initial migration is committed. `prisma db push` remains the quickest disposable-schema path; production should use `prisma migrate deploy`.
- **No production server build** — the API runs TypeScript through `tsx`. Add a build step or process manager for deployment.
- **No CORS** — local Vite development uses a same-origin `/api` proxy for the limited UI integration. Add explicit CORS or keep a same-origin deployment before expanding browser API access.

---

## 12. Known gaps

1. UI → API integration is absent.
2. API → Fiber integration is absent.
3. RUSD channel and UDT invoice lifecycle are unproven.
4. The dual-hold vault flow and encrypted delivery are unit-tested but have not been run against live Fiber nodes.
5. Hold, bond, and reconcile decisions exist, but no worker polls invoices or enforces the deadlines.
6. No rate limiting, CSRF-specific protection, or production audit pipeline. M-Pesa sandbox payout, card checkout, KYC, and mainnet settlement are explicitly post-hackathon and are not in the UI.
7. The committed migration has not been applied to a live database here; no seed or ledger-writing code exists.
8. No public deployment, demo video, CI/CD, or E2E suite.

These gaps are intentional for this prototype and are disclosed in the README. They should be resolved in the order above before handling real money.
