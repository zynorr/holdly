# Holdly

**Bonded delivery vaults for cross-border creative work.**

**Held until delivered. Bonded until it is. Encrypted until paid.**

Holdly is a testnet prototype for small cross-border creative projects. A creator turns a deal into a shareable vault link. In the intended flow, the buyer pays a Fiber hold invoice, the creator funds a separate delivery bond, the deliverable stays AES-256-GCM encrypted with the invoice preimage, and the merchant node settles or cancels both holds at the delivery decision.

> **Project status: testnet prototype.** The React UI runs local fixtures plus a live CKB testnet path: creator sessions, API drafts, buyer capability links, vault state, encrypted delivery, buyer approval, disputes, refunds, and operator actions. The CKB dual-hold Fiber flow, Neon-backed API, polling worker, encrypted delivery, release, refund, bond return, and delivery-key reveal have been run end-to-end on CKB testnet. RUSD remains pending because the buyer node has no funded Stable++ RUSD. Card checkout and fiat/mobile-money payout are not implemented; the M-Pesa sandbox is a post-hackathon item and is not present in the UI. Demand has not been validated. No real money moves.

`Testnet only` · `CKB testnet` · `Fiber v0.10.1` · `No Holdly contracts` · `CKB dual-hold proven live` · `RUSD pending`

---

## Project Overview

### The problem

A Kenyan illustrator, designer, or web developer finds an international client. The project is worth $300–$1,000. The buyer does not want to pay a stranger upfront; the creator cannot afford to deliver unpaid work. Wires and remittance rails are slow and expensive, and marketplace escrow is bundled with demand the creator may not have.

The trust gap is the product problem. The payment rail is the technical problem.

### What Holdly does

Holdly gives the creator one link containing the scope, price, delivery deadline, bond terms, and fee breakdown. The buyer sees exactly what they will pay. The creator sees exactly what they will receive and what is at stake.

The intended lifecycle is:

1. The creator drafts a deal, sets a 10–20% delivery bond, and shares the link.
2. The buyer completes checkout.
3. The buyer's payment is locked as a pending TLC in the Fiber payment channel.
4. The creator funds a **separate** bond hold invoice. It is not added to the buyer's total.
5. The creator uploads an AES-256-GCM encrypted deliverable. Its key is the Fiber preimage committed by the invoice.
6. The buyer has 48 hours to approve or dispute.
7. On approval, the merchant settles the payment hold, returns the bond, and reveals the decryption key.
8. If the delivery deadline passes without delivery, the buyer's full checkout amount is refunded **and** the funded bond is seized and paid to the buyer.
9. If a delivered deal reaches the hold deadline without approval, the payment is refunded and the bond returns to the creator.

The current repository demonstrates the UI, the fee/bond/encryption logic, and a manual single-hold Fiber spike. It does not execute this lifecycle end to end.

### Who it is for

- **Creator:** a Kenyan solo designer, illustrator, video editor, or web developer selling a $300–$1,000 project.
- **Buyer:** an international small business or founder buying creative work directly.
- **Operator:** Holdly, which would run the escrow/merchant node and the review process.

### Why Fiber

Fiber provides the conditional-payment primitive this prototype is built around: a **hold invoice**.

- The merchant creates an invoice with a `payment_hash` and no preimage.
- The buyer pays; the payment becomes a held TLC and the invoice becomes `Received`.
- The merchant holds the preimage, which is the only secret that can settle the payment.
- The merchant can settle on approval or cancel to release the funds.
- The invoice's payment expiry is not the hold deadline. After `Received`, the app must call `cancel_invoice` at the hold deadline. This behavior was observed in the spike.

That gives the app a payment state it can act on. It is not a promise stored only in a database. The current repository proves the CKB hold-invoice lifecycle in a manual testnet spike and implements it in `src/server/fiber/holdInvoice.ts`; no API route or worker calls that module yet.

The vault adds a **second** hold invoice for the creator's performance bond. Both holds are ordinary Fiber hold invoices with independently committed payment hashes. The bond is a performance bond, not insurance: seizure settles the bond to the merchant node first, and paying the buyer is a separate Fiber payment, so that leg is not atomic.

### What is different

- **Link-first, not marketplace-first.** The creator brings the client; Holdly supplies the trust rail.
- **A performance bond, not just escrow.** The creator has money at risk too. A missed delivery deadline refunds the buyer and pays them the bond. The bond is funded separately and never inflates the checkout total.
- **Encrypted until settlement.** The deliverable is AES-256-GCM encrypted with the 32-byte Fiber invoice preimage. The invoice commits to `SHA-256(K)`, so the buyer can verify the key before decrypting. This follows Fiber's official encrypted-data tutorial and is implemented in `src/server/delivery/encryptedDelivery.ts`.
- **Transparent fee model.** 4.5% buyer fee + 3% creator escrow fee. Implemented fees total 7.5% of the gross project amount. A 2% cash-out fee is a post-hackathon model only and is not charged or displayed in the UI. The bond is not a fee.
- **Deadline-bound refund path.** The intended flow returns the buyer's full checkout amount, including the 4.5% client fee, if the hold deadline passes without release. A missed delivery deadline additionally pays the funded bond to the buyer.
- **No client node or wallet UX in the target product.** The buyer should see a checkout, not channel management. This is a design goal; the current UI is a mock checkout.

---

## Post-hackathon (not implemented)

These are explicitly deferred and are **not** part of the UI:

- **M-Pesa sandbox payout (Daraja/Safaricom).** Deferred until after the hackathon. The cash-out page, route, receipt lines, and landing-page fee comparison were removed so the UI only shows what is implemented and tested end to end. The internal `CREATOR_CASHOUT_FEE_BPS` constant remains for future modelling only.
- Card checkout, KYC, and mainnet settlement.
- Rate limiting, CSRF-specific protection, and a production audit pipeline.

## Features

### Working in the interactive UI

