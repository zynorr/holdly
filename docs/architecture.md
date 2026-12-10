# Architecture

> **Scope:** a testnet prototype, described as it exists today. No mainnet, no real money, no card/M-Pesa/RUSD rails. The CKB dual-hold path has been run end to end on Fiber `v0.10.1` and Neon PostgreSQL.

## 1. System context

```mermaid
flowchart TB
  subgraph Browser
    Creator["Creator workspace<br/>session cookie"]
    Buyer["Buyer deal page<br/>capability token in #fragment"]
    Operator["Operator console<br/>operator token"]
  end

  subgraph API["Express API (Node 22)"]
    Auth["Auth + sessions"]
    Deals["Deal + vault routes"]
    Idem["Idempotency middleware"]
    Ready["/api/health · /api/ready"]
  end

  subgraph Data
    PG[("PostgreSQL / Neon")]
    Store["Encrypted artifacts<br/>filesystem (default) or S3-compatible"]
  end

  subgraph Fiber
    Merchant["Merchant node<br/>issues/settles hold invoices"]
    BuyerNode["Buyer node / test payer"]
    CKB[("CKB testnet")]
  end

  Creator --> Auth
  Creator --> Deals
  Buyer --> Deals
  Operator --> Deals
  Deals --> Idem
  Deals --> PG
  Deals --> Store
  Deals --> Merchant
  Merchant <--> CKB
  BuyerNode <--> Merchant
  BuyerNode <--> CKB
  Worker["Reconcile worker"] --> PG
  Worker --> Merchant
```

The browser never talks to Fiber. The API and worker own the Fiber RPC connection. The merchant node is the invoice issuer; the buyer node or a tester's wallet pays.

## 2. Components

| Component | Path | Responsibility |
|---|---|---|
| SPA shell + routes | `src/App.tsx`, `src/components/holdly/AppShell.tsx` | 11 routes + 404, navigation, testnet banner |
| Landing / demo | `src/pages/LandingPage.tsx`, `DemoGalleryPage.tsx` | Product story; nine fixture states |
| Creator workspace | `DashboardPage`, `CreateDealPage`, `CreatorDealDetailPage` | Sessions, live deal list, drafts, payment/bond/delivery |
| Buyer surfaces | `PublicDealPage`, `LiveCheckoutPage`, `ClientStatusPage` | Scope, invoice, approve/dispute, download/decrypt |
| Operator console | `AdminPage` | Release, refund, seize, bond payout, dispute resolution |
| Fee/bond domain | `src/features/deals/money.ts`, `bond.ts`, `constants.ts` | Integer-cent fees, 15% default bond, 7.5% all-in |
| Browser crypto | `src/lib/encryptedDelivery.ts` | AES-256-GCM encrypt/decrypt, manifest + hash checks |
| API client | `src/lib/api.ts` | Sessions, capability header, vault actions, operator actions |
| Auth | `src/server/auth/` | scrypt hashes, hashed sessions, httpOnly cookie, login routes |
| Deal + vault HTTP | `src/server/deals/router.ts`, `vaultRouter.ts` | Endpoints, validation, authorization, idempotency |
| Vault lifecycle | `vaultService.ts`, `prismaVaultRepository.ts` | Dual holds, delivery, release, refund, seizure, disputes |
| Access control | `buyerToken.ts`, `dealAccess.ts` | Buyer capability hash, creator/buyer authorization |
| Fiber | `src/server/fiber/` | JSON-RPC client, hold invoices, preimages, public-node constants |
| Reconcile | `reconcileWorker.ts`, `reconcile.ts`, `holdPolicy.ts`, `bondPolicy.ts` | Observe Fiber, decide transitions, alert on inconsistency |
| Delivery/storage | `src/server/delivery/` | Manifest schema, filesystem and S3-compatible stores |
| Readiness/idempotency | `src/server/readiness.ts`, `idempotency.ts` | `/api/ready` contract and request replay |
| Database | `prisma/schema.prisma`, migrations | 13 models, indexes, one-delivery constraint |

