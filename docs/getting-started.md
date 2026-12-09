# Getting started

> **Read this first:** the UI is a self-contained mock-data demo. You do **not** need PostgreSQL, a Fiber node, or a wallet to run it. The API and the Fiber spike are optional and are documented separately.
>
> For the product overview and the real-vs-mock status, see the root [`README.md`](../README.md). For the system design, see [`architecture.md`](architecture.md).

---

## 1. Prerequisites

| Requirement | Why | Check |
|---|---|---|
| **Node.js 22.12+** | Vitest 5 and Vite 8 require it. This repository was tested with Node `v24.20.0`. | `node --version` |
| **npm 10+** | `package-lock.json` is the canonical lockfile. | `npm --version` |
| **PostgreSQL 15+** (optional) | Only for the Prisma-backed API route. | `psql --version` |
| **Chrome or Edge** (optional) | Only for the headless UI sweep. | Open the browser once. |
| **Fiber `v0.10.1` + ckb-cli `v1.12.0`** (optional) | Only for the manual CKB testnet spike. | See [`fiber.md`](fiber.md). |

There is no Docker setup, no devcontainer, and no Makefile. The project uses npm; `package-lock.json` is the canonical lockfile.

---

## 2. Choose a path

| Path | Time | What you get | Needs |
|---|---:|---|---|
| **A. UI demo** | 2 minutes | Every screen and all nine deal states, with mock data. | Node + npm |
| **B. API + database** | 15 minutes | `/api/health` and the Prisma-backed public-deal lookup. | Node + PostgreSQL |
| **C. Fiber spike** | 30–60 minutes | The manual CKB testnet hold-invoice lifecycle. | Node + Windows PowerShell + funded testnet nodes |

Most readers only need **Path A**.

---

## 3. Path A — run the UI

### Install

```bash
npm install
```

For a clean, lockfile-exact install (recommended in CI):

```bash
npm ci
```

If `npm install` reports a peer-dependency conflict, confirm you are using npm (not Bun or Yarn) and remove any `node_modules` left over from an older lockfile. Then run `npm ci`.

### Configure

The UI reads `VITE_APP_URL` at build time when it creates a placeholder deal link. It falls back to `https://demo.holdly.test` if the variable is missing. The API does not require `VITE_APP_URL` or an `APP_URL`; the server only validates its own optional variables.

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

`.env` is gitignored. `.env.example` contains placeholders only; never commit real credentials.

### Run

```bash
npm run dev
```

The `dev` script starts Vite on port **3000** and binds to `0.0.0.0`. If port 3000 is already in use, override it:

```bash
npm run dev -- --port 3003
```

Open <http://localhost:3003/>. The fastest way to see every lifecycle state is <http://localhost:3003/demo>.

The UI loads local fixtures by default and switches to live API data after a creator signs in at `/login`. Without a session or configured token, the complete mock experience remains available.

### Useful routes

| Route | What to look at |
|---|---|
| `/` | Pitch, three-line vault hero, fee and bond example |
| `/demo` | All nine states; `noindex` |
| `/dashboard` | Creator dashboard, filters, empty state |
| `/deals/new` | Validation, live fee math, and API-backed draft creation when a creator session is active |
| `/deals/deal-longway` | A `FUNDS_LOCKED` creator view with a funded bond |
| `/d/tok-fjord-await` | Public deal page, buyer total, bond terms, key commitment |
| `/d/tok-fjord-await/pay` | Mock checkout; routes to `AWAITING_BOND` |
| `/d/tok-greenline-refunded/status?preview=REFUNDED` | Full checkout refund plus seized bond |
| `/admin` | Mock payment/bond invoice inspector |

---

## 4. Path B — run the API and database

### Configure

Start from the same `.env`:

```dotenv
NODE_ENV=development
PORT=3002
VITE_APP_URL=http://localhost:3003
VITE_API_BASE_URL=
VITE_CREATOR_API_TOKEN=
DATABASE_URL=postgresql://holdly:change-me@localhost:5432/holdly?schema=public
FIBER_RPC_URL=http://127.0.0.1:8237
DELIVERY_STORAGE_DRIVER=filesystem
DELIVERY_STORAGE_DIR=./.holdly-deliveries
LOG_LEVEL=info
```

`VITE_APP_URL` is read only by the frontend at build time. The API does not require it, and there is no server `APP_URL` variable.

Creator access uses the session cookie from `/login` (or `POST /api/auth/login`). `VITE_CREATOR_API_TOKEN` is optional and only a fallback for cookie-less testnet builds; never expose it in a production bundle. Leave `VITE_API_BASE_URL` empty when using the Vite dev proxy to `http://127.0.0.1:3002`.