| Feature | What you can do | What is real vs mock |
|---|---|---|
| Landing page | Read the three-line vault explanation, fee example, bond example, and encrypted-delivery narrative; open the receipt preview. | Real UI; all numbers are demo fixtures. |
| Demo gallery | Inspect all nine deal states with one fixture per state, including `AWAITING_BOND`. | Real UI; fixtures are mock data. |
| Creator dashboard | Search/filter fixtures plus a live section listing the signed-in creator's API deals. | Real UI; fixtures and live deals are shown separately. |
| Create deal form | Enter scope, client, amount, and delivery days; signed-in creators persist an API draft with a 15% bond. | Real validation and fee math; live draft creation when signed in. |
| Creator deal detail | Live payment hold, bond, encrypted delivery, buyer link, and vault polling; preview switcher for fixtures. | Live API for owned deals; fixtures remain preview-only. |
| Public deal page | See scope, parties, buyer total, fee breakdown, bond terms, and key commitment. | Live API with buyer capability; fixture fallback. |
| Checkout | Live Fiber hold invoice for API deals; demo card modal for fixtures. | Live testnet checkout or fixture mock; no card network. |
| Client status page | Live approve/dispute/download actions for API deals; all nine preview states for fixtures. | Live buyer actions or query-parameter preview. |
| Receipt | View and print a receipt with fee lines, the separate bond line, mock invoice reference, and mock transaction hash. | Real UI; no payment was created. |
| Admin console | Inspect fixtures and run live operator actions (release, refund, seize, bond payout, dispute resolution) with the operator token. | Live API calls; token stays in the tab. |

### Implemented logic and API seams (UI integration in progress)

| Module | What it does | Tests |
|---|---|---|
| [`src/features/deals/money.ts`](src/features/deals/money.ts) | Integer-cent fee math, USD/RUSD base-unit conversion, USD input parsing, deal validation. | 8 tests in [`money.test.ts`](src/features/deals/money.test.ts) |
| [`src/features/deals/bond.ts`](src/features/deals/bond.ts) | Bond presets, bps math, and vault totals (buyer total vs separate bond vs refund-plus-bond). | 4 tests in [`bond.test.ts`](src/features/deals/bond.test.ts) |
| [`src/server/deals/stateMachine.ts`](src/server/deals/stateMachine.ts) | Allowed deal transitions, actors, guards, `AWAITING_BOND`, and invalid-transition errors. | 26 tests in [`stateMachine.test.ts`](src/server/deals/stateMachine.test.ts) |
| [`src/server/deals/holdPolicy.ts`](src/server/deals/holdPolicy.ts) | 48-hour review window, 7-day final expiry delta, 1-hour buffer, and hold-deadline calculation. | 7 tests in [`holdPolicy.test.ts`](src/server/deals/holdPolicy.test.ts) |
| [`src/server/deals/bondPolicy.ts`](src/server/deals/bondPolicy.ts) | 24-hour bond funding window, capped before the deal hold deadline. | 6 tests in [`bondPolicy.test.ts`](src/server/deals/bondPolicy.test.ts) |
| [`src/server/deals/reconcile.ts`](src/server/deals/reconcile.ts) | Maps payment and bond invoice observations to app actions: lock, bond request, release, return, seize, refund, or admin alert. | 28 tests in [`reconcile.test.ts`](src/server/deals/reconcile.test.ts) |
| [`src/server/delivery/encryptedDelivery.ts`](src/server/delivery/encryptedDelivery.ts) | AES-256-GCM delivery encryption, strict manifest schema, SHA-256 commitments, key-to-payment-hash verification, tamper rejection. | 12 tests in [`encryptedDelivery.test.ts`](src/server/delivery/encryptedDelivery.test.ts) |
| [`src/server/deals/vaultService.ts`](src/server/deals/vaultService.ts) | Commitment-first payment hold, separate bond hold, encrypted delivery submission, release/refund, and the two-leg bond seizure. | 14 tests in [`vaultService.test.ts`](src/server/deals/vaultService.test.ts) |
| [`src/server/deals/reconcileWorker.ts`](src/server/deals/reconcileWorker.ts) | Executes reconcile decisions through the vault service and records `ADMIN_ALERT` events. | 7 tests in [`reconcileWorker.test.ts`](src/server/deals/reconcileWorker.test.ts) |

### Backend scaffold

The Express API is a testnet scaffold with vault routes wired to the service layer:

- `GET /api/health` reports `app`, `db`, and `fiber` checks.
- `GET /api/public/deals/:publicId` is a Prisma-backed deal lookup.
- `GET /api/deals/:publicId/vault` projects the vault state; it never returns a preimage.
- `GET /api/deals/:publicId/vault/delivery-key` returns the 32-byte key only after `RELEASED`. It is unauthenticated in this prototype, so the deal link acts as the capability; treat it as testnet-only.
- `POST /api/deals/:publicId/vault/payment-hold` creates the commitment-first payment hold from the creator's `SHA-256(K)`; it requires the owning creator session or bearer token. The creator UI generates `K` in the browser, shows it once, and shares the resulting Fiber invoice.
- `POST /api/deals/:publicId/vault/bond-hold` creates the creator's separate bond hold after the payment is received; it requires the owning creator. The creator UI shows the bond terms, issues the invoice, and polls until `FUNDS_LOCKED`.
- `POST /api/deals/:publicId/vault/delivery` verifies `SHA-256(K)` and stores the key encrypted at rest; it requires the owning creator. The API accepts one delivery per deal (no replacement), requires ciphertext when artifact storage is configured, and caps plaintext/ciphertext at 10 MiB.
- Buyer-capability actions: `POST /vault/approve` releases the payment and reveals the key; `POST /vault/dispute` keeps funds locked. Only the operator can resolve a dispute, by release or refund.
- `/admin` is a live operator console: enter `VAULT_OPERATOR_TOKEN` and a deal public ID to release, refund, seize a bond, pay a seized bond to the buyer, or resolve a dispute. Refund and seizure are idempotent; bond payout retries leave the bond `SEIZED` until Fiber reports success.
- Mutations accept an `Idempotency-Key` header. A repeated key with the same method/path/body replays the stored response; the same key with a different body returns `409 IDEMPOTENCY_CONFLICT`; a concurrent duplicate is blocked while the first request runs.
- One delivery per deal is enforced by a unique database index; a duplicate insert maps to `409` instead of creating a second record.
- `POST /api/deals` creates a validated CKB deal with `Authorization: Bearer <CREATOR_API_TOKEN>`; the server maps that token to `CREATOR_API_USER_ID`, and the deal row plus `CREATED` event commit atomically.
- `POST /api/deals/:publicId/vault/{release,refund,seize,bond-payout}` are operator-only and require `VAULT_OPERATOR_TOKEN` in the `x-holdly-operator-token` header; they stay disabled when it is unset.
- `npm run demo:prepare` creates a fresh CKB happy-path deal and stores its public ID plus delivery key in the ignored `.holdly-live-demo.env`; `npm run demo:live` consumes that file without printing the key.
- `npm run worker:reconcile` runs the polling reconcile worker (`RECONCILE_INTERVAL_MS`, default 30s).
- `npm run testnet:pay -- --deal <PUBLIC_ID> --role payment|bond` pays a hold invoice from the local buyer Fiber node and runs one reconcile pass. See [`docs/testnet-runbook.md`](docs/testnet-runbook.md) for the full live walkthrough.
- Run Fiber from the **release tarball**, not a debug build. Testnet public nodes, relay topology, channel reserves (99 CKB per side), and the v0.10.1 vs v0.11.0-rc2 compatibility caveat are documented in [`docs/fiber.md`](docs/fiber.md) §3.
- The Prisma schema defines users, creator profiles, deals, Fiber invoices, preimages, deliveries, disputes, ledger entries, deal events, audit events, jobs, and idempotency keys.
- The Fiber JSON-RPC health check calls `node_info`.

- Browser creator authentication uses `POST /api/auth/login` with scrypt password hashes and revocable, hashed session records delivered through an httpOnly cookie. `POST /api/deals` and encrypted delivery accept that session; the bearer `CREATOR_API_TOKEN` remains only as a server-side automation fallback. Buyer access uses a capability token in the link fragment, and mutations accept an `Idempotency-Key`. Rate limiting, CSRF-specific protection, and a production audit pipeline are still missing. Without PostgreSQL, `/api/health` returns `degraded` and live deal routes fail at the database read.

### Proven on CKB testnet (manual spike)

The Fiber spike is separate from the UI. On CKB testnet with Fiber `v0.10.1`:

- A hold invoice was created with `payment_hash` only. The buyer paid, the invoice became `Received`, and the merchant settled with the preimage to `Paid`.
- A second paid hold was cancelled with `cancel_invoice`. The invoice became `Cancelled`, the buyer payment became `Failed`, and balances were restored.
- An unpaid 10-second invoice became `Expired` after 12 seconds.
- A 7-day `final_expiry_delta` produced a held TLC with about 172 hours remaining and could still be cancelled.

The critical finding: **a paid hold invoice does not auto-expire at its invoice `expiry_time`.** A 30-second invoice was still `Received` at 35 seconds and had to be cancelled manually. The app must own the refund deadline.

Full commands, addresses, channel outpoint, and the RUSD blocker are in [`docs/fiber.md`](docs/fiber.md). The spike is testnet-only and does not move real funds.

### Mocked, simulated, or not built

- Card payments and card-network settlement.
- KYC/AML checks.
- M-Pesa B2C disbursement (post-hackathon; removed from the UI).
- Dispute review and admin resolution.
- Auth, sessions, email delivery, and file uploads.
- FX conversion; the demo uses `1 RUSD = 1 USD`.
- Fiber invoice creation, settlement, cancellation, and reconciliation inside the app.
- The live dual-hold flow: no run has funded both a payment hold and a bond hold on testnet.
- Live encrypted-delivery upload/download; encryption and manifests are implemented and unit-tested, but no Fiber-settled round trip has been executed.
- Bond seizure payout to the buyer; the service models the separate payout step, but it has not been executed live.
- RUSD channel funding and the RUSD hold-invoice lifecycle.
- Public deployment, custom domain, CI/CD, and a demo video.
- Holdly smart contracts (none exist).

---

## Screenshots

These captures show the real local UI at 1440px. They were cropped from the full-page output of [`scripts/ui-sweep.mjs`](scripts/ui-sweep.mjs).

| Landing | Creator dashboard |
|---|---|
| ![Holdly landing page](docs/assets/screenshots/landing.png) | ![Holdly creator dashboard](docs/assets/screenshots/dashboard.png) |

| Create deal | Public deal page |
|---|---|
| ![Holdly create deal form](docs/assets/screenshots/create-deal.png) | ![Holdly public deal page](docs/assets/screenshots/public-deal.png) |

![Demo gallery showing all nine deal states](docs/assets/screenshots/demo-gallery.png)

**Public application URL:** none yet. The project has not been deployed.

**Demo video:** none yet.

**Screenshots:** [`docs/assets/screenshots/`](docs/assets/screenshots). The sweep writes full-page captures to a temporary directory; the images above are 1440×1200 crops of those captures.

### Local walkthrough

1. Open `/demo` and point out the nine states: `DRAFT`, `AWAITING_PAYMENT`, `AWAITING_BOND`, `FUNDS_LOCKED`, `DELIVERED`, `DISPUTED`, `RELEASED`, `REFUNDED`, `EXPIRED`.
2. Open the `AWAITING_PAYMENT` fixture at `/d/tok-fjord-await`; show the buyer total, fee breakdown, bond terms, key commitment, and refund path.
3. Click **Pay $1,045.00 (demo)**; show the prefilled demo card and the “no card was charged” modal; continue to the status screen.
4. Land on `AWAITING_BOND`; show that the buyer payment is held but the creator still has to fund the separate bond.
5. Open `/deals/deal-longway`; show the creator view, the funded bond, the encrypted-delivery key commitment, and the review state.
6. Open `/d/tok-greenline-refunded/status?preview=REFUNDED`; show the full checkout amount returned plus the seized bond.
7. Open `/admin`; show the mock payment and bond invoice states and held-TLC expiry.
8. Read [`docs/vault.md`](docs/vault.md) for the vault lifecycle and [`docs/fiber.md`](docs/fiber.md) for the proven single-hold lifecycle and the remaining gaps.