## 3. Actors and authorization

| Actor | Credential | What it can do |
|---|---|---|
| Creator | httpOnly `holdly_session` cookie issued by `/signup` or `POST /api/auth/login` | List/create own deals, prepare payment hold, create bond hold, submit delivery, read vault |
| Buyer | 32-byte capability token in the URL fragment, sent as `x-holdly-buyer-token` | Read deal/vault, approve, open dispute, fetch key/artifact after release |
| Operator | `x-holdly-operator-token` header | Release, refund, seize, bond payout, resolve dispute |
| Automation | `Authorization: Bearer <CREATOR_API_TOKEN>` (optional testnet fallback) | Same as creator |

Rules:

- A public deal ID alone is not authorization; live reads require a buyer capability or the owning creator.
- Buyer mutations never accept a creator session.
- Only SHA-256 hashes of session and buyer tokens are stored.
- The capability is rotated with `POST /api/deals/:publicId/buyer-token`; the previous link stops working.

## 4. Data model

| Model | Purpose | Key details |
|---|---|---|
| `User` | Creator/admin identity | `citext` email, scrypt hash |
| `Session` | Browser sessions | SHA-256 token hash, expiry, revocation |
| `CreatorProfile` | Country/bio/payout placeholder | `M_PESA_MOCK` default is legacy |
| `Deal` | Scope, money, bond, buyer capability | USD cents, `bondBps`, token hash/expiry |
| `FiberInvoice` | Payment or bond hold | Unique `(dealId, role)`, payment hash, state, TLC expiry |
| `Preimage` | Encrypted delivery key | AES-GCM ciphertext + key version |
| `Delivery` | One encrypted artifact per deal | Manifest JSON, hashes, file key, **unique dealId** |
| `Dispute` | Buyer dispute + resolution | Reason, status, resolver, note |
| `LedgerEntry` | Money intents | Creator payable, fee, refund, bond events |
| `DealEvent` | Timeline/audit | Written by service/worker |
| `IdempotencyKey` | Request replay | Key, request hash, stored response |
| `AuditEvent` | Reserved | **No writer** |

## 5. Deal state machine

Canonical states: `DRAFT`, `AWAITING_PAYMENT`, `AWAITING_BOND`, `FUNDS_LOCKED`, `DELIVERED`, `DISPUTED`, `RELEASED`, `REFUNDED`, `EXPIRED`.

| From | To | Trigger |
|---|---|---|
| `DRAFT` | `AWAITING_PAYMENT` | Creator creates the commitment-first payment hold |
| `AWAITING_PAYMENT` | `AWAITING_BOND` | Payment `Received`, bond required |
| `AWAITING_PAYMENT` | `FUNDS_LOCKED` | Payment `Received`, no bond required |
| `AWAITING_PAYMENT` | `EXPIRED` / `REFUNDED` | Invoice expired, hold too short, or operator refund |
| `AWAITING_BOND` | `FUNDS_LOCKED` | Bond `Received` |
| `AWAITING_BOND` | `REFUNDED` | Funding deadline missed / cancellation |
| `FUNDS_LOCKED` | `DELIVERED` | Creator submits one encrypted delivery before the deadline |
| `FUNDS_LOCKED` | `REFUNDED` | Deadline missed / cancellation |
| `DELIVERED` | `RELEASED` | Buyer approves; payment settles, bond returns, key reveals |
| `DELIVERED` | `DISPUTED` | Buyer opens a dispute |
| `DELIVERED` | `REFUNDED` | Operator refund / deadline path |
| `DISPUTED` | `RELEASED` / `REFUNDED` | Operator resolves the dispute |

Implementation: `src/server/deals/stateMachine.ts` (allowed transitions), `reconcile.ts` (decision table), `vaultService.ts` (execution).

**Important:** release is buyer-driven or operator-driven. The 48-hour review window is modeled and displayed, but there is no automatic release timer yet.

## 6. Dual-hold sequence

