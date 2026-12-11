<div align="center">

# Holdly

**Escrow links for cross-border creative work. Held until delivered.**

Escrow without a smart contract: two Fiber hold invoices, a committed delivery key, and a buyer who verifies the file before keeping it.

[Live demo](https://holdly.pages.dev) · [Demo video](demo/holdly-demo.mp4) · [Docs](docs/README.md) · [Demo guide](docs/demo-guide.md) · [Reviewer guide](docs/reviewer-guide.md)

![Tests](https://img.shields.io/badge/tests-267%20passing-146C43)
![Network](https://img.shields.io/badge/network-CKB%20testnet-B33F16)
![License](https://img.shields.io/badge/license-MIT-14100E)

</div>

> **Testnet only** — no mainnet, no real money. Card, KYC, M-Pesa and RUSD are not implemented.
> The live API runs beside two Fiber nodes on the operator's machine; fixture pages work even when it is offline.

## What it is

Holdly is escrow for freelance work paid across borders. The buyer's payment and the creator's 15% bond are held in two **Fiber hold invoices** on CKB, and the deliverable stays encrypted until release.

Fiber is Nervos' payment-channel network. A hold invoice locks the payer's funds until the merchant settles with the preimage (the secret whose hash is the invoice's payment hash) or cancels to refund. Holdly keeps the escrow rules in one vault service, so no smart contract is deployed per deal: escrow costs a payment, not a deployment.

## The problem

Freelancers and clients agree on one rule — payment after delivery — but neither can move first safely.

- **Platform escrow** takes custody: fees, payout delays, account requirements, and disputes decided by someone else.
- **Contract escrow** removes custody but adds a wallet, gas, a deployed contract and bytecode review per deal.

The people affected are independent designers, developers, writers and small studios paid across borders. The amounts are usually too small to justify a lawyer and too large to write off.

## Our solution

Four decisions carry the product:

1. **Both sides have money at stake.** The buyer's payment and the creator's 15% bond are separate holds. A creator who never delivers loses the bond; nothing starts until the buyer pays.
2. **The merchant cannot settle unilaterally.** The payment invoice is created with a payment hash and no preimage. Only the release path supplies it, and it must hash to the invoice's payment hash.
3. **The work is sealed before delivery.** The creator encrypts with a random key `K`, commits `SHA-256(K)` when preparing the hold, and uploads only ciphertext. Release reveals `K`; the buyer checks the commitment and decrypts locally.
4. **Every outcome is defined.** Approve, 48-hour auto-release, dispute, refund, seizure — each is a state transition with an actor and a guard, not an operator's default judgement.

The rules live in `src/server/deals/vaultService.ts`; the sequence diagram below shows the order they run in.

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
| Buyer approve / dispute (reason + evidence references) / verified download | `POST /vault/approve`, `BuyerDeliveryCard.tsx` |
| Printable live receipts from real invoice data | `ReceiptPage`, `buildLiveReceipt` |
| Operator console, including the open-dispute queue | `/admin`, `GET /operator/disputes` |
| Reconcile worker: bond issue, `FUNDS_LOCKED`, refunds, alerts, 48h auto-release | `reconcileWorker.ts` |
| Idempotency and a strict readiness contract | `idempotency.ts`, `readiness.ts` |

**Not built:** notifications, CSRF middleware, general read rate limiting beyond auth and the hosted payer, evidence file uploads, RUSD, M-Pesa, card checkout, KYC, mainnet. See [Status](#status-and-limitations).

## Screenshots

Real captures from the deployed app (deal `8IERNYRSCU8T`). Prefer motion? Watch the [3-minute demo](demo/holdly-demo.mp4), recorded live in the product with a voiceover:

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

Full lifecycle with **no Fiber node and no chain** (recommended for reviewers):

```bash
cp .env.simulated.example .env    # set DATABASE_URL, PREIMAGE_ENCRYPTION_KEY, VAULT_OPERATOR_TOKEN
npm run db:migrate
npm run dev:server                 # API on :3002
npm run dev                        # UI on :3000
```

`FIBER_MODE=simulated` swaps only the Fiber gateway; the vault service, database,
preimage encryption, artifact storage, and browser crypto are the real code.
See [run-locally.md](docs/run-locally.md) for the 8-step walkthrough.

With a real API and database (live Fiber nodes required):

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
| Dispute evidence references and the operator queue | Working; text/links only, no file uploads |
| Hosted payment and bond funding | Working; shared testnet wallet, capped by `HOSTED_PAY_MAX_USD_CENTS`, 5 attempts/min/deal/IP, optional deal allowlist |
| Browser encryption → R2 → verified download | Working in the deployed run |
| Live receipts | Working for creators and buyers; print to PDF via browser |
| 48h auto-release | Working; observed live by backdating a delivered deal past the window |
| Dispute evidence | Reason plus free-text links; file uploads are not supported |
| Notifications, CSRF hardening, read rate limiting outside auth | **Not implemented** (auth, hosted pay, and sensitive mutations are covered) |
| Audit trail | Working: logins, deal release, refunds, seizure, and dispute actions write to `AuditEvent` |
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
| [deployment.md](docs/deployment.md) | Deployment shape and checklist |
| [google-cloud.md](docs/google-cloud.md) | Always Free `e2-micro` host (runs Fiber too) |
| [digitalocean.md](docs/digitalocean.md) | Droplet host with the `deploy/` bundle |
| [cloudflare-pages.md](docs/cloudflare-pages.md) | UI hosting with a same-origin proxy |

## Team and links

Solo submission by [`@zynorr`](https://github.com/zynorr). Demo video: [holdly-demo.mp4](demo/holdly-demo.mp4) (3 minutes, screen recording + voiceover).

[Live demo](https://holdly.pages.dev) · [Repository](https://github.com/zynorr/holdly) · [Docs index](docs/README.md)

## Closing

Two hold invoices, a committed delivery key, and a buyer who can verify the file before keeping it — implemented, tested, and exercised on CKB testnet. The remaining work is written down, not hidden.