---

## Architecture

### Current demo flow

```text
Creator form (local state)
        │
        ▼
Placeholder link ──► Public deal page (mock fixture)
        │
        ▼
Mock checkout modal ──► Client status preview (?preview=FUNDS_LOCKED)
        │
        ▼
Preview state switcher ──► DELIVERED / DISPUTED / RELEASED / REFUNDED / EXPIRED
        │
        ▼
Receipt preview
```

Every arrow above is local React state or a URL query parameter. The demo makes no API or Fiber RPC requests.

### Intended production flow

```text
Creator creates deal ──► API persists draft + fee ledger + bond terms
        │
        ▼
API commits SHA-256(K) as the payment hash and requests a Fiber hold invoice
        │
        ▼
Buyer pays ──► payment hold Received ──► AWAITING_BOND
        │
        ▼
Creator funds a second hold invoice (bond, separate from buyer total)
        │
        ▼
Both holds Received ──► FUNDS_LOCKED
        │
        ▼
Creator uploads AES-256-GCM ciphertext + manifest ──► buyer review (48h)
        │
        ├── approve ──► settle payment ──► Paid ──► RELEASED + return bond + reveal K
        │
        ├── delivery deadline missed ──► refund payment + seize bond ──► REFUNDED
        │
        ├── hold deadline ──► cancel payment ──► REFUNDED (bond returns)
        │
        └── dispute ──► admin review ──► settle or cancel
```

The app is responsible for the hold deadline after `Received`; it must not rely on the invoice's payment expiry. A disputed deal is resolved by an admin; the worker does not auto-cancel it. The state machine and reconcile module encode the intended transitions, including the separate bond decisions, but the API routes and worker that would execute them are not built.

### System diagram

```mermaid
flowchart LR
  subgraph Browser["Browser — current demo"]
    UI["React SPA\nVite + TypeScript"]
    MOCK["Mock fixtures\nsrc/features/deals/mock-data.ts"]
    UI --> MOCK
  end

  subgraph Server["Server — scaffold"]
    API["Express API\n/api/health\n/api/public/deals/:publicId"]
    PRISMA["Prisma Client"]
    API --> PRISMA
  end

  subgraph Data["Data — optional locally"]
    PG[("PostgreSQL")]
    PRISMA --> PG
  end

  subgraph Fiber["Fiber — manual testnet spike"]
    MN["Merchant / escrow node\nRPC :8237"]
    BN["Buyer node\nRPC :8227"]
    CKB["CKB testnet\nFibt"]
    MN <-->|"hold invoice / TLC"| BN
    MN <--> CKB
    BN <--> CKB
  end

  UI -.->|"not wired"| API
  API -.->|"invoice RPC (wired, unproven)"| MN
```

The UI is primarily a self-contained mock. The API is a testnet scaffold with wired vault routes, and the UI's limited draft-creation/public-lookup seam is opt-in and testnet-only. The Fiber nodes are a separate manual spike. Dashed edges are not proven integration paths.

See [`docs/architecture.md`](docs/architecture.md) for components, data flow, state transitions, and security boundaries.

---

## Fee Model

All fees apply to the gross project amount. At $750:

| Line | Amount |
|---|---:|
| Buyer total due | $783.75 |
| Buyer fee (4.5%) | $33.75 |
| Creator escrow fee (3.0%) | $22.50 |
| Creator net after escrow | $727.50 |
| Total fees | $56.25 (7.5% of gross) |

The 2% cash-out fee and the 9.5% all-in figure are **post-hackathon** model values. They are not charged, implemented, or shown in the UI.

The 15% delivery bond on the same $750 deal is **$112.50**, funded by the creator in a separate hold. The buyer still pays **$783.75**; the bond is not added to that total. If the creator misses the delivery deadline, the buyer receives **$783.75 + $112.50 = $896.25** in total (payment refund plus seized bond).

On a refund, the intended ledger reverses the creator payable and platform fee and returns the buyer's full checkout amount. The `REFUNDED` fixture shows the `$940.50` checkout amount plus the `$135.00` bond returned to the client on a `$900.00` deal.

The fee model is implemented in the UI and unit tests. No real payment is processed.

---

## Technology Stack

| Layer | Technology | Used for |
|---|---|---|
| Frontend | React 19, TypeScript 7, Vite 8 | SPA, routes, forms, state previews |
| Styling | Tailwind CSS 4, `@tailwindcss/vite` | Editorial layout and responsive UI |
| Routing | `react-router-dom` 7 | 12 routes plus a 404 |
| UI motion | `motion` 12, `lucide-react` | Receipt tilt, icons, transitions |
| Backend | Node.js, Express 4, Zod 4, Pino 10 | API scaffold, validation, structured logs |
| Database | PostgreSQL + Prisma 6 | Schema and initial migration committed; deal lookup only |
| Blockchain | CKB testnet (`Fibt`), Fiber `v0.10.1` | Single hold-invoice lifecycle in the manual spike; dual-hold services implemented but not run live |
| Asset | RUSD testnet UDT | Intended settlement asset; 8 decimals, **leg not proven** |
| Cryptography | Node `crypto` (AES-256-GCM, SHA-256) | Bond commitment and encrypted delivery; unit-tested, not wired live |
| Testing | Vitest 5, `tsc --noEmit` | 129 unit tests and type checking |
| Browser checks | Headless Chrome/Edge via CDP | 39 responsiveness checks at 375/768/1440 |
| Tooling | `tsx`, npm | API execution and dependency management |

