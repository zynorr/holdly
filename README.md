<div align="center">

# Holdly

**Escrow links for cross-border creative work. Held until delivered.**

Buyer pays a CKB Fiber hold invoice. Creator posts a 15% bond. The deliverable stays encrypted until release; the buyer then verifies and decrypts it locally.

[Live demo](https://holdly.pages.dev) · [Docs](docs/README.md) · [Demo guide](docs/demo-guide.md) · [Reviewer guide](docs/reviewer-guide.md)

![Tests](https://img.shields.io/badge/tests-267%20passing-146C43)
![Network](https://img.shields.io/badge/network-CKB%20testnet-B33F16)
![License](https://img.shields.io/badge/license-MIT-14100E)

</div>

> **Testnet only** — no mainnet, no real money. Card, KYC, M-Pesa and RUSD are not implemented.
> The live API runs beside two Fiber nodes on the operator's machine; fixture pages work even when it is offline.

## What it is

Holdly is a working escrow product for freelance deliverables. It uses two **Fiber hold invoices** and a **committed delivery key** instead of a deployed smart contract. Fiber is Nervos' payment-channel network on CKB; a hold invoice locks the payer's funds until the merchant settles with a preimage or cancels to refund.

A creator creates a deal and shares a capability link. The buyer's payment and the creator's bond stay locked until delivery, approval, refund, or seizure. All money paths run through one vault service with tests.

## The problem

- The client will not pay before seeing the work; the creator will not hand it over before being paid.
- Platform escrow adds fees, payout delays, account requirements and custody risk.
- Smart-contract escrow needs a wallet, gas and bytecode review most freelancers will never do.

The users are independent designers, developers, writers and small studios working with clients in another country — amounts too small for a lawyer, too large to lose.

## Our solution

1. Creator creates a deal; the link is `/d/<publicId>#k=<token>`, and only `SHA-256(token)` is stored.
2. Buyer pays a hold invoice created with a **payment hash only**. The merchant cannot settle it without the preimage; it can cancel it to refund.
3. Creator funds a separate **15% bond** hold. A creator who never delivers loses it.
4. Creator uploads AES-256-GCM ciphertext. The key `K` was committed earlier as `SHA-256(K)`.
5. Buyer approves: payment settles, bond returns, `K` is revealed. The buyer downloads the ciphertext, verifies commitment, ciphertext hash, AES-GCM tag, plaintext hash and size, then saves the file.
6. If the buyer does nothing, the worker releases after the **48-hour review window** when at least one hour of TLC life remains. A dispute or an operator stops that path.

No contract is deployed. The escrow rules live in `src/server/deals/vaultService.ts`, which keeps the surface small enough to review.

## What works

| Capability | Evidence |
|---|---|
| Creator sign-up, scrypt passwords, hashed DB sessions, httpOnly cookie | `src/server/auth/` |
| Buyer capability links with rotation and expiry | `buyerToken.ts`, `dealAccess.ts` |
| Deals with a default 15% bond, scoped to the creator | `POST /api/deals` |
| Commitment-first payment hold and separate bond hold | `vaultService.ts` |
| Live checkout with a real Fiber invoice and polling | `LiveCheckoutPage.tsx` |
| Hosted testnet payer for payment and bond (capped, idempotent) | `POST /vault/pay`, `hostedPayment.ts` |
| Encrypted delivery, one per deal, 10 MiB cap | `src/lib/encryptedDelivery.ts` |
| Buyer approve / dispute / verified download | `POST /vault/approve`, `BuyerDeliveryCard.tsx` |
| Printable live receipts from real invoice data | `ReceiptPage`, `buildLiveReceipt` |
| Operator release, refund, seizure, payout, dispute resolution | `/admin`, `vaultRouter.ts` |
| Reconcile worker: bond issue, `FUNDS_LOCKED`, refunds, alerts, 48h auto-release | `reconcileWorker.ts` |
| Idempotency and a strict readiness contract | `idempotency.ts`, `readiness.ts` |

**Not built:** notifications, rate limiting, CSRF middleware, audit-event writer, dispute evidence upload, RUSD, M-Pesa, card checkout, KYC, mainnet. See [Status](#status-and-limitations).

## Screenshots

Real captures from the deployed app (deal `8IERNYRSCU8T`):

[Landing](docs/assets/screenshots/landing.png) · [Sign-up](docs/assets/screenshots/signup.png) · [Checkout open](docs/assets/screenshots/checkout-open.png) · [Checkout paid](docs/assets/screenshots/checkout-paid.png) · [Bond funded](docs/assets/screenshots/bond-funded.png) · [Delivered](docs/assets/screenshots/delivered.png) · [Released](docs/assets/screenshots/released.png) · [Verified download](docs/assets/screenshots/download-verified.png) · [Live receipt](docs/assets/screenshots/live-receipt.png)

## How it works

```mermaid
sequenceDiagram
    actor C as Creator
    actor B as Buyer
    participant UI as React UI
    participant A as Express API
    participant W as Worker
    participant M as Fiber merchant
    participant P as Fiber payer

    C->>UI: Create deal
    UI->>A: POST /deals
    A-->>C: publicId + buyer token
    C->>UI: Prepare hold
    UI->>A: POST /vault/payment-hold { SHA-256(K) }
    A->>M: new_invoice(payment_hash)
    C->>B: Share /d/<id>#k=<token>
    B->>UI: Pay from shared wallet
    UI->>A: POST /vault/pay
    A->>P: send_payment(invoice)
    P->>M: hold TLC
    W->>M: get_invoice, list_channels
    W->>M: new_invoice(bond)
    W->>DB: AWAITING_BOND
    C->>UI: Fund bond
    W->>DB: FUNDS_LOCKED
    C->>UI: Upload ciphertext
    UI->>A: POST /vault/delivery
    B->>UI: Approve
    UI->>A: POST /vault/approve
    A->>M: settle_invoice(K)
    B->>UI: Download + verify locally
```

Two details matter: the merchant cannot settle without `K`, and the payer is a **separate node** (`FIBER_BUYER_RPC_URL`) from the merchant that issued the invoice.

## Architecture

```mermaid
flowchart LR
    UI[React SPA] --> CF[Cloudflare Pages<br/>+ /api proxy]
    CF --> TS[Tailscale Funnel] --> API[Express API]
    UI --> CRYPTO[WebCrypto AES-256-GCM]
    API --> DB[(PostgreSQL / Neon)]
    API --> S3[(Private R2 / S3)]
    API --> M[Fiber merchant]
    API --> P[Fiber payer]
    W[Reconcile worker] --> M
    W --> DB
    P <--> M
```

The API owns the state machine, validation, and authorization. PostgreSQL is the durable vault; object storage holds ciphertext only. Fiber hold invoices carry the escrow semantics; no contract is deployed.


## Stack

| Layer | Used |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind 4, React Router 7 |
| Backend | Node 22.12, Express 4, Zod 4, Prisma 6 |
| Data | PostgreSQL (Neon) |
| Chain | CKB testnet, Fiber `v0.10.1` hold invoices |
| Crypto | WebCrypto AES-256-GCM, SHA-256, scrypt |
| Storage | Cloudflare R2 (S3 API) or filesystem locally |
| Deploy | Cloudflare Pages + Pages Function; Tailscale Funnel or Render for the API |
| Tests | Vitest, GitHub Actions |

## Quickstart

```bash
git clone https://github.com/zynorr/holdly && cd holdly && npm ci
npm run dev -- --port 3003        # fixture UI, no database needed
```

With an API and database:

```bash
cp .env.example .env               # set DATABASE_URL, PREIMAGE_ENCRYPTION_KEY, VAULT_OPERATOR_TOKEN
npm run db:migrate
npm run dev:server                 # API on :3002
npm run worker:reconcile           # second terminal
```

Live Fiber path (API must reach the nodes):

```bash
npm run testnet:host               # API on :8443 + worker, loads .env.render
tailscale funnel --bg --yes 8443
```

Set `HOSTED_PAY_ENABLED=true` to let reviewers pay and fund the bond with one click from the shared testnet wallet.

```bash
npm run lint && npm test && npm run build
npm run check:testnet              # DB, Fiber, storage, keys, auth
```

Setup detail and troubleshooting: [`docs/development.md`](docs/development.md). Live walkthrough: [`docs/testnet-runbook.md`](docs/testnet-runbook.md).

## Repository layout

```text
src/
  pages/                landing, dashboard, checkout, status, receipt, admin, demo
  components/holdly/    bond panel, delivery card, buyer download, stepper
  lib/                  API client, WebCrypto delivery, safe redirects
  server/
    auth/               scrypt, hashed sessions, cookies, buyer capability
    deals/              vault service, state machine, reconcile, hosted payer
    delivery/           manifest + S3/filesystem stores
    fiber/              typed RPC client, hold invoice, preimages
prisma/                 schema, migrations, seed
functions/api/          Pages proxy to the API
docs/                   overview, architecture, demo, development, security, API, runbooks
scripts/                testnet host, payments, readiness, operator utilities
```


## Status and limitations

| Area | Status |
|---|---|
| Accounts, capability links, dual holds, delivery, approve/refund/seize, disputes | Working; covered by tests and live runs |
| Hosted payment and bond funding | Working; shared testnet wallet, capped by `HOSTED_PAY_MAX_USD_CENTS` |
| Browser encryption → R2 → verified download | Working in the deployed run |
| Live receipts | Working (creator-side, print to PDF via browser) |
| 48h auto-release | Implemented and tested; **not observed live** (needs a 48h wait) |
| Dispute evidence | Text reason only; no upload |
| Notifications, rate limiting, CSRF, audit writer | **Not implemented** |
| RUSD, M-Pesa, card checkout, KYC, mainnet | **Not implemented** |
| Hosting | Live API depends on the operator machine staying awake |

The API never receives plaintext: it stores ciphertext, manifest, hashes and an encrypted preimage. The buyer verifies the reveal locally before saving the file.

## Docs

| Document | Why |
|---|---|
| [overview.md](docs/overview.md) | Users, scope, workflows |
| [architecture.md](docs/architecture.md) | Components, data model, state machine |
| [demo-guide.md](docs/demo-guide.md) | Five-minute walkthrough |
| [development.md](docs/development.md) | Setup, scripts, troubleshooting |
| [security.md](docs/security.md) | Auth, secrets, data handling, gaps |
| [api.md](docs/api.md) | Endpoints, errors, idempotency |
| [vault.md](docs/vault.md) | Dual holds and delivery-key deep dive |
| [fiber.md](docs/fiber.md) | Fiber behaviour and live evidence |
| [testnet-runbook.md](docs/testnet-runbook.md) | Live CKB walkthrough |
| [reviewer-guide.md](docs/reviewer-guide.md) | Code tour for judges |

## Team and links

Solo submission by [`@zynorr`](https://github.com/zynorr). Demo video: not recorded yet.

[Live demo](https://holdly.pages.dev) · [Repository](https://github.com/zynorr/holdly) · [Docs index](docs/README.md)

## Closing

Two hold invoices, a committed delivery key, and a buyer who can verify the file before keeping it — implemented, tested, and exercised on CKB testnet. The remaining work is written down, not hidden.