### Create the database

```bash
createdb holdly
psql holdly -c "CREATE EXTENSION IF NOT EXISTS citext;"
```

The schema uses `citext` for case-insensitive emails. Without the extension, Prisma will fail on the `User.email` column.

### Generate the client and apply the schema

```bash
npx prisma generate
npx prisma migrate dev
```

The initial migration is committed at `prisma/migrations/20261209000000_init/`, including the `citext` extension. `prisma migrate dev` applies it and records the migration history. Use `prisma migrate deploy` outside development.

For a disposable demo database, you can skip the migration and push the schema directly:

```bash
npx prisma db push
```

`db push` is fine for a throwaway demo database. It is not a substitute for a reviewed migration in production.

Use `npm run db:seed` to create the stable CKB demo row, `npm run demo:prepare` to create a fresh CKB happy-path row with a private delivery key, or `POST /api/deals` with `Authorization: Bearer <CREATOR_API_TOKEN>` to create a validated API deal. Set `CREATOR_API_USER_ID` to the creator UUID that token may act for; the same Bearer token is required when submitting encrypted delivery. The public-deal route returns `404` until a deal exists.

**Verification note:** the configured Neon PostgreSQL database and both Fiber testnet nodes have been validated with `npm run check:environment`, and the CKB migration plus dual-hold live demo have completed end to end. A new environment still requires `npm run db:migrate` before seeding or running the API.

### Start the API

```bash
npm run dev:server
```

This runs `tsx watch src/server/index.ts`. The API listens on `PORT` (default `3002`).

For a one-off process without watch mode:

```bash
npm run start:server
```

### Check health

```bash
curl http://localhost:3002/api/health
```

With PostgreSQL running and no Fiber node, expect:

```json
{
  "status": "degraded",
  "service": "holdly-api",
  "checks": { "app": true, "db": true, "fiber": "down" }
}
```

Without PostgreSQL, `db` is `false`. The endpoint still returns HTTP `200`; `status` is the field to read. A `200` does **not** mean every dependency is healthy.

### Try the public-deal route

```bash
curl http://localhost:3002/api/public/deals/ABC123
```

Until a matching `Deal.publicId` exists, this returns:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "No deal found for public id ABC123",
    "requestId": "..."
  }
}
```

---

## 5. Path C — the Fiber spike

The Fiber spike is **separate from the app**. It is a manual, throwaway testnet exercise that proved the CKB hold-invoice lifecycle. It is not wired to the UI or API.

Read, in this order:

1. [`fiber.md`](fiber.md) — observed results, RPC methods, addresses, channel outpoint, and the RUSD blocker.
2. [`scripts/fiber-spike/README.md`](../scripts/fiber-spike/README.md) — node layout, ports, setup scripts, and funding steps.

Quick summary:

```powershell
cd scripts/fiber-spike
.\setup-nodes.ps1
.\start-node.ps1 -Node buyer      # terminal 1
.\start-node.ps1 -Node merchant   # terminal 2
.\status.ps1
```

| Node | RPC | P2P |
|---|---:|---:|
| Buyer | `8227` | `8228` |
| Merchant | `8237` | `8238` |

The spike is Windows PowerShell only. Both nodes need testnet CKB; the buyer also needs RUSD for the unproven UDT leg. Node keys, RPC passwords, logs, and downloaded binaries are gitignored. Use throwaway testnet keys only.

The **CKB lifecycle passed** on 2026-12-03. The **RUSD leg is blocked**: the buyer node has 0 RUSD. A 2026-11-05 faucet claim sent 20 RUSD to a browser-wallet lock, not the buyer node, and later claims fail on the faucet's input. See [`fiber.md`](fiber.md) §6 for the verified transaction and workarounds.

---

## 6. Verify your checkout

Run these before treating the checkout as healthy:

```bash
npm run lint
npm test
npm run build
```

Expected:

- `npm run lint` — `tsc --noEmit` passes with no output.
- `npm test` — **150 tests** pass across 12 files: 8 money, 4 bond, 26 state machine, 7 hold policy, 6 bond policy, 28 reconcile, 12 encrypted delivery, 14 Fiber client, 10 preimage, 14 hold invoice, 14 vault service, 7 reconcile worker. The vault service and worker tests use an in-memory repository and a fake Fiber gateway; they do not prove PostgreSQL or live-node behavior.
- `npm run build` — Vite writes `dist/`.

The API and worker are separate processes; both need `DATABASE_URL`, and the worker also needs `PREIMAGE_ENCRYPTION_KEY`:

```bash
npm run start:server        # API on PORT (default 3002)
npm run worker:reconcile    # polling reconcile worker
```

Neither has been run against a live database or Fiber dual-hold in this environment.

For the responsive smoke check, start the UI first, then:

```bash
node scripts/ui-sweep.mjs http://localhost:3003
```

Expected: **60 checks** (19 routes plus the 404 route, at 3 viewports) report `OK`. The sweep needs Chrome or Edge. If it cannot find a browser, set `CHROME_PATH`:

```powershell
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/ui-sweep.mjs http://localhost:3003
```

The sweep writes screenshots to the OS temp folder under `opencode/ui-sweep`. It is a responsiveness/smoke check, not an end-to-end user-flow test.

---

## 7. Troubleshooting

### `npm install` fails with `ERESOLVE`

- Use npm, not Bun or Yarn.
- Delete `node_modules` and run `npm ci`.
- Confirm Node is 22.12 or newer.
- If the conflict persists, check that `package-lock.json` matches `package.json` and reinstall from the lockfile.

### The API exits immediately

`src/server/env.ts` parses the environment with Zod and throws when a variable has an invalid value. No secret is required for the mock UI; if the API exits, check for a malformed `PORT`, `FIBER_RPC_URL`, or `LOG_LEVEL`, and confirm `.env` exists.

```bash
# Confirm the file exists and contains valid values
cat .env
```

### `db: false` in `/api/health`

- PostgreSQL is not running, or `DATABASE_URL` is wrong.
- The database does not exist.
- The `citext` extension is missing (this usually surfaces during migration, not at health check).
- The Prisma client was not generated after a schema change: run `npx prisma generate`.

### `fiber: "down"` in `/api/health`

This is expected unless a Fiber node is listening at `FIBER_RPC_URL` (default `http://127.0.0.1:8237`). The UI does not need Fiber. Start the merchant node from `scripts/fiber-spike/` if you want the check to pass.