There is no Solidity/EVM stack, no smart-contract framework, and no wallet SDK in the frontend.

---

## Getting Started

### Prerequisites

- **Node.js 22.12+** (Vitest 5 requires it; Node 24 was used for the checks below).
- **npm 10+**.
- Optional: PostgreSQL 15+ for the Prisma API.
- Optional: Chrome or Edge for `scripts/ui-sweep.mjs`.
- Optional: Fiber `v0.10.1` and a funded CKB testnet node pair for the spike.

### 1. Install

```bash
npm install
```

For a lockfile-exact install in CI:

```bash
npm ci
```

### 2. Configure the environment

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

The server loads `.env` through `dotenv`. Vite loads the same file and exposes only `VITE_*` values to the browser. `.env` is gitignored; `.env.example` contains placeholders only.

### 3. Run the UI

```bash
npm run dev -- --port 3003
```

Open <http://localhost:3003>. The default Vite port is 3000; use `--port 3003` if another app already owns 3000.

The UI does **not** need the API or PostgreSQL. All fixtures are in [`src/features/deals/mock-data.ts`](src/features/deals/mock-data.ts).

### 4. Run the API (optional)

```bash
npm run dev:server
```

The API listens on `PORT` (default `3002`). Check it with:

```bash
curl http://localhost:3002/api/health
```

Expected without PostgreSQL or Fiber:

```json
{
  "status": "degraded",
  "service": "holdly-api",
  "checks": { "app": true, "db": false, "fiber": "down" }
}
```

For a one-off run:

```bash
npm run start:server
```

### 5. Set up PostgreSQL (optional)

The API needs a database only for the Prisma-backed deal lookup. The UI does not use it.

```bash
createdb holdly
psql holdly -c "CREATE EXTENSION IF NOT EXISTS citext;"
npx prisma migrate dev
npx prisma generate
```

The initial migration is committed at `prisma/migrations/20261209000000_init/migration.sql`. It creates the `citext` extension and the full vault schema, including `AWAITING_BOND`, invoice-scoped preimages, bond fields, and delivery manifest fields.

If you prefer a disposable schema instead of applying the migration:

```bash
npx prisma db push
```

Use `npm run db:seed` for the stable CKB demo row or `npm run demo:prepare` for a fresh CKB happy-path row. The frontend does not read from the database; API clients can also use `POST /api/deals` with `Authorization: Bearer <CREATOR_API_TOKEN>`. The public-deal endpoint returns `404` until a deal exists.

**Verification note:** the configured Neon PostgreSQL database and both Fiber testnet nodes have been validated with `npm run check:environment`, and the CKB migration plus dual-hold live demo completed end to end. A new environment still requires `npm run db:migrate` before seeding or running the API.

### 6. Run the Fiber spike (optional, testnet only)

The spike is separate from the app and is not needed to explore the UI. Read:

- [`docs/fiber.md`](docs/fiber.md) — observed results, RPC methods, addresses, and the RUSD blocker.
- [`scripts/fiber-spike/README.md`](scripts/fiber-spike/README.md) — setup, node ports, and commands.

The local node data, keys, logs, and downloaded binaries are gitignored. Do not reuse the testnet keys on mainnet.

### 7. Verify the app

```bash
npm run lint
npm test
npm run build
node scripts/ui-sweep.mjs http://localhost:3003
```

The sweep requires a running UI and Chrome/Edge. It writes screenshots to the OS temp folder under `opencode/ui-sweep`.

### Routes

| Route | Purpose |
|---|---|
| `/` | Landing page and fee explainer |
| `/login` | Creator session sign-in |
| `/dashboard` | Creator dashboard with 9 mock deals |
| `/deals/new` | Create-deal form; API draft when signed in |
| `/deals/:id` | Creator deal detail, payment/bond/delivery, buyer link |
| `/deals/:id/receipt` | Printable receipt |
| `/d/:token` | Public client deal page with buyer capability |
| `/d/:token/pay` | Live testnet checkout (API) or mock fixture checkout |
| `/d/:token/status` | Live buyer status or fixture preview with `?preview=STATE` |
| `/admin` | Live operator console and fixture inspector |
| `/demo` | All 9 states, `noindex` |

---

## Configuration

`.env.example` is the canonical template. Never commit a real `.env`.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | No | `development` | `development`, `test`, or `production`. |
| `PORT` | No | `3002` | Express API port. |
| `VITE_APP_URL` | Build-time | `https://demo.holdly.test` | Frontend-only base URL for placeholder deal links. Vite inlines it when building; the API does not read it. |
| `DATABASE_URL` | No | — | PostgreSQL connection string. Required for Prisma-backed routes. |
| `FIBER_RPC_URL` | No | `http://127.0.0.1:8237` | Merchant/escrow Fiber JSON-RPC endpoint used by the health check. |
| `FIBER_BUYER_RUSD_ADDRESS` | No | — | Reserved for the Fiber integration; not read by the current UI. |
| `FIBER_MERCHANT_RUSD_ADDRESS` | No | — | Reserved for the Fiber integration; not read by the current UI. |
| `DELIVERY_STORAGE_DRIVER` | No | `filesystem` | `filesystem` for local/testnet; production requires `s3`. |
| `DELIVERY_STORAGE_DIR` | No | `./.holdly-deliveries` | Local encrypted artifact directory. |
| `DELIVERY_S3_ENDPOINT` | With `s3` | — | S3-compatible endpoint for private delivery artifacts. |
| `DELIVERY_S3_REGION` | With `s3` | `us-east-1` | Provider signing region. |
| `DELIVERY_S3_BUCKET` | With `s3` | — | Private bucket name. |
| `DELIVERY_S3_ACCESS_KEY_ID` | With `s3` | — | API service object-storage identity. |
| `DELIVERY_S3_SECRET_ACCESS_KEY` | With `s3` | — | API service object-storage secret. |
| `DELIVERY_S3_FORCE_PATH_STYLE` | No | `true` | Set `false` for virtual-hosted S3 endpoints. |
| `LOG_LEVEL` | No | `info` | Pino log level. |
| `SESSION_TTL_HOURS` | No | `168` | Creator session lifetime; sessions are hashed in PostgreSQL. |
| `DEMO_CREATOR_PASSWORD` | No | `holdly-demo-password` | Password assigned to the seeded demo creator; testnet only. |

