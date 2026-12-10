# Holdly

**Bonded delivery vaults for cross-border creative work.**
_Held until delivered. Bonded until it is. Encrypted until paid._

[![CI](https://github.com/zynorr/holdly/actions/workflows/ci.yml/badge.svg)](https://github.com/zynorr/holdly/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-232%20passing-brightgreen)
![Fiber](https://img.shields.io/badge/Fiber-v0.10.1-blue)
![Network](https://img.shields.io/badge/CKB-testnet-orange)

> **Testnet prototype.** No mainnet or real money. The live path has been exercised end to end on CKB testnet; card checkout, fiat/M-Pesa payout, RUSD settlement, and public hosting are not implemented.

Holdly is an escrow link for a single creative project. A creator sends one link containing the scope, price, deadline, delivery bond, and fee breakdown. The buyer pays into a Fiber **hold invoice**. The creator funds a **separate bond**. The deliverable is encrypted locally with a key committed to the invoice, and the buyer can approve, dispute, download, and verify it.

The point is trust without a marketplace: the buyer does not pay a stranger upfront, and the creator does not deliver unpaid work.

---

## Reviewer quick start (2 minutes, no database)

```bash
npm ci
npm run dev -- --port 3003
```

Open <http://localhost:3003/demo> to see all nine deal states with fixtures, or continue below for the live testnet path.

| If you want to see | Open |
|---|---|
| Product story and fee model | `/` |
| All nine states in one place | `/demo` |
| Buyer deal page (fixture) | `/d/tok-fjord-await` |
| Live creator workspace | `/signup` (new account) or `/login` → `/dashboard` |
| Live operator controls | `/admin` |

The fixture experience needs no API, database, Fiber node, or wallet. Live features appear after you create an account at `/signup` or sign in at `/login`; both need the API and database.

---

## What works today

| Capability | Status | Where |
|---|---|---|
| Local fixture UI across all 9 states | ✅ Working | `src/pages/DemoGalleryPage.tsx`, `src/features/deals/mock-data.ts` |
| Creator sign-up, sign-in, scrypt passwords, revocable DB sessions | ✅ Working | `src/server/auth/`, `/signup`, `/login` |
| API-backed deal drafts with a **default 15% bond** | ✅ Working | `POST /api/deals`, `src/pages/CreateDealPage.tsx` |
| Buyer capability links (`#k=…`, hashed, rotatable) | ✅ Working | `src/server/deals/buyerToken.ts`, `dealAccess.ts` |
| Creator prepares the commitment-first payment hold | ✅ Working | `POST /vault/payment-hold`, creator page |
| Hosted payment and bond funding from the shared testnet wallet | ✅ Working | `POST /vault/pay`, live checkout, creator bond card |
| Live checkout: real Fiber invoice, state polling | ✅ Working | `/d/:token/pay`, `LiveCheckoutPage` |
| Bond invoice creation and funding | ✅ Working | `POST /vault/bond-hold`, creator page |
| Reconcile worker: both holds → `FUNDS_LOCKED` | ✅ Working | `reconcileWorker.ts` |
| Review-window auto-release after 48h (requires ≥1h TLC buffer) | ✅ Implemented + tested | `reconcile.ts`, `reconcileWorker.ts` |
| AES-256-GCM delivery, manifest verification, one delivery per deal | ✅ Working | `src/server/delivery/`, `src/lib/encryptedDelivery.ts` |
| Buyer approve → release → key reveal → download/decrypt | ✅ Working | `POST /vault/approve`, buyer status page |
| Buyer dispute + operator resolution | ✅ Working | `POST /vault/dispute`, `/vault/dispute/resolve` |
| Refund, bond seizure, bond payout routes + operator console | ✅ Implemented; refund verified live, seizure/payout unit-tested | `vaultRouter.ts`, `/admin` |
| Readiness contract, idempotency keys, one-delivery index | ✅ Working | `/api/ready`, `Idempotency-Key`, migrations |
| Filesystem artifact store; S3-compatible adapter | ✅ Filesystem live; S3 adapter unit-tested with a mock transport | `src/server/delivery/artifactStore.ts` |
| Public deployment, card checkout, M-Pesa, RUSD, hosted LSP | ❌ Not deployed; Cloudflare Pages config is ready | See limitations and post-hackathon notes |

### Verified live on CKB testnet

Deal `19BCJTBJV7ZS` completed the real path:

```
DRAFT → payment hold OPEN → buyer pays → Received
      → AWAITING_BOND (bond invoice issued) → bond paid → Received
      → FUNDS_LOCKED → encrypted delivery → DELIVERED
      → buyer approves → RELEASED + key REVEALED
      → buyer fetches key + ciphertext → decrypts → plaintext hash matches
```

Evidence and commands: [`docs/testnet-runbook.md`](docs/testnet-runbook.md).


---

## How it works

```mermaid
flowchart LR
  C["Creator browser<br/>session cookie"] --> API["Express API"]
  B["Buyer browser<br/>capability link #k=…"] --> API
  O["Operator console<br/>VAULT_OPERATOR_TOKEN"] --> API
  API --> DB[("PostgreSQL / Neon")]
  API --> FS["Encrypted artifact storage<br/>filesystem or S3"]
  API --> W["Reconcile worker"]
  W --> FN["Merchant Fiber node<br/>hold invoices, settle/cancel"]
  B -. "pays invoice" .-> FN
  FN <--> CKB[("CKB testnet / Fiber")]
```

### The escrow lifecycle

1. **Draft.** Creator signs in and creates an API draft. The API stores scope, amount, deadline, and a default 15% bond, and returns a one-time buyer capability token.
2. **Commit.** The creator generates a 32-byte key `K` in the browser, sends `SHA-256(K)` to the API, and the merchant node issues a Fiber hold invoice with that payment hash. No preimage is stored yet.
3. **Pay.** The buyer opens the capability link, sees the real invoice, and pays from a Fiber wallet. The reconcile worker observes `Received`.
4. **Bond.** The creator funds a second, separate hold invoice. Only when both holds are `Received` does the worker move the deal to `FUNDS_LOCKED`.
5. **Deliver.** The creator selects a file, encrypts it locally with AES-256-GCM under `K`, and submits ciphertext + manifest. The API verifies the key commitment and stores one delivery, capped at 10 MiB.
6. **Review.** The buyer can approve or dispute. Approval settles the payment, returns the bond, reveals `K`, and moves the deal to `RELEASED`.
7. **Download.** The buyer fetches the released key and ciphertext with the capability, verifies the commitment, ciphertext hash, AES-GCM tag, plaintext hash, and size, then downloads the decrypted file. Plaintext never reaches the server.

Deadline paths (refund, bond seizure/payout, dispute) are implemented server-side; refund is verified live, while seizure/payout are unit-tested only.

### Security model

| Actor | Credential | Scope |
|---|---|---|
| Creator | httpOnly session cookie from `/signup` or `POST /api/auth/login` | Own deals, payment/bond preparation, delivery |
| Buyer | High-entropy capability token in the URL **fragment** (`#k=…`), sent as `x-holdly-buyer-token` | Read deal/vault, approve, dispute, download after release |
| Operator | `x-holdly-operator-token` header | Release, refund, seize, bond payout, resolve dispute |
| Automation | `CREATOR_API_TOKEN` bearer (testnet fallback) | Same as creator; optional |

- Only the SHA-256 hash of a session or buyer token is stored.
- Mutations accept `Idempotency-Key`; replayed keys return the stored response, conflicting requests get `409`.
- Artifacts live in private storage; the API streams them only through authorized routes.
- Preimages are encrypted at rest with `PREIMAGE_ENCRYPTION_KEY`.
- **Not implemented:** CORS, rate limits, CSRF-specific middleware, email delivery, production audit pipeline.

See [`docs/architecture.md`](docs/architecture.md) for the full design and [`docs/api.md`](docs/api.md) for every endpoint.

---

## Repository map

```text
src/
  pages/                 Route screens (landing, login, dashboard, deal, checkout, status, admin, demo)
  components/holdly/     Domain UI (delivery card, fee breakdown, bond panel, timeline, state badges)
  components/ui/         Button, card, input, dialog primitives
  features/deals/        Types, money/bond math, validation, fixtures, constants
  lib/api.ts             Browser API client (sessions, capability header, vault actions)
  lib/encryptedDelivery.ts  Browser AES-GCM encrypt/decrypt + manifest checks
  server/                Auth, deal/vault routes, Fiber, delivery storage, reconcile worker
public/                  Cloudflare Pages redirects, headers, invocation routes
functions/api/           Cloudflare Pages Function that proxies /api to the API origin
prisma/                  Schema, migrations, seed
scripts/                 Readiness, live demo, invoice payment, public-node helper, UI sweep
docs/                    Reviewer guide, architecture, API, runbook, Fiber/vault deep dives
```

Entry points for reviewers: `src/App.tsx` (routes), `src/server/deals/vaultService.ts` (money lifecycle), `src/server/deals/vaultRouter.ts` (HTTP contract), `src/lib/encryptedDelivery.ts` (crypto).


---

## Run the live testnet path

Read [`docs/testnet-runbook.md`](docs/testnet-runbook.md). Short version:

```bash
cp .env.example .env          # fill DATABASE_URL, Fiber RPC, preimage key, operator token
npm ci
npx prisma generate
npx prisma migrate deploy
npm run check:testnet         # must print READY

npm run start:server          # terminal 1
npm run worker:reconcile      # terminal 2
npm run dev -- --port 3003    # terminal 3
```

Then create an account at `/signup` (or sign in), create a deal, prepare the payment hold, and pay the invoice from your testnet Fiber node:

```bash
npm run testnet:pay -- --deal <PUBLIC_ID> --role payment
npm run testnet:pay -- --deal <PUBLIC_ID> --role bond
```

Self-hosting Fiber? Use the **release tarball**, not a debug build. Public testnet relays, channel reserves (99 CKB per side), and the v0.10.1 vs v0.11.0-rc2 caveat are in [`docs/fiber.md`](docs/fiber.md) §3.

---

## Commands

| Command | Purpose |
|---|---|
| `npm run dev -- --port 3003` | Fixture UI with Vite proxy to the API |
| `npm run start:server` | Express API |
| `npm run worker:reconcile` | Poll Fiber and advance deal states |
| `npm run check:testnet` | One-shot readiness contract (DB, Fiber, storage, keys, auth) |
| `npm run testnet:pay -- --deal <ID> --role payment\|bond` | Pay an invoice from the local buyer node, then reconcile once |
| `npm run testnet:public-node` | Inspect/connect/open a channel with a Fiber testnet public relay |
| `npm run testnet:host` | Run the API + worker beside Fiber for Tailscale Funnel hosting |
| `npm run testnet:host:stop` | Stop the testnet host processes |
| `npm run creator:password -- <email> <password>` | Set a creator password and revoke their sessions |
| `npm run db:migrate` / `db:seed` | Apply migrations / seed the demo creator and deal |
| `npm run lint` | TypeScript check |
| `npm test` | Vitest suite |
| `npm run build` | Production UI build |
| `node scripts/ui-sweep.mjs` | Headless 375/768/1440 responsive/a11y smoke check |

---

## Testing and evidence

- **232 unit/route tests** across 27 files (`npm test`).
- Type check + production build are CI gates.
- The live testnet run is documented with the exact observed state transitions in [`docs/testnet-runbook.md`](docs/testnet-runbook.md).
- Fiber behavior (async settlement, no auto-expiry of paid holds, TLC windows) is recorded in [`docs/fiber.md`](docs/fiber.md).
- The UI sweep checks all routes at three viewports for overflow, console errors, failed requests, font/image loading.

---

## Known limitations (honest list)

| Area | Limitation |
|---|---|
| Payment UX | Testers need a Fiber wallet or the local `testnet:pay` helper; there is no hosted payer or card checkout |
| Review window | The reconcile worker releases automatically after 48h when at least 1h of TLC settle buffer remains; otherwise it raises `ADMIN_ALERT`. Covered by decision and worker tests; not yet observed live (48h wait) |
| Disputes | Buyer can open with a text reason; evidence upload and notifications are missing |
| Bond seizure/payout | Implemented and unit-tested, but not executed against live Fiber |
| RUSD | Unfunded/unproven; live path is CKB only |
| Storage | Filesystem is the default; S3 adapter is unit-tested with a mock transport, not a real bucket |
| Hosting | No public deployment, domain, CDN, or production reverse proxy committed |
| Security | No rate limiting, CSRF middleware, or audit-event writer; operator token is entered in the browser tab |
| Notifications | No email or chat notifications |
| Fixtures | Mock states remain available by design and are labeled separately from live deals |

### Post-hackathon, explicitly not in the UI

- M-Pesa sandbox payout (Daraja/Safaricom); cash-out page/routes were removed.
- Card checkout, KYC, fiat on/off-ramps, mainnet settlement.
- Hosted-LSP wallets: evaluated in [`docs/fiber-lsp-sdk.md`](docs/fiber-lsp-sdk.md), not integrated. It requires Fiber v0.11 and an LSP operator.

---

## Documentation

| Document | Read it for |
|---|---|
| [`docs/README.md`](docs/README.md) | Documentation index and reading order |
| [`docs/reviewer-guide.md`](docs/reviewer-guide.md) | 5-minute code and demo tour, what to verify |
| [`docs/architecture.md`](docs/architecture.md) | Components, data model, state machine, trust boundaries |
| [`docs/api.md`](docs/api.md) | Endpoint reference, auth, idempotency, errors |
| [`docs/testnet-runbook.md`](docs/testnet-runbook.md) | Exact live CKB walkthrough and verified run |
| [`docs/fiber.md`](docs/fiber.md) | Fiber behavior, public nodes, release builds, RUSD blocker |
| [`docs/vault.md`](docs/vault.md) | Vault design, dual holds, key commitment, failure modes |
| [`docs/deployment.md`](docs/deployment.md) | Environment, hosting, migrations, security checklist |
| [`docs/cloudflare-pages.md`](docs/cloudflare-pages.md) | Import the UI into Cloudflare Pages with a same-origin API proxy |
| [`docs/render.md`](docs/render.md) | Import the API Blueprint into Render, free worker trigger, Fiber caveats |
| [`docs/getting-started.md`](docs/getting-started.md) | Fixture UI, API, and testnet setup from zero |
| [`docs/fiber-lsp-sdk.md`](docs/fiber-lsp-sdk.md) | Hosted-LSP wallet SDK evaluation (not integrated) |

---

## License

MIT — see [`LICENSE`](LICENSE). Testnet only; no real-money transactions.

A separate no-bond deal (`AK8YH9UCZD9D`) was refunded through the operator route and ended `REFUNDED` with its Fiber invoice `CANCELLED`.