### `type "citext" does not exist`

```bash
psql holdly -c "CREATE EXTENSION IF NOT EXISTS citext;"
```

Then re-run the migration or `prisma db push`.

### Port 3000 or 3001 is already in use

Those ports may belong to an unrelated local app. Do not kill the other process. Run Vite on another port:

```bash
npm run dev -- --port 3003
```

### The UI sweep cannot find Chrome

Set `CHROME_PATH` to the executable. If a previous sweep left a browser on debug port `9333`, close it or change the port in `scripts/ui-sweep.mjs`.

### Vitest refuses to start

Vitest 5 requires Node `^22.12.0 || ^24.0.0 || >=26.0.0`. Upgrade Node. The repository’s `engines.node` is `>=22.12.0`.

### `npm run clean` behavior

`npm run clean` is cross-platform: it runs a small Node script that removes `dist/` and `server.js` with `fs.rmSync`. It does not remove `node_modules`. If you need a full reset, delete `node_modules` and run `npm ci`.

### Prisma reports 4 high-severity advisories

`npm audit` flags Prisma 6 dev-tooling dependencies. The suggested fix is a Prisma 7 major upgrade. The project intentionally stays on Prisma 6 for now; do not run `npm audit fix --force` without reviewing the breaking changes.

---

## 8. Where to make changes

| Area | File |
|---|---|
| Mock deals and lifecycle fixtures | `src/features/deals/mock-data.ts` |
| Fees, review window, RUSD constants | `src/features/deals/constants.ts` |
| Fee math and validation | `src/features/deals/money.ts` |
| Deal state machine | `src/server/deals/stateMachine.ts` |
| Hold policy | `src/server/deals/holdPolicy.ts` |
| Reconcile decisions | `src/server/deals/reconcile.ts` |
| Express routes | `src/server/http.ts`, `src/server/deals/router.ts` |
| Prisma schema | `prisma/schema.prisma` |
| Responsive sweep | `scripts/ui-sweep.mjs` |
| Fiber spike | `scripts/fiber-spike/` |

Before changing the RUSD constants, read the known gaps in the README and [`architecture.md`](architecture.md) §12. Testnet RUSD uses 8 decimals: the 2026-11-05 faucet output encodes `20 RUSD` as `2,000,000,000` base units on-chain. Do not change `RUSD_DECIMALS` without new on-chain evidence.

---

## 9. What to read next

- [`README.md`](../README.md) — product overview, real-vs-mock table, fee model, screenshots.
- [`architecture.md`](architecture.md) — components, data model, state machine, Fiber flow, security boundaries.
- [`deployment.md`](deployment.md) — build, hosting, database, and Fiber deployment checklist.
- [`fiber.md`](fiber.md) — the actual CKB testnet evidence and the RUSD blocker.