```mermaid
sequenceDiagram
  participant C as Creator
  participant A as API
  participant M as Merchant Fiber node
  participant B as Buyer
  participant W as Worker

  C->>A: POST /deals (draft, 15% bond)
  C->>A: POST /vault/payment-hold { SHA-256(K) }
  A->>M: new_invoice(payment_hash, amount, 7d final delta)
  A-->>C: Fiber invoice + buyer link
  B->>M: pays hold invoice
  W->>M: get_invoice → Received
  W->>A: AWAITING_BOND + create bond invoice
  C->>M: pays bond hold
  W->>M: get_invoice → Received
  W->>A: FUNDS_LOCKED
  C->>A: encrypted delivery + manifest
  B->>A: approve
  A->>M: settle_invoice(payment preimage)
  A->>M: cancel bond hold
  A-->>B: RELEASED + key reveal
```

The bond is a second hold invoice. It never increases the buyer total. Seizure is two non-atomic legs: settle the bond to the merchant node, then pay the buyer from it.

## 7. Encrypted delivery

- Creator generates a 32-byte `K` in the browser.
- The payment invoice commits to `SHA-256(K)` as its payment hash.
- The browser encrypts the file with AES-256-GCM using `K` and a fresh 12-byte IV.
- The manifest commits to: key commitment, IV, ciphertext hash/bytes, plaintext hash/size, file name/MIME.
- The API validates the manifest, verifies the key against the payment hash, stores **one** ciphertext object (≤10 MiB), and moves the deal to `DELIVERED`.
- On release, `K` is returned only to a buyer capability; the buyer fetches the ciphertext, verifies every hash, and decrypts locally.

Code: `src/lib/encryptedDelivery.ts`, `src/server/delivery/encryptedDelivery.ts`, `artifactStore.ts`.

## 8. Idempotency and concurrency

- `Idempotency-Key` on `POST /api/*` reserves a row before execution.
- Same key + same method/path/body → replay stored status/body.
- Same key + different request → `409 IDEMPOTENCY_CONFLICT`.
- Concurrent duplicate while the first runs → `409` “already in progress”.
- Handler failure releases the reservation.
- One delivery per deal is enforced by a unique DB index; a duplicate insert maps to `409`.
- `settleHoldInvoice` and `cancelHoldInvoice` are idempotent against already-terminal Fiber states.
- **Gap:** deal status updates are last-write-wins; there is no optimistic `WHERE status = expected` guard.

## 9. Storage and deployment shape

- Default artifact store: local filesystem (`DELIVERY_STORAGE_DIR`), private per-file random keys.
- Production option: S3-compatible store with SigV4, unit-tested against a mock transport.
- API and worker are separate long-running Node processes (`tsx`); worker loop interval default 30s.
- Browser/API should share an origin; there is no CORS middleware.
- `/api/health` = liveness; `/api/ready` = full testnet contract (DB, Fiber, storage, keys, creator/operator auth).

## 10. Trust boundaries and known gaps

| Boundary | Current state |
|---|---|
| Browser → API | Same-origin required; no CORS, no CSRF middleware |
| Buyer access | Capability link is the authorization; no buyer account |
| Operator access | Shared bearer token entered in `/admin`; no operator session |
| Artifact privacy | Private storage, authorized streaming; S3 live config unverified |
| Preimages | Encrypted at rest; never in the general vault projection |
| Abuse controls | **No rate limiting** |
| Audit | `DealEvent` exists; `AuditEvent` has no writer |
| Notifications | None |
| RUSD | Unproven; live path is CKB only |
| Review expiry | Worker releases after the 48h window when at least 1h of TLC settle buffer remains; otherwise it raises `ADMIN_ALERT`. Covered by decision and worker tests; not yet observed live (needs a 48h wait). |
| Dispute evidence | Text reason only; no upload |

## 11. What is intentionally not built

Card checkout, KYC, M-Pesa sandbox payout, fiat on/off-ramps, RUSD channel funding, hosted-LSP wallets, public deployment/CDN, email notifications, and mainnet support. See the README for the reviewer-facing status table.

| `Job` | Reserved | **No writer** |