Notes:

- `VITE_APP_URL` is read only by the Vite frontend at build time. The API server does not require it.
- The API health check reports `fiber: "down"` when no node is listening at `FIBER_RPC_URL`.
- `DATABASE_URL` is optional for the mock UI but required for `GET /api/public/deals/:publicId` to succeed.
- The Fiber spike uses its own local `.env.local` under `scripts/fiber-spike/`; it is not the app's `.env`.
- `npm run check:testnet` and `GET /api/ready` verify the full testnet contract (PostgreSQL, Fiber, artifact storage, preimage key, creator auth, operator auth) without printing secret values.
- Live buyer links carry a capability token in the URL fragment (`#k=…`). Only its SHA-256 hash is stored; rotating the link invalidates the previous one, and a public ID alone cannot read deal state or files.
- Production encrypted artifacts use a private S3-compatible bucket; the API signs object requests server-side and never exposes storage credentials to the browser.

---

## Smart Contracts and Blockchain Integration

### Network

- **CKB testnet** (`Fibt`).
- Fiber `v0.10.1` on Windows x86_64 for the spike.
- No mainnet deployment.

### Contracts

**No Holdly contracts are deployed.** There are no Solidity contracts, EVM contracts, ABIs, or contract deployment scripts in this repository. The RUSD UDT type script in [`docs/fiber.md`](docs/fiber.md) belongs to an existing testnet asset, not to Holdly. The testnet Fiber addresses and channel outpoint in the same document are spike artifacts, not contracts.

The escrow primitive is a **Fiber hold invoice**:

- The merchant creates an invoice with a `payment_hash` and no preimage.
- The buyer pays; the payment becomes a held TLC and the invoice becomes `Received`.
- The merchant can settle with the preimage (`settle_invoice` → `Paid`) or cancel (`cancel_invoice` → `Cancelled`, funds returned).
- An unpaid invoice expires (`Expired`).

### What was verified

| Check | Result |
|---|---|
| Hold invoice creation with `payment_hash` only | Passed |
| Buyer payment → `Received` | Passed |
| Merchant settle → `Paid` | Passed |
| Cancel after receipt → `Cancelled` + refund | Passed |
| Unpaid short-expiry invoice → `Expired` | Passed |
| 7-day hold | Passed; about 172h TLC observed |
| RUSD channel + UDT invoice lifecycle | **Not proven** |

The RUSD leg is blocked: the buyer node has 0 RUSD. A 2026-11-05 faucet claim sent 20 RUSD to a browser-wallet lock, not the buyer node, and later claims fail on the faucet's input (`-302`, `Inputs[0].Type`, error 26). A possible workaround, not yet executed, is to claim 0.1 tccBTC, mint RUSD on Stable++, and send 20 RUSD to the buyer address. Details and the verified transaction are in [`docs/fiber.md`](docs/fiber.md) §6.

### Testnet evidence

The buyer and merchant testnet addresses, Fiber pubkeys, channel outpoint, payment hashes, and observed TLC expiries are recorded in [`docs/fiber.md`](docs/fiber.md). They are testnet artifacts and should not receive mainnet funds.

### Wallet requirements

- The **UI** has no wallet connection and no wallet SDK.
- The **Fiber spike** uses two local Fiber nodes with throwaway testnet keys. The merchant/escrow and creator share the merchant node in the demo topology; a production design would separate them.
- Do not expose the Fiber RPC port publicly. The spike binds RPC to localhost.

### RUSD decimals

Testnet RUSD is an 8-decimal UDT: `1 RUSD = 100,000,000` base units (`RUSD_DECIMALS = 8`), and the `1 RUSD = 1 USD` demo conversion gives `1 USD cent = 1,000,000` base units. The 2026-11-05 faucet output independently confirms this on-chain: its 20 RUSD cell contains `2,000,000,000` base units. Keep the RUSD settlement leg marked **pending** until the UDT invoice lifecycle passes.

---

## Development

The codebase is split into three areas:

- `src/pages/` and `src/components/` — the React UI. Routes are declared in `src/App.tsx`.
- `src/features/deals/` — domain types, fee math, constants, and mock fixtures.
- `src/server/` — Express API, Prisma client, Fiber RPC client, state machine, hold policy, and reconcile logic.

Common commands:

```bash
npm run dev          # Vite UI on port 3000
npm run dev:server   # Express API on port 3002
npm run lint         # TypeScript check
npm test             # Vitest unit suite
npm run build        # Production SPA build
```

When changing deal behavior:

1. Update the shared deal type in `src/features/deals/types.ts` and the state machine or policy in `src/server/deals/`.
2. Update `mock-data.ts` so every state still has a fixture.
3. Add or update tests in the adjacent `*.test.ts` file.
4. Run `npm run lint`, `npm test`, and `npm run build`.
5. Run the UI sweep if the change affects layout or routes.

The Fiber spike is independent of the app. Do not wire the UI to a live Fiber node without first resolving the open policy items in the Testing section's known gaps.

---

## Testing

### Commands

```bash
npm run lint          # tsc --noEmit
npm test              # vitest run
npm run build         # vite build
node scripts/ui-sweep.mjs http://localhost:3003
```

### Test coverage

