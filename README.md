<div align="center">

# Holdly

**Escrow links for cross-border creative work. Held until delivered.**

Escrow without a smart contract: two Fiber hold invoices, a committed delivery key, and a buyer who verifies the file before keeping it.

[Live demo](https://holdly.pages.dev) · [Demo video](demo/holdly-demo.mp4) · [Verify the evidence](#evidence-you-can-check)

![Tests](https://img.shields.io/badge/tests-287%20passing-146C43)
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

[Landing](docs/assets/screenshots/landing.png) · [Sign-up](docs/assets/screenshots/signup.png) · [Checkout open](docs/assets/screenshots/checkout-open.png) · [Checkout paying](docs/assets/screenshots/checkout-paying.png) · [Invoice received](docs/assets/screenshots/checkout-paid.png) · [Bond funded](docs/assets/screenshots/bond-funded.png) · [Delivered](docs/assets/screenshots/delivered.png) · [Released](docs/assets/screenshots/released.png) · [Verified download](docs/assets/screenshots/download-verified.png) · [Live receipt](docs/assets/screenshots/live-receipt.png)

All ten are frames from the recorded run of deal `YE7TEUDTULDL`, not mockups.
The step-by-step walkthrough, including which steps are assisted, is in
[docs/demo-journey.md](docs/demo-journey.md).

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

## Run it

### 1. UI only — 2 minutes, no database

```bash
git clone https://github.com/zynorr/holdly && cd holdly
npm ci
npm run dev            # http://localhost:3000
```

Landing page, demo gallery, and every fixture state work offline.

### 2. Full lifecycle, no Fiber node and no chain — 10 minutes

Recommended for reviewers. Only the Fiber gateway is simulated; the vault
service, database, preimage encryption, artifact storage, worker, and browser
crypto are the real implementations.

```bash
cp .env.simulated.example .env      # then fill three values (below)
npm run db:migrate
npm run dev:server                  # API on :3002
npm run dev                         # UI on :3000 (second terminal)
```

Fill in `.env`:

```bash
node -e "console.log('PREIMAGE_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('VAULT_OPERATOR_TOKEN=' + require('crypto').randomBytes(32).toString('hex'))"
# DATABASE_URL: any PostgreSQL. Neon's free tier needs no card.
```

Then: sign up → create a deal → **Prepare payment hold** (save the key shown once)
→ open the buyer link → **Pay (simulated settlement)** → create and pay the bond
→ upload a file with the key → approve as buyer → download and verify.

`GET /api/health` returns `fiberMode: "simulated"` and the checkout labels the
button accordingly, so a simulated run cannot be mistaken for a live one.

### 3. Real CKB testnet — 45–90 minutes

```bash
npm run testnet:setup               # downloads Fiber v0.10.1 + ckb-cli for your OS
npm run testnet:node -- merchant    # terminal 1
npm run testnet:node -- buyer       # terminal 2
```

Fund both addresses from https://faucet.nervos.org, open a buyer→merchant
channel, then set `FIBER_RPC_URL` / `FIBER_BUYER_RPC_URL` and keep `FIBER_MODE=fiber`.

### Checks

```bash
npm run lint && npm test && npm run build
npm run check:testnet               # database, Fiber, storage, keys, auth
```

Setup detail: [`docs/run-locally.md`](docs/run-locally.md). Live walkthrough:
[`docs/testnet-runbook.md`](docs/testnet-runbook.md).

## Evidence you can check

Nothing below is a screenshot of a claim. Each item can be re-derived.

### On-chain: the channel that carried the escrow payments

Checked with `get_transaction` against the public testnet node: status `committed`,
block `0x0549c11a18eab29d1f05b85f12c882037e7f938dccab5896287c8f0a5a2e60d3`.

| Field | Value |
|---|---|
| Network | CKB **testnet** |
| Channel funding transaction | `0x9558944128331e6fc141aba8c4994dab48043374aaa58bad3d32fe0c887a6037` |
| Committed in block | `0x0549c11a18eab29d1f05b85f12c882037e7f938dccab5896287c8f0a5a2e60d3` |
| Channel outpoint (both nodes) | `0x95589441…037000000000` — output 0, **600 CKB**, locked by Fiber's funding script |
| Channel id (both nodes) | `0x46ebe88dc6bd2387246c1b8c69853fa0d1ff771e5acd8f47bfc3c2141770a0eb` |
| Explorer | https://explorer.nervos.org/transaction/0x9558944128331e6fc141aba8c4994dab48043374aaa58bad3d32fe0c887a6037 |

Decoding that transaction shows output 0 paying 600 CKB to Fiber's funding lock
(`0x6c67887f…`), with change to both node addresses — and `list_channels` on both
nodes reports exactly that outpoint as the live channel. So the hash is not a
transfer that merely looks related; it is the funding output the running nodes
settle against.

### Commitment-first key: verify with one command

Deal `8CN8ZMFSHYXJ` released $1.00 of escrowed value and revealed this delivery
key. The invoice was created **before** the creator ever submitted the file, from
the hash only:

```bash
node -e "const c=require('crypto');const k=Buffer.from('7d28455ce4e4c47611a2e61a04487bb9fed84e1bf750e0131c50d44d96a2ffd6','hex');console.log(c.createHash('sha256').update(k).digest('hex'))"
```

```
c145d77f7fea41d5f417a46f17469701d6a877d91352bf7a3fc0af02a4b09d67
```

That is exactly the deal's payment hash:

| Field | Value |
|---|---|
| Deal | `8CN8ZMFSHYXJ` — RELEASED, bond returned |
| Delivery key (published) | `0x7d28455ce4e4c47611a2e61a04487bb9fed84e1bf750e0131c50d44d96a2ffd6` |
| `SHA-256(key)` = payment hash | `0xc145d77f7fea41d5f417a46f17469701d6a877d91352bf7a3fc0af02a4b09d67` |

The server only ever stored `SHA-256(key)`. It could not have produced the file or
the key before release, which is what makes "held until delivered" verifiable
rather than promised.

### Fiber invoice: still resolvable on the merchant node

```bash
npm run evidence
```

Queries the running merchant node for the invoices behind the published deals and
prints their state. Expected when the operator's node is up:

```
8CN8ZMFSHYXJ  PAYMENT  0xc145d77f…9d67  Paid      sha256(delivery key) matches
```

The same command prints a clear message when the node is not reachable — the
hashes are real either way; only live lookup needs the node.

### Recorded live run

`docs/testnet-runbook.md` lists the states a deal passed through on testnet
(`AWAITING_PAYMENT → AWAITING_BOND → FUNDS_LOCKED → DELIVERED → RELEASED`) with
the timestamps recorded by the worker.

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
    fiber/              typed RPC client, hold invoice, preimages, simulated gateway
prisma/                 schema, migrations, seed
functions/api/          Pages proxy to the API
deploy/                 Linux host bundle (Caddy, systemd, cloud-init)
docs/                   architecture, API, security, Fiber, vault, runbooks
scripts/                node setup, evidence, host launchers, operator utilities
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

| Document | Why read it |
|---|---|
| [architecture.md](docs/architecture.md) | Components, data model, state machine, trust boundaries |
| [api.md](docs/api.md) | Endpoints, auth model, idempotency, rate limits, errors |
| [security.md](docs/security.md) | Authentication, secrets, data handling, known gaps |
| [vault.md](docs/vault.md) | Dual holds and the commitment-first key, in depth |
| [fiber.md](docs/fiber.md) | Fiber behaviour, public nodes, release builds, RUSD findings |
| [run-locally.md](docs/run-locally.md) | The three run modes in detail |
| [testnet-runbook.md](docs/testnet-runbook.md) | Live CKB walkthrough and recorded states |
| [reviewer-guide.md](docs/reviewer-guide.md) | Code tour and the questions a judge is likely to ask |
| [demo-journey.md](docs/demo-journey.md) | One complete journey, where Fiber is used, and what is assisted |
| [cloudflare-pages.md](docs/cloudflare-pages.md) | UI hosting with a same-origin API proxy |
| [tailnet-hosting.md](docs/tailnet-hosting.md) | Running the API beside Fiber on the operator host |

## Team and links

Solo submission by [`@zynorr`](https://github.com/zynorr). Demo video: [holdly-demo.mp4](demo/holdly-demo.mp4) — 3:21, a live screen recording of deal `YE7TEUDTULDL` from sign-up to verified download, with a voiceover that names the one assisted step.

[Live demo](https://holdly.pages.dev) · [Repository](https://github.com/zynorr/holdly) · [Evidence](#evidence-you-can-check)

## Closing

Two hold invoices, a committed delivery key, and a buyer who can verify the file before keeping it — implemented, tested, and exercised on CKB testnet. The remaining work is written down, not hidden.
