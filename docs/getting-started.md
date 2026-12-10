# Getting started

Three paths, in increasing setup cost:

| Path | Time | What you get | Needs |
|---|---:|---|---|
| **A. Fixture UI** | 2 min | Every screen and all nine states | Node + npm |
| **B. API + database** | 10 min | Creator sessions, live drafts, vault state | Node + PostgreSQL/Neon |
| **C. Live CKB testnet** | 30–60 min | Real holds, delivery, approval, download | B + Fiber nodes + funded channel |

Most reviewers only need **Path A**. The full live walkthrough is in [`testnet-runbook.md`](testnet-runbook.md).

## Prerequisites

- Node.js **22.12+** (tested with 24.20)
- npm 10+
- Optional: PostgreSQL 15+ or a Neon connection string
- Optional: Fiber `v0.10.1` **release build** and testnet CKB

```bash
node --version
npm --version
```

## Path A — fixture UI

```bash
npm ci
npm run dev -- --port 3003
```

Open <http://localhost:3003>.

| Route | What to inspect |
|---|---|
| `/` | Product story, fee model, bond explanation |
| `/demo` | All nine states, one fixture each, `noindex` |
| `/deals/deal-longway` | Creator view with a funded bond |
| `/d/tok-fjord-await` | Buyer scope, fees, bond terms, key commitment |
| `/d/tok-fjord-await/pay` | Fixture checkout (no card, no Fiber) |
| `/d/tok-greenline-refunded/status?preview=REFUNDED` | Refund + seized bond |
| `/admin` | Operator console + fixture inspector |
| `/signup`, `/login` | Real creator account creation and session form (need the API for live access) |

Fixture pages are labeled as fixtures. They make no API or Fiber calls.

## Path B — API and database

### 1. Configure

```bash
cp .env.example .env
```

Minimum for local API:

```dotenv
NODE_ENV=development
PORT=3002
DATABASE_URL=postgresql://holdly:change-me@localhost:5432/holdly?schema=public
FIBER_RPC_URL=http://127.0.0.1:8237
FIBER_BUYER_RPC_URL=http://127.0.0.1:8227
PREIMAGE_ENCRYPTION_KEY=<32-byte hex or base64>
PREIMAGE_KEY_VERSION=v1
VAULT_OPERATOR_TOKEN=<32-byte hex>
DELIVERY_STORAGE_DRIVER=filesystem
DELIVERY_STORAGE_DIR=./.holdly-deliveries
VITE_APP_URL=http://localhost:3003
VITE_API_BASE_URL=
LOG_LEVEL=info
```

`VITE_*` values are inlined by Vite at build time; the API does not read them.

### 2. Database

```bash
npx prisma generate
npx prisma migrate deploy
```

The schema needs PostgreSQL `citext`; the initial migration creates it.

Optional demo seed:

```bash
npm run db:seed
```

Create an account in the UI at `/signup`; no CLI step is needed. The seed creates a
`demo-creator@holdly.test` row with a placeholder hash, so give it a password only if you
want to use that pre-made account:

```bash
npm run creator:password -- demo-creator@holdly.test 'a-strong-testnet-password'
```

### 3. Run

```bash
npm run start:server      # terminal 1
npm run dev -- --port 3003 # terminal 2
```

Open `/signup` to create an account (or `/login` if you already have one), then create a deal. It will appear in the dashboard's **Live testnet deals** section once the API persists it.

### 4. Verify

```bash
curl http://localhost:3002/api/health
curl http://localhost:3002/api/ready
npm run check:testnet
```

`/api/ready` returns `200` only when DB, Fiber, storage, encryption, creator auth, and operator auth all pass.

## Path C — live CKB testnet

Follow [`testnet-runbook.md`](testnet-runbook.md). In short:

```bash
npm run check:testnet
npm run start:server
npm run worker:reconcile
npm run dev -- --port 3003
```

Then create a deal, prepare the payment hold, and pay the invoices with the local buyer node:

```bash
npm run testnet:pay -- --deal <PUBLIC_ID> --role payment
npm run testnet:pay -- --deal <PUBLIC_ID> --role bond
```

If you self-host Fiber, use the **release tarball**, not a debug build. Public testnet relays and version caveats: [`fiber.md`](fiber.md) §3.

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev -- --port 3003` | Fixture/live UI |
| `npm run start:server` | API |
| `npm run worker:reconcile` | Reconcile Fiber state into the DB |
| `npm run check:testnet` | Readiness contract |
| `npm run testnet:pay` | Pay a hold invoice from the buyer node |
| `npm run testnet:public-node` | Inspect/connect/open a channel with a public relay |
| `npm run creator:password` | Set a password, revoke sessions |
| `npm run db:migrate` / `db:seed` | Migrations / demo data |
| `npm run lint` / `npm test` / `npm run build` | CI gates |
| `node scripts/ui-sweep.mjs` | Responsive/a11y smoke check |

## Troubleshooting

| Symptom | Check |
|---|---|
| API exits at startup | `.env` parsing; `NODE_ENV=production` requires S3 settings + HTTPS |
| `/api/ready` 503 | Run `npm run check:testnet`; it names the failing dependency |
| Login 401 | Creator exists? Password set with `npm run creator:password` |
| Live draft missing from dashboard | API base URL/proxy; are you signed in? |
| Buyer link returns 401 | The capability is in `#k=…`; rotating invalidates old links |
| Worker not advancing | Is it running? Are Fiber merchant RPC and invoice states reachable? |
| Delivery refused | Deal must be `FUNDS_LOCKED`; payment and bond both `Received` |
| Download empty/404 | Artifact storage configured? Delivery had ciphertext? |

## Where to read next

- [`reviewer-guide.md`](reviewer-guide.md) — what to verify
- [`architecture.md`](architecture.md) — design and boundaries
- [`api.md`](api.md) — endpoints
- [`vault.md`](vault.md) — dual-hold/key design
- [`fiber.md`](fiber.md) — Fiber behavior and testnet nodes