| File | Tests | Covers |
|---|---:|---|
| `src/features/deals/money.test.ts` | 8 | $750 fee math, 8-decimal RUSD base-unit conversion, derived bps labels, USD parsing, validation, 9-state fixture coverage, dashboard totals |
| `src/features/deals/bond.test.ts` | 4 | Bond presets, bps math, buyer total unchanged by bond, refund-plus-bond totals |
| `src/server/deals/stateMachine.test.ts` | 26 | Allowed/blocked transitions, actor guards, TLC-expiry guards, `AWAITING_BOND`, bond funding/invoice guards, dual refund paths, terminal states |
| `src/server/deals/holdPolicy.test.ts` | 7 | Required hold, deadline vs TLC expiry, buffer, review window, 7-day delta, missing TLC |
| `src/server/deals/bondPolicy.test.ts` | 6 | 24-hour funding window, capping before the deal deadline, boundary cases |
| `src/server/deals/reconcile.test.ts` | 28 | Lock, bond request, expire, release, bond return, bond seizure, refund, short-hold refund, expired-TLC precedence, admin alert, terminal-state safety |
| `src/server/delivery/encryptedDelivery.test.ts` | 12 | AES-256-GCM round-trip, fresh IV, manifest schema, key/payment-hash binding, tamper/wrong-key/malformed rejection, size/hash commitments |
| `src/server/fiber/client.test.ts` | 14 | Array RPC params, wire status mapping, hex/numeric TLC-expiry parsing, malformed-hex rejection, typed `new_invoice`/`send_payment`/`get_payment`, settle/cancel |
| `src/server/fiber/preimage.test.ts` | 10 | CSPRNG preimage, SHA-256 commitment vector, AES-256-GCM round-trip, fresh IV, tamper/wrong-key rejection, key parsing |
| `src/server/fiber/holdInvoice.test.ts` | 14 | Create with `Fibt` + `sha256` + RUSD script, final-delta bounds, encrypted-only storage, settle polling, `SETTLEMENT_PENDING`, idempotent Paid/Cancelled, TLC expiry |
| `src/server/deals/vaultService.test.ts` | 14 | Commitment-first payment hold, bond funding policy, encrypted delivery, release/refund, two-leg seizure, projection without preimages |
| `src/server/deals/reconcileWorker.test.ts` | 7 | Bond request, dual-hold lock, missed-deadline seizure, release, missing/premature-bond alerts, no-invoice no-op |
| **Total** | **162** | |

With Node `v24.20.0` and npm `11.19.0`, the unit suite reports 162 passing tests across 13 files. The vault service and worker tests use an in-memory repository and a fake Fiber gateway; the separate CKB live-demo run verifies PostgreSQL and live-node behavior.

### UI sweep

`scripts/ui-sweep.mjs` launches headless Chrome/Edge through the DevTools protocol and visits all 19 routes plus the 404 route at 375px, 768px, and 1440px, including the `AWAITING_BOND`, `DELIVERED`, `RELEASED`, and `REFUNDED` vault screens in both client and creator views. It checks:

- horizontal overflow,
- uncaught exceptions and console errors,
- failed or 4xx/5xx requests,
- the Anton display font,
- the landing-page hero image.

It also writes full-page screenshots to the OS temp folder. The sweep reports 60/60 checks against the local demo.

### Vault API and worker (verified on CKB testnet)

The API routes and worker are implemented and have been exercised against Neon PostgreSQL and live CKB Fiber nodes. The UI remains mock-only:

```bash
npm run start:server        # /api/health + public deal + vault routes
npm run worker:reconcile    # polling reconcile worker
```

For a fresh, idempotent CKB happy-path run:

```bash
npm run demo:prepare        # creates a fresh CKB deal and writes an ignored local key file
npm run demo:live           # payment hold, bond hold, encrypted delivery, release, key verification
```

Set `PREIMAGE_ENCRYPTION_KEY` (32 bytes, hex or base64) before any settle/cancel path and `VAULT_OPERATOR_TOKEN` before the operator routes. A missing operator token disables release/refund/seize/payout with `403`. The payment-hold, bond-hold, and delivery routes are unauthenticated creator/buyer seams; do not expose them publicly as-is.

### Limitations

- No browser end-to-end tests. The sweep is a smoke and responsiveness check, not a user-flow test.
- No API integration tests and no database tests.
- No automated Fiber tests; the spike is a manual, documented testnet run.
- No auth, authorization, rate-limit, or security tests.
- The UI preview state switcher is not a substitute for testing real state transitions.

### Known technical gaps

| Gap | Detail | Status |
|---|---|---|
| CKB dual-hold flow | Payment hold and separate bond hold were funded in sequence against Neon PostgreSQL and live Fiber nodes; reconciliation reached `FUNDS_LOCKED`. | **Proven on CKB testnet.** |
| CKB encrypted delivery and release | AES-256-GCM delivery, operator release, payment settlement, bond return, and delivery-key reveal were completed end to end. | **Proven on CKB testnet.** |
| Bond seizure payout is not atomic | Seizure settles the bond to the merchant node; paying the buyer is a separate Fiber payment. A failure between the two leaves funds at the merchant node. | Documented limitation; operator reconciliation required. |
| Bounded creator authentication | `POST /api/deals` accepts one configured Bearer token mapped to `CREATOR_API_USER_ID`; browser sessions and multi-user auth are not implemented. | Testnet-only; replace with full auth before exposure. |
| Prisma advisories | `npm audit` reports 4 high-severity issues in Prisma 6 dev tooling. The suggested fix is a Prisma 7 major upgrade. | Deferred to avoid breaking the pinned Prisma 6 client. |
| Unproven RUSD leg | The UI uses 8-decimal RUSD base units, but no RUSD channel or UDT invoice has passed on testnet. | **Open.** Keep the RUSD settlement disclaimer until the lifecycle is repeated with RUSD. |
| Migration deployment | The committed migrations are applied to the configured Neon testnet database and exercised by the live CKB run. | **Proven on the configured testnet database.** |

---

## Deployment

**Current status: not deployed.** There is no public URL, VPS, custom domain, CI/CD pipeline, or demo video. The API health check reports `degraded` whenever PostgreSQL or Fiber is unavailable.

