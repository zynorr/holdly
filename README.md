<div align="center">

# Holdly

**Escrow links for cross-border creative work. Held until delivered.**

A buyer pays into a CKB Fiber hold invoice, the creator posts a delivery bond, and the deliverable stays encrypted until release. The buyer then downloads the ciphertext, decrypts it locally, and verifies every hash.

[Live demo](https://holdly.pages.dev) · [Documentation](docs/README.md) · [Reviewer guide](docs/reviewer-guide.md) · [Testnet runbook](docs/testnet-runbook.md)

![Tests](https://img.shields.io/badge/tests-265%20passing-146C43)
![Network](https://img.shields.io/badge/network-CKB%20testnet-B33F16)
![License](https://img.shields.io/badge/license-MIT-14100E)

</div>

> **Testnet only.** No mainnet deployment and no real-money transactions. Card checkout, KYC, M-Pesa payout, and RUSD settlement are not implemented.
>
> The live API runs on the operator's machine beside two Fiber testnet nodes. Fixture pages (`/demo`, fixture deal links) work even when that host is offline.

---

## Overview

Holdly is a working escrow product for freelance deliverables, implemented on CKB **Fiber hold invoices** instead of a deployed smart contract. Fiber is Nervos' payment-channel network; a hold invoice locks the payer's funds until the merchant settles with a preimage or cancels to refund. A creator creates a deal and gets a shareable buyer link. The buyer pays into a hold invoice that the merchant node cannot settle on its own. The creator locks a separate 15% bond, submits an encrypted deliverable whose key is committed as `SHA-256(K)`, and the buyer reviews it. Approval settles the payment, returns the bond, and releases `K`; the buyer decrypts the file in the browser and verifies the commitment, ciphertext hash, and plaintext hash before saving it. Refunds, bond seizure, and disputes run through the same vault.

The repository contains the whole product: a React UI, an Express API, a Prisma/PostgreSQL vault, a reconcile worker, a Fiber RPC client, browser-side AES-256-GCM delivery encryption, and tests for the money paths. It has been exercised end to end on CKB testnet.

## The problem

Cross-border freelance work runs on a trust gap:

- **The client** does not want to pay before seeing the work.
- **The creator** does not want to hand over the work before being paid.
- **Platform escrow** solves this by taking custody, but adds fees, payout delays, account requirements, and its own counterparty risk. Disputes are opaque.
- **Smart-contract escrow** solves custody, but needs a deployed contract, a wallet, gas, and bytecode review that most freelancers will never do.

The people affected are independent designers, developers, writers, and small studios working with clients in another country — often for amounts too small to justify a lawyer and too large to lose.

## Our solution

Holdly turns the deal itself into the escrow:

1. A creator creates a deal and shares a capability link. The link carries a 32-byte buyer token in the URL fragment; the database stores only its SHA-256 hash.
2. The buyer pays a **Fiber hold invoice** created with a payment hash but no preimage. The merchant node can settle it only with the preimage, or cancel it to refund.
3. The buyer's payment is not enough on its own, so the creator locks a separate **15% bond** into a second hold invoice. A creator who never delivers loses the bond.
4. The deliverable is encrypted in the creator's browser and uploaded as ciphertext. The key `K` was committed earlier as `SHA-256(K)`, so the buyer can check it before decrypting.
5. On approval, the payment settles, the bond returns, and `K` is revealed. The buyer downloads the ciphertext, verifies the commitment, ciphertext hash, AES-GCM authentication, plaintext hash, and size — then saves the file.
6. If the buyer does nothing, the reconcile worker releases the payment after the 48-hour review window, provided at least one hour of TLC life remains. A dispute or an operator action stops that path.

No smart contract is deployed. The escrow semantics live in the vault service and the Fiber hold invoice, which keeps the surface small and auditable.

## Why this matters

Fiber hold invoices give escrow-like guarantees with fast, low-fee CKB testnet settlement and **no contract deployment**. That makes a per-deal escrow practical for the long tail of freelance work: a $50 logo, a $300 landing page, a $1,000 brand package.

For a creator, the product answers one question: *will I be paid if I hand over the work?* For a buyer: *can I get my money back if the work never arrives?* Holdly answers both with two hold invoices, a bond, and a delivery key that only becomes usable after release.


---

## Glossary

| Term | Meaning in this project |
|---|---|
| **Fiber** | Nervos' payment-channel network on CKB. Payments move off-chain and settle on-chain. |
| **CKB** | Nervos' Layer 1 chain and native asset. Holdly settles testnet CKB. |
| **RUSD** | A stablecoin UDT on CKB. Settlement with RUSD is not implemented here. |
| **Hold invoice** | A Fiber invoice created with a payment hash but no preimage. The payer's funds stay locked until the merchant settles with the preimage or cancels the invoice. |
| **Preimage (`K`)** | The secret whose SHA-256 hash is the invoice's payment hash. Revealing it lets the merchant settle. |
| **TLC** | Time-locked contract: the HTLC-style output that carries a pending payment and expires at a fixed time. |
| **Capability link** | `/d/<publicId>#k=<token>` — the buyer's bearer credential for one deal. |
| **Bond** | A second hold invoice funded by the creator (15% of the deal), returned on release or seized after a missed deadline. |

## Key features

Everything below is implemented in this repository. The **Evidence** column points at the code or test that proves it.

| Feature | What it does | User benefit | Evidence |
|---|---|---|---|
| Creator accounts | Sign-up and sign-in with scrypt-hashed passwords, revocable sessions stored hashed in PostgreSQL, httpOnly cookie | A creator can register, sign in, and only sees their own deals | `src/server/auth/`, `src/pages/SignupPage.tsx` |
| Deal drafts with 15% bond | Every API draft stores amount, deadline, buyer details, and a 15% creator bond | The escrow terms are explicit before anyone pays | `POST /api/deals`, `src/server/deals/dealsService.ts` |
| Buyer capability links | 32-byte token in the URL fragment, only its SHA-256 stored; creator can rotate it | A guessed public ID cannot read a deal or fetch files | `src/server/deals/buyerToken.ts`, `dealAccess.ts` |
| Commitment-first payment hold | Creator generates `K`, commits `SHA-256(K)`, merchant issues a Fiber hold invoice with only the payment hash | Nobody can settle the buyer's payment without the release path | `POST /vault/payment-hold`, `src/server/deals/vaultService.ts` |
| Live checkout | Real Fiber invoice, amount in base units, payment hash, expiry, state | The buyer pays a real testnet invoice, not a mock | `src/pages/LiveCheckoutPage.tsx` |
| Hosted testnet payer | One click pays an open invoice from the shared demo buyer node, capped by `HOSTED_PAY_MAX_USD_CENTS`, idempotent once received | A reviewer can complete payment without running a Fiber CLI | `POST /vault/pay`, `hostedPayment.ts` |
| Delivery bond | Separate Fiber invoice; hosted funding by the owning creator | A creator who walks away loses 15% | `POST /vault/bond-hold`, bond card in `CreatorDealDetailPage` |
| Encrypted delivery | Browser AES-256-GCM, SHA-256 manifest, 10 MiB cap, exactly one delivery per deal | The server never sees plaintext, and the deliverable cannot be swapped later | `src/lib/encryptedDelivery.ts`, `POST /vault/delivery` |
| Buyer approve / dispute | Buyer capability authorizes release or a dispute with a reason | The buyer controls the money after delivery | `POST /vault/approve`, `POST /vault/dispute` |
| Verified download | Buyer fetches the released key and ciphertext, decrypts locally, checks commitment, ciphertext hash, AES-GCM tag, plaintext hash, and size | The buyer can prove the file matches what was committed | `src/components/holdly/BuyerDeliveryCard.tsx` |
| Live receipts | Creator receipt built from real fees, bond, Fiber invoice states, and delivery hashes; print-friendly | Both sides have a settlement record without a PDF service | `ReceiptPage`, `buildLiveReceipt` |
| Operator console | Release, refund, seize bond, pay a seized bond, resolve a dispute with a header token | Every terminal money path is reachable when something goes wrong | `/admin`, `vaultRouter.ts` |
| Reconcile worker | Advances `AWAITING_BOND → FUNDS_LOCKED`, refunds, bond return/seizure, admin alerts, and 48h auto-release | State follows Fiber, not a stale form | `src/server/deals/reconcileWorker.ts` |
| Idempotency | `Idempotency-Key` replays completed mutations and blocks concurrent duplicates | A double click or retry cannot move money twice | `src/server/idempotency.ts` |
| Readiness contract | `/api/ready` checks database, Fiber, storage, preimage key, creator auth, operator auth | A deployment cannot silently claim it is ready | `src/server/readiness.ts` |
| Fixture gallery | Nine deal states rendered without a database | A reviewer can inspect every UI state offline | `/demo`, `src/features/deals/mock-data.ts` |

**Partially implemented or deliberately absent** — stated here so the list above is not over-read: dispute evidence upload (text reason only), notifications, rate limiting, CSRF middleware, audit-event writer, RUSD settlement, M-Pesa payout, card checkout, KYC, and mainnet. See [Status and limitations](#status-and-limitations).

## Product preview

These are real captures from the deployed application during a verified testnet run (deal `8IERNYRSCU8T`). They are linked instead of embedded so the README stays fast; each opens the full-size image.

| Screen | Screenshot |
|---|---|
| Landing page | [landing.png](docs/assets/screenshots/landing.png) |
| Creator sign-up | [signup.png](docs/assets/screenshots/signup.png) |
| Buyer checkout — invoice open | [checkout-open.png](docs/assets/screenshots/checkout-open.png) |
| Checkout after the hosted payment | [checkout-paid.png](docs/assets/screenshots/checkout-paid.png) |
| Bond funded, funds locked | [bond-funded.png](docs/assets/screenshots/bond-funded.png) |
| Encrypted delivery submitted | [delivered.png](docs/assets/screenshots/delivered.png) |
| Released after buyer approval | [released.png](docs/assets/screenshots/released.png) |
| Download verified and decrypted locally | [download-verified.png](docs/assets/screenshots/download-verified.png) |
| Live receipt after release | [live-receipt.png](docs/assets/screenshots/live-receipt.png) |



---

## How it works

The happy path, end to end:

```mermaid
sequenceDiagram
    autonumber
    actor C as Creator
    actor B as Buyer
    participant UI as React UI (Pages)
    participant API as Express API
    participant W as Reconcile worker
    participant M as Fiber merchant
    participant P as Fiber payer
    participant DB as PostgreSQL
    participant S3 as Private storage

    C->>UI: Sign up / sign in
    UI->>API: POST /auth/register
    API->>DB: scrypt password + hashed session
    C->>UI: Create deal (amount, 15% bond)
    UI->>API: POST /deals
    API->>DB: Deal + buyer-token hash
    API-->>UI: publicId + one-time buyer token
    C->>UI: Prepare payment hold
    UI->>API: POST /vault/payment-hold { SHA-256(K) }
    API->>M: new_invoice(payment_hash)
    API->>DB: invoice OPEN, key COMMITTED
    C->>B: Share /d/<publicId>#k=<token>
    B->>UI: Open the capability link
    B->>UI: Pay from the shared testnet wallet
    UI->>API: POST /vault/pay (buyer capability)
    API->>P: send_payment(hold invoice)
    P->>M: hold TLC
    API->>M: get_invoice -> Received
    W->>M: list_channels + get_invoice
    W->>M: new_invoice(bond)
    W->>DB: AWAITING_BOND, bond invoice OPEN
    C->>UI: Fund the bond
    UI->>API: POST /vault/pay { role: BOND }
    W->>DB: FUNDS_LOCKED
    C->>UI: Upload encrypted deliverable
    UI->>API: POST /vault/delivery { ciphertext }
    API->>S3: store ciphertext
    API->>DB: DELIVERED
    alt Buyer approves
        B->>UI: Approve and release
        UI->>API: POST /vault/approve
        API->>M: settle_invoice(K)
        API->>DB: RELEASED, key REVEALED, bond RETURNED
        B->>UI: Download and decrypt
        UI->>API: GET key + ciphertext
        UI->>UI: verify commitment, hashes, AES-GCM, size
    else Review window elapses
        W->>M: settle_invoice(K) (>= 1h TLC buffer)
        W->>DB: RELEASED, bond RETURNED
    else Buyer disputes
        B->>UI: Open dispute with a reason
        UI->>API: POST /vault/dispute
        API->>DB: DISPUTED (operator resolves)
    end
```

Two details make this more than a mock:

- **The merchant cannot settle on its own.** The invoice is created with a payment hash and no preimage. Only the release path supplies `K`, and `K` is checked against `SHA-256(K)` before settlement.
- **The payer is a separate node.** The API submits `send_payment` to the buyer node (`FIBER_BUYER_RPC_URL`) while it reads invoice state from the merchant node (`FIBER_RPC_URL`).

## System architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 SPA]
        CRYPTO[WebCrypto AES-256-GCM]
    end

    CF[Cloudflare Pages<br/>static build + /api proxy]
    TS[Tailscale Funnel<br/>HTTPS]
    API[Express API<br/>routes + vault service]
    W[Reconcile worker<br/>poll Advanced]
    DB[(PostgreSQL<br/>Neon)]
    S3[(Private S3 / R2<br/>ciphertext only)]

    subgraph Fiber["Fiber v0.10.1 · CKB testnet"]
        M[Merchant node<br/>issues and settles]
        P[Payer node<br/>sends payment]
    end

    UI --> CF
    UI --> CRYPTO
    CF -->|API_ORIGIN| TS --> API
    API --> DB
    API --> S3
    API -->|new_invoice / settle / cancel| M
    API -->|send_payment| P
    W -->|get_invoice / list_channels| M
    W --> DB
    P <-->|hold TLC| M
```

| Component | Responsibility |
|---|---|
| **React SPA** | Creator workspace, buyer link, checkout, status, operator console, fixture gallery |
| **Pages Function** | Proxies `/api/*` to the API so session cookies stay first-party and no CORS is needed |
| **Express API** | Auth, deals, vault routes, delivery upload, operator actions, readiness, idempotency |
| **Vault service** | State machine, dual holds, release/refund/seizure, delivery invariants |
| **Reconcile worker** | Observes Fiber, advances state, auto-release, admin alerts; also callable by a token-protected cron |
| **PostgreSQL** | Deals, invoices, sessions, deliveries, disputes, ledger, events, idempotency keys |
| **Private object storage** | Ciphertext only; plaintext never leaves the browser |
| **Fiber merchant node** | Issues hold invoices, settles with the preimage, cancels to refund |
| **Fiber payer node** | Submits the buyer payment and the hosted bond payment |
| **Tailscale Funnel** | Stable HTTPS ingress for the API when it runs next to Fiber |


---

## Technology stack

| Layer | Technology | Why it is used |
|---|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 4, React Router 7, Motion | Product UI, fixture gallery, buyer pages |
| Backend | Node.js 22.12, Express 4, Zod 4, Prisma 6 | API, validation, persistence |
| Database | PostgreSQL (Neon) | Deals, invoices, sessions, deliveries, disputes, ledger, idempotency keys |
| Blockchain | CKB testnet, Fiber `v0.10.1` | Hold invoices, TLC settlement, cancel-to-refund |
| Cryptography | WebCrypto AES-256-GCM, SHA-256, scrypt | Delivery encryption, commitments, password hashing |
| Object storage | Cloudflare R2 (S3 API) or local filesystem | Ciphertext artifacts, never plaintext |
| Hosting | Cloudflare Pages + Pages Functions; Tailscale Funnel or Render for the API | Static UI, same-origin API proxy, stable HTTPS ingress |
| CI/CD | GitHub Actions | Type check, 265 tests, build; reconcile cron |
| Testing | Vitest | Unit, service, route, and worker tests |

## Getting started

### Prerequisites

- Node.js **22.12+** (see `.nvmrc`)
- npm
- Optional for the live path: PostgreSQL (Neon free tier works), Cloudflare R2 bucket, two Fiber testnet nodes

### 1. Install

```bash
git clone https://github.com/zynorr/holdly.git
cd holdly
npm ci
```

`npm ci` runs `prisma generate` automatically.

### 2. Fixture UI (no database required)

```bash
npm run dev -- --port 3003
```

Open `http://localhost:3003`. The landing page, `/demo` gallery, and fixture deal pages render without an API. This is the fastest way to inspect the UI.

### 3. Full product with the API

```bash
cp .env.example .env
# edit .env: DATABASE_URL, PREIMAGE_ENCRYPTION_KEY, VAULT_OPERATOR_TOKEN
npm run db:migrate
npm run dev:server        # API on :3002
npm run worker:reconcile  # second terminal
npm run dev -- --port 3003
```

Then open `/signup`, create an account, and create a deal. This path is enough to exercise accounts, drafts, delivery encryption, and the fixture-free workspace without Fiber.

`.env.example` documents every variable. Never commit `.env`; it is gitignored.

### 4. Live Fiber testnet path

The API and worker must be able to reach a Fiber merchant RPC, and the hosted payer needs a funded buyer node:

```bash
# terminal 1-2: release-build Fiber nodes (merchant 8237, buyer 8227)
# terminal 3: API + worker beside them
npm run testnet:host
# terminal 4: stable HTTPS ingress for Pages
tailscale funnel --bg --yes 8443
```

Set `HOSTED_PAY_ENABLED=true` to let reviewers pay and fund the bond with one click from the shared testnet wallet.

Full walkthrough: [`docs/testnet-runbook.md`](docs/testnet-runbook.md) · hosting: [`docs/tailnet-hosting.md`](docs/tailnet-hosting.md) · Render alternative: [`docs/render.md`](docs/render.md).

### Verification commands

```bash
npm run lint          # tsc --noEmit
npm test              # vitest run
npm run build         # vite build
npm run check:testnet # database, Fiber, storage, keys, auth
```

## Repository structure

```text
holdly/
├── src/
│   ├── pages/                 Creator workspace, buyer checkout/status, admin, demo gallery
│   ├── components/holdly/     Escrow UI: bond panel, delivery card, stepper, state badge
│   ├── lib/                   API client, WebCrypto delivery crypto, safe redirects
│   ├── features/deals/        Money/fee math, state metadata, fixtures
│   └── server/
│       ├── auth/              scrypt passwords, hashed sessions, cookies, registration
│       ├── deals/             Deal/vault services, state machine, reconcile, hosted payer
│       ├── delivery/          Encrypted manifest and S3/filesystem artifact stores
│       ├── fiber/             Typed Fiber JSON-RPC client, hold invoice, preimages
│       ├── db/                Prisma client and schema/readiness probes
│       └── workers/           Reconcile worker entry point
├── prisma/
│   ├── schema.prisma          Users, deals, invoices, deliveries, disputes, ledger, events
│   ├── migrations/            Applied migrations
│   └── seed.ts                Demo creator and fixture deals
├── functions/api/[[path]].js  Cloudflare Pages proxy to API_ORIGIN
├── scripts/                   Testnet host, payment, readiness, demo and operator utilities
├── docs/                      Architecture, API, security, runbooks, reviewer guide
├── public/                    SPA redirects/headers, Pages routes
├── render.yaml                Render Blueprint for the API
└── .github/workflows/         CI and reconcile cron
```

Key entry points for a technical reviewer:

- `src/server/deals/vaultService.ts` — the money lifecycle
- `src/server/deals/stateMachine.ts` — allowed transitions and actors
- `src/server/deals/reconcileWorker.ts` — how state follows Fiber
- `src/server/deals/hostedPayment.ts` — the shared testnet payer and its guardrails
- `src/lib/encryptedDelivery.ts` — browser encryption and verification
- `src/server/auth/` — passwords, sessions, capability checks


---

## Testing

```bash
npm test        # 265 tests across 32 files
npm run lint    # TypeScript, no errors
npm run build   # production SPA build
```

The suite covers:

| Area | What is asserted |
|---|---|
| Auth | Registration, duplicate email, case-insensitive sign-in, scrypt hashes, session issue/resolve/revoke, cookie flags |
| Capability links | Token format, hashing, rotation, expiry, cross-deal rejection |
| Vault | Dual holds, funding windows, delivery invariants, release, refunds, seizure, disputes, idempotent terminal paths |
| Reconcile | Every decision branch, including the 48h auto-release and the TLC buffer alert |
| Hosted payer | Cap enforcement, closed invoice rejection, idempotent repeat, failure mapping |
| Delivery crypto | Encrypt/decrypt round trip, commitment and hash checks, tamper rejection |
| Artifacts | Filesystem store and an S3-compatible adapter against a mocked transport |
| API surface | Route authorization for creator, buyer, and operator actions; malformed JSON → 400 |
| Ops | Readiness summaries, env validation messages, idempotency replay/conflict, safe redirect paths |

Not covered by automation: real Fiber node behaviour (exercised manually), a browser-driven end-to-end suite (performed manually with CDP during this build), and 48-hour auto-release timing (unit/worker tested only).

## Status and limitations

The product has been exercised end to end on CKB testnet in the deployed UI: create → pay → bond → deliver → approve → download → decrypt. See [`docs/testnet-runbook.md`](docs/testnet-runbook.md) for the recorded runs.

| Area | Status |
|---|---|
| Creator accounts, sessions, capability links | Working, covered by tests |
| Drafts, dual holds, delivery, approval, refund, seizure, disputes | Working, covered by tests and live runs |
| Hosted payment and bond funding | Working; shared testnet wallet, capped at `HOSTED_PAY_MAX_USD_CENTS` |
| Browser encryption, R2 storage, verified download | Working; ciphertext stored in R2 and decrypted locally in the deployed run |
| 48h auto-release | Implemented and tested; **not yet observed live** (requires a 48-hour wait) |
| Live receipts | Working for API deals: creator-side printable receipt built from real fees, bond, invoice states, and delivery hashes (no PDF export) |
| Dispute evidence | Text reason only; no file upload |
| Notifications | None; parties poll the UI |
| Rate limiting, CSRF middleware, audit-event writer | **Not implemented** |
| RUSD, M-Pesa payout, card checkout, KYC, mainnet | **Not implemented** (post-hackathon) |
| Hosting | Demo depends on a tailnet host running Fiber and the API; the machine must stay awake |

**Trust boundary:** the API never receives plaintext. It stores ciphertext, the manifest, hashes, and an encrypted preimage. The buyer verifies the reveal locally before saving the file.


## Roadmap

Ordered by value after the hackathon:

1. **Dispute evidence upload** and an operator dispute queue.
2. **Notifications** (email or chat) for payment, delivery, approval, and review expiry.
3. **Rate limiting, CSRF/origin checks, audit-event writer, and log redaction** before any public deployment.
4. **M-Pesa sandbox payout** as a post-escrow withdrawal rail.
5. **RUSD settlement** once the testnet UDT path is proven end to end.
6. **Hosted-LSP wallets** so a tester does not need an operator-run Fiber node ([evaluation](docs/fiber-lsp-sdk.md)).
7. **Mainnet readiness**: independent security review, key management, monitoring, and incident response.

## Reviewer map

This is a capability map, not an official event rubric (no rubric was provided in the repository).

| Review area | What this project demonstrates | Where to verify |
|---|---|---|
| Problem relevance | A concrete trust gap in cross-border freelance work, with named affected users | [The problem](#the-problem), [docs/overview.md](docs/overview.md) |
| Innovation | Escrow on Fiber hold invoices without deploying a smart contract, plus a committed delivery key | [Our solution](#our-solution), [docs/vault.md](docs/vault.md) |
| Technical implementation | State machine, dual holds, reconcile worker, idempotency, browser crypto, tests | `src/server/deals/`, `npm test` |
| Ecosystem integration | CKB testnet, Fiber RPC, R2 storage, Cloudflare Pages, Neon | [Architecture](#system-architecture), [docs/fiber.md](docs/fiber.md) |
| Usability | Creator workspace, capability link, one-click testnet payment, download verification | [Live demo](https://holdly.pages.dev), screenshots above |
| Impact | Lower per-deal cost than contract escrow; usable for small cross-border jobs | [Why this matters](#why-this-matters) |

## Documentation

| Document | Purpose |
|---|---|
| [docs/overview.md](docs/overview.md) | Product context, users, scope |
| [docs/architecture.md](docs/architecture.md) | Components, data model, state machine, trust boundaries |
| [docs/demo-guide.md](docs/demo-guide.md) | How to explore the deployed product |
| [docs/development.md](docs/development.md) | Setup, services, scripts, troubleshooting |
| [docs/getting-started.md](docs/getting-started.md) | Short quickstart for the three run modes |
| [docs/security.md](docs/security.md) | Auth, secrets, data handling, limitations |
| [docs/api.md](docs/api.md) | Every endpoint, auth model, errors |
| [docs/reviewer-guide.md](docs/reviewer-guide.md) | Five-minute code tour |
| [docs/testnet-runbook.md](docs/testnet-runbook.md) | Live CKB walkthrough and recorded runs |
| [docs/fiber.md](docs/fiber.md) | Fiber behaviour, public nodes, release builds |
| [docs/vault.md](docs/vault.md) | Deep dive on dual holds and the delivery key |
| [docs/deployment.md](docs/deployment.md) | Deployment shape and environment |
| [docs/cloudflare-pages.md](docs/cloudflare-pages.md) | UI hosting and same-origin proxy |
| [docs/render.md](docs/render.md) | API hosting alternative and free reconcile cron |
| [docs/tailnet-hosting.md](docs/tailnet-hosting.md) | Run the API beside Fiber with Tailscale Funnel |

## Team and resources

- **Build:** solo submission by the repository owner, [`@zynorr`](https://github.com/zynorr).
- **Live demo:** [holdly.pages.dev](https://holdly.pages.dev) (testnet; the API runs on the operator's machine).
- **Repository:** [github.com/zynorr/holdly](https://github.com/zynorr/holdly).
- **Demo video:** not recorded yet.

## Closing

Holdly is a small, complete escrow loop on real testnet rails: two hold invoices, a committed delivery key, and a buyer who can verify the file before keeping it.

It is deliberately narrow. It does not claim to be a payment platform, a bank, or a production escrow service. What it does claim is that every step described above has been implemented, tested, and exercised on CKB testnet — and that the remaining work is written down instead of hidden.