### Frontend

```bash
npm run build
```

Deploy `dist/` to any static host. Because the app uses `BrowserRouter`, configure the host to rewrite unknown paths to `index.html` (SPA fallback). Set `VITE_APP_URL` to the public origin at build time.

### API

The API runs TypeScript directly through `tsx`:

```bash
npm run start:server
```

There is no separate production server build script. For a real deployment, add a server build step or run `tsx` under a process manager, set `NODE_ENV=production`, and provide `DATABASE_URL` and `FIBER_RPC_URL`. Set `VITE_APP_URL` separately when building the frontend.

### Database

- Provision PostgreSQL.
- Run `CREATE EXTENSION IF NOT EXISTS citext;`.
- Run `npx prisma migrate deploy`; the initial migration is committed under `prisma/migrations/`.
- Back up the database and restrict network access.

### Fiber

- Run the merchant/escrow node with RPC bound to a private interface.
- Keep the preimage encrypted at rest and never return it to the browser.
- Run a separate buyer node for the demo; the current spike uses two local nodes.
- Testnet only. RUSD funding and the UDT lifecycle are still pending.

### Security checklist

- Do not commit `.env`, node keys, preimages, or RPC passwords.
- The root `.gitignore` covers `.env*`, `.aistudio/`, and the Fiber spike's node data, logs, and binaries.
- Use throwaway testnet keys only.
- Do not expose Fiber RPC through the public reverse proxy.
- Add auth, rate limits, idempotency, and audit logging before handling real money.

See [`docs/deployment.md`](docs/deployment.md) for a fuller checklist. The deployment commands in this section were not executed in the development environment.

---

## Future Improvements

**Integration**

- Add `POST /api/deals` and wire the create-deal form to it.
- Replace mock fixtures with Prisma queries and add a seed script.
- Add creator auth/session and buyer link access control.
- Wire the implemented hold-invoice service to API routes; it currently has no route or worker.
- Wire the vault service: issue the payment hold and bond hold, persist invoice roles, and expose the encrypted delivery flow.
- Add a worker that polls both invoices and calls `cancel_invoice` at `hold_deadline_at`, returns or seizes the bond, and raises `ADMIN_ALERT` on inconsistent states.
- Persist encrypted preimages (the AES-256-GCM service exists) and add idempotency keys around payment actions.

**Blockchain**

- Complete the RUSD channel and UDT invoice lifecycle.
- Run the dual-hold flow end to end on testnet: payment hold → bond hold → encrypted delivery → settle/cancel.
- Implement the separate bond-seizure payout to the buyer and record both transaction legs.
- Reconcile the documented 8-decimal RUSD configuration with the UI constants.
- Record verifiable testnet transaction and channel evidence with explorer links.
- Decide whether the creator share remains on the merchant node or moves to a separate node.

**Product and trust**

- Real card/KYC/M-Pesa partners, or explicit manual operations with disclosures.
- A dispute workflow with evidence capture and admin resolution.
- Demand validation with design partners; the current demand claim is unvalidated.
- Final name, domain, trademark, and social-handle clearance.
- A short demo video and a hosted public deployment.

**Engineering quality**

- Playwright end-to-end tests for the full happy path and refund path.
- API integration tests against a disposable PostgreSQL instance.
- CI for lint, test, build, and the UI sweep.
- Resolve the Prisma 6 dev-tooling advisories (`npm audit` reports 4 high-severity issues; the suggested fix is a Prisma 7 major upgrade).

---

## License and Contributions

**License:** MIT. See [`LICENSE`](LICENSE).

**Contributions:** focused issues and pull requests are welcome. Before opening a pull request:

1. Keep the “real vs mock” labels accurate.
2. Do not commit secrets, node keys, preimages, or real `.env` files.
3. Run `npm run lint`, `npm test`, and `npm run build`.
4. Run the UI sweep if you changed layout or routes.
5. Update the relevant document when behavior changes.

**Security:** do not open a public issue containing a secret or an active node key. Revoke the key first, then report the issue privately.

---

## Repository Structure

```text
holdly/
├── README.md
├── .env.example
├── .gitignore
├── LICENSE
├── package.json
├── package-lock.json
├── index.html
├── metadata.json
├── vite.config.ts
├── tsconfig.json
├── prisma/
│   ├── schema.prisma
│   └── migrations/             # Initial vault migration (+ citext)
├── src/
│   ├── pages/                  # 12 route pages
│   ├── components/
│   │   ├── holdly/             # Deal, receipt, bond, state, and fee components
│   │   └── ui/                 # Button, card, dialog, input primitives
│   ├── features/deals/         # Types, constants, money, bond, fixtures
│   ├── server/
│   │   ├── deals/              # State machine, policies, reconcile
│   │   ├── delivery/           # AES-256-GCM encrypted delivery
│   │   └── fiber/              # Fiber RPC, preimage, hold invoices
│   ├── assets/                 # Hero image
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── scripts/
│   ├── ui-sweep.mjs            # 375/768/1440 headless sweep
│   └── fiber-spike/            # Manual CKB testnet spike (node data gitignored)
└── docs/
    ├── architecture.md
    ├── getting-started.md
    ├── deployment.md
    ├── fiber.md
    ├── vault.md
    └── assets/screenshots/
```

`node_modules/`, `dist/`, `.aistudio/`, and `scripts/fiber-spike/{node-*,logs,dist}` are local artifacts and are ignored.

---

## Documentation

- [Architecture](docs/architecture.md) — components, data flow, state machine, security boundaries.
- [Vault design](docs/vault.md) — dual hold invoices, bond policy, encrypted delivery, failure modes.
- [Getting started](docs/getting-started.md) — setup, database, Fiber, and troubleshooting.
- [Deployment](docs/deployment.md) — build, hosting, database, and Fiber checklist.
- [Fiber integration notes](docs/fiber.md) — CKB testnet spike results, RPC methods, addresses, and the RUSD blocker.
