# Deployment

> **Status: not deployed.** There is no public URL, VPS, custom domain, CI/CD pipeline, or demo video. This document is a runbook for a future deployment; it does not describe a live environment.
>
> The project is a **testnet prototype**. Do not use it to move real money. The UI is mock data, and the API/Fiber integration is testnet-only. The CKB dual-hold vault, API routes, worker, encrypted delivery, release, refund, and bond-return paths have been run end-to-end against Neon PostgreSQL and live Fiber nodes. RUSD remains blocked pending funded Stable++ RUSD liquidity.

---

## 1. What is deployable today

| Piece | State | Can be deployed? | Notes |
|---|---|---|---|
| React SPA | Working, mock data | **Yes** | Static build in `dist/`; needs SPA fallback. |
| Express API | Testnet scaffold | **Yes, with caveats** | Runs through `tsx`; no compiled server build. Health, one lookup, and vault routes. The vault routes have not run against PostgreSQL. |
| PostgreSQL schema | Defined; initial migration committed | **With setup** | Apply with `prisma migrate deploy` (or `prisma db push` for a disposable demo). |
| Fiber merchant node | Live CKB testnet integration | **Testnet only** | CKB dual-hold, encrypted delivery, release, refund, and bond-return paths are proven; RUSD remains unproven. |
| Smart contracts | None | **N/A** | No Holdly contracts, ABIs, or deployment scripts exist. The RUSD UDT type script is an existing testnet asset, not a Holdly contract. |

There is no Dockerfile, no `docker-compose.yml`, no Kubernetes manifest, no Terraform, and no CI workflow in the repository.

---

## 2. Recommended topology

```mermaid
flowchart TB
  subgraph Public["Public internet"]
    U["Visitor / buyer browser"]
  end

  subgraph Edge["Edge"]
    CDN["Static host / CDN\nReact SPA + SPA fallback"]
    RP["Reverse proxy\nTLS, request limits"]
  end

  subgraph App["Application network"]
    API["Express API\nNode 22.12+ / tsx"]
    PG[("PostgreSQL 15+\nprivate network")]
  end

  subgraph Fiber["Fiber network — testnet only"]
    MN["Merchant / escrow node\nRPC bound to private interface"]
    BN["Buyer node\nseparate host or local demo"]
    CKB["CKB testnet (Fibt)"]
  end

  U --> CDN
  U --> RP
  RP --> API
  API --> PG
  API -.->|"health check only"| MN
  MN <-->|"hold invoice / TLC"| BN
  MN <--> CKB
  BN <--> CKB
```

Key points:

- Serve the SPA and API on the **same site** (for example `app.example.com` and `app.example.com/api`) or add CORS. The API currently has **no CORS middleware**, so a cross-origin browser call will fail once the UI is wired to it.
- Keep the Fiber RPC port off the public internet. The app’s default `FIBER_RPC_URL` is `http://127.0.0.1:8237`, and the spike binds RPC to localhost.
- The dashed API → Fiber edge now carries invoice RPC through the vault service and worker, but no live dual-hold has been executed. Treat it as unproven.

---

## 3. Frontend deployment

### Build

```bash
npm ci
npm run build
```

Vite writes the static site to `dist/`.

The build includes a small custom plugin in `vite.config.ts` that copies `src/assets/` to `dist/src/assets/`. Do not remove it; some root-relative asset URLs depend on it.

### SPA fallback

The app uses `BrowserRouter`. A static host must rewrite unknown paths to `index.html`, otherwise deep links such as `/d/tok-fjord-await` return a host-level 404.

Examples:

**Netlify** — `public/_redirects` or a host rule:

```text
/*  /index.html  200
```

**Vercel** — `vercel.json`:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**Nginx**:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

**Caddy**:

```caddyfile
try_files {path} /index.html
```

### Environment

`VITE_APP_URL` is read by the frontend when it builds deal links. Vite inlines `VITE_*` variables at **build time**, so rebuild the bundle for each environment:

```bash
VITE_APP_URL=https://app.example.com npm run build
```

On PowerShell:

```powershell
$env:VITE_APP_URL = 'https://app.example.com'
npm run build
```

The fallback is `https://demo.holdly.test`, which is a placeholder and does not resolve to a deployed Holdly site.

The create-deal UI uses the httpOnly creator session established at `/login`; `VITE_API_BASE_URL` remains optional. The testnet-only `VITE_CREATOR_API_TOKEN` is a fallback for builds that cannot use cookies and must not be used for production authentication. If the API is served from the same origin, leave `VITE_API_BASE_URL` empty; local Vite development proxies `/api` to port 3002.

### Static hosting checklist

- [ ] Build succeeds.
- [ ] `dist/index.html` exists.
- [ ] Deep link `/demo` loads directly (SPA fallback works).
- [ ] Assets load over HTTPS with no mixed-content warnings.
- [ ] `VITE_APP_URL` matches the public origin.
- [ ] `/demo` remains `noindex, nofollow` (the page sets the meta tag at runtime).
- [ ] The site-wide testnet disclaimer is visible.

---

## 4. API deployment

### How it runs

The API is TypeScript executed directly by `tsx`:

```bash
npm run start:server
```

There is **no production server build script** and no `server.js` output. `npm run build` builds the frontend only.

Options:

1. **Process manager** — run `npm run start:server` under systemd, PM2, or a container entrypoint with a restart policy.
2. **Add a build step** — compile `src/server/` with `tsc` or bundle it with esbuild, then run the output. This is not implemented; if you add it, keep the `tsx` development path working.

### Required environment

The API needs no secret to start; `DATABASE_URL` is optional for `/api/health`, and `FIBER_RPC_URL` defaults to localhost. The vault routes need a database, and the settle/cancel paths and worker need the preimage key. A production-shaped process typically sets:

```dotenv
NODE_ENV=production
PORT=3002
DATABASE_URL=postgresql://holdly:...@db.internal:5432/holdly?schema=public
FIBER_RPC_URL=http://fiber-merchant.internal:8237
PREIMAGE_ENCRYPTION_KEY=<32-byte hex or base64>
PREIMAGE_KEY_VERSION=v1
DELIVERY_STORAGE_DRIVER=s3
DELIVERY_S3_ENDPOINT=https://s3.example.internal
DELIVERY_S3_REGION=us-east-1
DELIVERY_S3_BUCKET=holdly-private-deliveries
DELIVERY_S3_ACCESS_KEY_ID=<service access key>
DELIVERY_S3_SECRET_ACCESS_KEY=<service secret>
DELIVERY_S3_FORCE_PATH_STYLE=false
VAULT_OPERATOR_TOKEN=<32-byte hex>
CREATOR_API_TOKEN=<32-byte hex>
CREATOR_API_USER_ID=<creator UUID>
LOG_LEVEL=info
```

`VAULT_OPERATOR_TOKEN` gates release/refund/seize/bond-payout/dispute-resolution through the `x-holdly-operator-token` header; the `/admin` console collects that token in the browser tab and calls the same routes. `CREATOR_API_TOKEN` plus `CREATOR_API_USER_ID` gate `POST /api/deals` and encrypted delivery through `Authorization: Bearer ...`; when either creator variable is unset, those creator actions return `403`. Payment-hold now requires the owning creator (session or bearer) because the creator supplies `SHA-256(K)`. Bond-hold also requires the owning creator and stays unavailable until the buyer payment is `RECEIVED`; the reconcile worker remains the authority that marks the deal `FUNDS_LOCKED` once both holds are funded.

Encrypted delivery storage defaults to the local filesystem for development and tests. Production refuses to start unless `DELIVERY_STORAGE_DRIVER=s3` and all S3-compatible settings are present. The bucket must be private; only the API service credentials should have access. The API signs object `PUT` and `GET` requests with AWS Signature V4 and supports AWS S3, Cloudflare R2, MinIO, and compatible providers.

### Buyer capability links

Each deal has a buyer capability token. Only its SHA-256 hash and expiry (30 days) are stored. The creator receives the raw token once at creation or by calling `POST /api/deals/:publicId/buyer-token`, which rotates it and invalidates the previous link.

The shareable link places the token in the URL fragment, for example `/d/<publicId>#k=<token>`. Browsers never send fragments to the server, so the token stays out of access logs and Referer headers. The SPA stores it for the session and sends it as `x-holdly-buyer-token` on deal, vault, artifact, and delivery-key reads. A public ID alone returns `401`.

### Readiness

`GET /api/health` reports whether the process and its core dependencies are alive. `GET /api/ready` is the stricter testnet contract: it checks PostgreSQL, Fiber `node_info`, artifact storage, the preimage encryption key, creator authentication, and operator authentication. It returns `200 { status: "ready" }` only when every check passes, and `503` with per-check details otherwise. It never returns secret values.

### Creator sessions

Creators sign in with `POST /api/auth/login` (`{ email, password }`). The API verifies a scrypt password hash and sets a hashed, revocable session in an httpOnly cookie (`holdly_session`). `GET /api/auth/session` returns the active creator; `POST /api/auth/logout` revokes the session. `POST /api/deals` and encrypted delivery accept the session cookie, with the bearer token retained only for automation.

Set a creator password on the testnet database without reseeding:

```bash
npm run creator:password -- demo-creator@holdly.test holdly-demo-password
```

Run the readiness contract from the CLI before starting a lifecycle run:

```bash
npm run check:testnet
```

The reconcile worker is a second process:

```bash
npm run worker:reconcile
```

It polls every `RECONCILE_INTERVAL_MS` (default 30s). Run it under the same process manager with a restart policy; it must not run more than once per environment without a database-backed lock.

`VITE_APP_URL` is a separate frontend build-time value; set it when building the SPA, not on the API server. There is no server `APP_URL` variable.

### Reverse proxy

Put the API behind a TLS-terminating reverse proxy and:

- forward `X-Request-Id` if you want to preserve upstream IDs (the app generates one if absent),
- cap request bodies (the app already limits JSON to 64 KB),
- set sane timeouts (the Fiber RPC client uses a 10-second timeout),
- do **not** expose the Fiber RPC port.

The app has bounded creator/operator token authentication, browser creator sessions, buyer capability links, and `Idempotency-Key` replay protection. It still has no rate limiting, CSRF-specific protection, or production-grade audit pipeline. Do not put it in front of real money or personal data in its current state.

**Post-hackathon (not in the UI):** M-Pesa sandbox payout (Daraja/Safaricom), card checkout, KYC, fiat on/off-ramps, and mainnet settlement. The cash-out page, route, receipt line, and landing-page comparison were removed so the UI only presents implemented, end-to-end-tested functionality.

### Health check

```bash
curl -fsS https://app.example.com/api/health
```

The endpoint returns HTTP `200` even when dependencies are down:

```json
{
  "status": "degraded",
  "service": "holdly-api",
  "checks": { "app": true, "db": false, "fiber": "down" }
}
```

If you wire this to a load balancer, check the `status` field, not just the status code. A stricter readiness endpoint does not exist yet.

---

## 5. Database deployment

### Provision

- PostgreSQL 15 or newer.
- A dedicated database and least-privilege application role.
- TLS between the API and the database.
- Network access limited to the API hosts.

### Enable `citext`

```sql
CREATE EXTENSION IF NOT EXISTS citext;
```

The `User.email` column uses `citext`. Without the extension, schema creation fails.

### Migrations

The initial migration is committed at `prisma/migrations/20261209000000_init/` and includes the `citext` extension.

**Recommended for a durable environment**

1. Apply the committed migration:

   ```bash
   npx prisma migrate deploy
   ```

2. For future schema changes, create a migration in development with `npx prisma migrate dev --name <change>` and commit it.
3. Verify the migration history and take a backup before deploying.

**Disposable demo only**

```bash
npx prisma db push
```

`db push` can drop or alter data without a migration history. Do not use it for a database you intend to keep.

**Verification note:** the committed migrations were deployed to the configured Neon PostgreSQL testnet database and exercised by the live CKB demo. Apply them with `npm run db:migrate` in each new environment before starting the API or worker.

### Seed data

The repository includes `npm run db:seed` for the stable CKB demo row and `npm run demo:prepare` for a fresh idempotent happy-path row. The frontend does not read the database. The database-backed routes are:

```text
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/session
GET  /api/public/deals/:publicId
POST /api/deals                         (creator session cookie or Bearer token)
POST /api/deals/:publicId/buyer-token   (creator; rotates the buyer capability)
GET  /api/deals/:publicId/vault
GET  /api/deals/:publicId/vault/delivery-key   (after RELEASED; unauthenticated)
POST /api/deals/:publicId/vault/payment-hold   (creator; commitment-first hold)
POST /api/deals/:publicId/vault/bond-hold      (creator; after payment received)
POST /api/deals/:publicId/vault/delivery     (owner creator; one delivery, ≤10 MiB)
POST /api/deals/:publicId/vault/approve        (buyer capability; release)
POST /api/deals/:publicId/vault/dispute        (buyer capability)
POST /api/deals/:publicId/vault/dispute/resolve (operator)
POST /api/deals/:publicId/vault/release        (operator)
POST /api/deals/:publicId/vault/refund         (operator)
POST /api/deals/:publicId/vault/seize          (operator)
POST /api/deals/:publicId/vault/bond-payout    (operator)
```

`POST /api/deals` and `POST /api/deals/:publicId/vault/delivery` are available for API clients and require `Authorization: Bearer <CREATOR_API_TOKEN>`. The server maps the token to `CREATOR_API_USER_ID`; it never accepts a caller-supplied creator UUID. A fresh database has no deals until that route, `npm run db:seed`, or `npm run demo:prepare` creates one. The operator routes require `VAULT_OPERATOR_TOKEN`; delivery also requires `PREIMAGE_ENCRYPTION_KEY`.

### Backup and retention

- Enable automated backups and point-in-time recovery if the database contains anything you care about.
- The CKB live run wrote and verified `Preimage`, `Delivery`, `LedgerEntry`, and `DealEvent` rows in Neon. `IdempotencyKey` now has a writer; `AuditEvent` still has none, so production accounting and audit requirements need additional review.

---

## 6. Fiber deployment

> **Testnet only.** The CKB lifecycle passed; the RUSD leg is unproven. Do not connect this to mainnet or real funds.

### What exists

- Two local Fiber `v0.10.1` nodes: buyer and merchant.
- A 500 CKB private channel, buyer → merchant.
- A proven hold-invoice lifecycle: create with `payment_hash`, pay → `Received`, settle → `Paid`, cancel → `Cancelled` + refund, unpaid → `Expired`.
- A proven 7-day `final_expiry_delta`.

### What the app does

`node_info` for `/api/health`. The vault routes and worker call `new_invoice`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `send_payment`, and `list_channels` through `src/server/fiber/holdInvoice.ts`, and `preimage.ts` encrypts keys at rest. The CKB path has completed a live dual-hold, encrypted-delivery, release, and refund run against Neon PostgreSQL and Fiber v0.10.1.

### Deployment rules

- Bind Fiber RPC to a private interface. Never expose it through the public reverse proxy.
- Use separate merchant/escrow and creator nodes in production; the demo shares the merchant node.
- Generate the preimage in the app, encrypt it at rest, and never log it or return it to the browser. The generation/encryption service exists; persistence and access control do not.
- `settle_invoice` stores the preimage and queues the TLC settlement. Poll `get_invoice` until `Paid` before recording a release; do not treat the RPC's immediate return as proof of settlement.
- Store every `payment_hash`; Fiber `v0.10.1` has no `list_invoices` RPC.
- After `Received`, do not rely on invoice expiry. Call `cancel_invoice` at the hold deadline. The app’s worker for this is not built.
- Keep testnet keys and RPC passwords out of the repository. The spike’s keys live under gitignored `scripts/fiber-spike/node-*/`.
- Fund channel liquidity for the largest expected deal plus fees, and monitor `list_channels` for pending TLCs.

### RUSD blocker

The buyer node has **0 RUSD**. A 2026-11-05 faucet claim sent 20 RUSD to a browser-wallet lock, not the buyer node, and later claims fail on the faucet's input (`-302`, `Inputs[0].Type`, error 26). The workaround is to claim 0.1 tccBTC, mint RUSD on Stable++, and send 20 RUSD to the buyer address. See [`fiber.md`](fiber.md) §6 for the verified transaction and commands.

Until that is resolved, the deployment is CKB-only for the proven leg. Do not claim RUSD settlement works.

---

## 7. Environment matrix

| Variable | Development | Staging / production | Notes |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | Controls Prisma’s global client cache and logger behavior. |
| `PORT` | `3002` | Provided by the platform | The API listens on this port. |
| `VITE_APP_URL` | `http://localhost:3003` | Public HTTPS origin | Frontend build-time value only; not read by the API. |
| `DATABASE_URL` | Local PostgreSQL | Private PostgreSQL with TLS | Optional for the mock UI; required for the lookup route. |
| `FIBER_RPC_URL` | `http://127.0.0.1:8237` | Private merchant RPC | Health check only. Never public. |
| `FIBER_BUYER_RUSD_ADDRESS` | Unset | Testnet address | Reserved; not read by the app. |
| `FIBER_MERCHANT_RUSD_ADDRESS` | Unset | Testnet address | Reserved; not read by the app. |
| `DELIVERY_STORAGE_DRIVER` | `filesystem` | `s3` | Production requires S3-compatible private object storage. |
| `DELIVERY_STORAGE_DIR` | `./.holdly-deliveries` | Unset | Local filesystem artifact root. |
| `DELIVERY_S3_ENDPOINT` | Unset | Provider endpoint | Required when the storage driver is `s3`. |
| `DELIVERY_S3_REGION` | `us-east-1` | Provider region | Use `auto` for providers such as R2 when required. |
| `DELIVERY_S3_BUCKET` | Unset | Private bucket | Required when the storage driver is `s3`. |
| `DELIVERY_S3_ACCESS_KEY_ID` | Unset | Secret manager value | Service identity with object read/write only. |
| `DELIVERY_S3_SECRET_ACCESS_KEY` | Unset | Secret manager value | Never expose to the browser. |
| `DELIVERY_S3_FORCE_PATH_STYLE` | `true` | Provider-specific | Set `false` for virtual-hosted AWS S3 URLs. |
| `LOG_LEVEL` | `info` | `info` or `warn` | Pino log level. |

Never commit a real `.env`. The root `.gitignore` covers `.env*` except `.env.example`, plus `.aistudio/`, build output, and Fiber spike node data, keys, logs, and binaries.

---

## 8. Security checklist

This is a prototype. The checklist is what must be true **before** handling real money or personal data, not a claim that it is already true.

### Secrets and keys

- [ ] No `.env`, private keys, preimages, RPC passwords, or session secrets in the repository or build output.
- [ ] Testnet keys are separate from any mainnet keys.
- [ ] Preimages are generated with a CSPRNG, encrypted at rest, and access-controlled.
- [ ] Logs redact emails, tokens, preimages, and RPC credentials.

### Application

- [ ] Authentication and creator sessions exist.
- [ ] Buyer link tokens are unguessable, scoped, and expiring.
- [ ] Authorization is enforced server-side for every deal action.
- [ ] Rate limits protect create, pay, settle, cancel, and lookup routes.
- [ ] CSRF protection exists if cookie-based auth is used.
- [ ] Idempotency keys protect payment and settlement actions.
- [ ] CORS is explicit if the UI and API are on different origins.
- [ ] Input validation is applied to every route, not just the public-deal lookup.
- [ ] Error responses do not leak stack traces or secrets.

### Data

- [ ] The database is private, TLS-protected, backed up, and least-privilege.
- [ ] Migrations are reviewed and versioned.
- [ ] Ledger entries are written transactionally with the deal state change.
- [ ] Audit events capture actor, action, timestamp, and request ID.
- [ ] A data-retention and deletion policy exists.

### Fiber

- [ ] RPC is bound to a private interface and authenticated.
- [ ] The merchant/escrow node is separate from the creator node.
- [ ] Channel liquidity and TLC expiry are monitored.
- [ ] The app cancels at the hold deadline; it does not rely on invoice expiry after `Received`.
- [ ] Hold invoices set `hash_algorithm: "sha256"` to match the app’s SHA-256 preimage commitment.
- [ ] `required_hold_at` is enforced, and a missing, short, or already-expired TLC raises the correct alert/refund path.
- [ ] The RUSD UDT lifecycle is proven before it is advertised.
- [ ] The on-chain RUSD decimals are re-verified against the deployed asset. The app uses 8 decimals (`RUSD_DECIMALS = 8`), confirmed by the 2026-11-05 faucet output (`20 RUSD = 2,000,000,000` base units); re-verify if the asset or network changes.

### Operations

- [ ] A public deployment exists and is publicly reachable.
- [ ] TLS is enforced.
- [ ] Logs and metrics are collected.
- [ ] Alerts exist for API downtime, database failure, Fiber disconnect, and stuck TLCs.
- [ ] A rollback plan exists.
- [ ] `npm audit` advisories are reviewed.
- [x] MIT license is present in the repository.

---

## 9. Post-deploy smoke test

Run these after any deployment:

```bash
# 1. Static site and deep link
curl -I https://app.example.com/
curl -I https://app.example.com/demo
curl -I https://app.example.com/d/tok-fjord-await

# 2. API health
curl -fsS https://app.example.com/api/health

# 3. Public-deal lookup (expect 404 on an empty database)
curl -i https://app.example.com/api/public/deals/DOESNOTEXIST
```

In a browser:

1. Open `/` and confirm the hero, fee example, and testnet disclaimer render.
2. Open `/demo` and click through all nine states, including `AWAITING_BOND`.
3. Open `/deals/new`, enter a valid deal, choose a bond preset, and confirm the fee breakdown and vault totals recalculate.
4. Open a public deal, complete the mock checkout, and reach the `AWAITING_BOND` status screen.
5. Open a `FUNDS_LOCKED` deal and confirm the bond panel shows the funded bond and key commitment.
6. Open the refunded fixture and confirm the copy says the **full checkout amount is refunded and the seized bond is paid** to the client.
7. Open `/admin` and confirm the mock payment and bond invoice fields render.
8. Check the browser console and network tab for errors.
9. Run `node scripts/ui-sweep.mjs https://app.example.com` if the environment allows headless Chrome.

Expected UI sweep result: **60/60** checks at 375, 768, and 1440 pixels.

---

## 10. Operations and rollback

### Logs

The API uses Pino JSON logs with `service: "holdly-api"`. Every error response includes a `requestId`; use it to correlate a user report with the server log.

There are no metrics, traces, dashboards, or alerts in the repository.

### Rollback

- **Frontend:** redeploy the previous `dist/` artifact or the previous commit’s build.
- **API:** redeploy the previous commit and restart the process. There is no compiled artifact to roll back independently.
- **Database:** Prisma migrations are forward-only by default. Take a backup before applying a migration; do not assume an automatic down-migration exists.
- **Fiber:** do not “roll back” a settled or cancelled invoice. Reconcile the actual invoice state before retrying any payment action.

### Incident notes

- If Fiber is down, the API health check reports `fiber: "down"`. The mock UI remains available; live draft creation/public lookup may fail when the API or database is unavailable.
- If the database is down, the API health check reports `db: false`. The UI is unaffected.
- If the RUSD leg fails, do not silently substitute a self-issued UDT. Record the failure and keep the CKB-only disclosure.

---

## 11. Known deployment gaps

These are the blockers between this repository and a production-shaped deployment:

1. **No public deployment** or demo video.
2. **No UI → API wiring**; the SPA uses mock fixtures.
3. **No API → Fiber route or worker**; the hold-invoice service module exists, but only `node_info` is called by the running API.
4. **RUSD leg unproven**; later faucet claims fail verification, and the buyer node has 0 RUSD.
5. **RUSD decimals confirmed on-chain**: the 2026-11-05 faucet output encodes 20 RUSD as `2,000,000,000` base units (8 decimals). Re-verify if the asset or network changes.
6. **Migration not yet applied here**; the initial migration is committed, but no live PostgreSQL run has validated `migrate deploy` in this environment.
7. **No auth, rate limits, idempotency, CORS, or audit middleware.**
8. **Preimage encryption exists, but there is no storage, retrieval, or route wiring.**
9. **The dual-hold vault flow and encrypted delivery have not been run live**, and bond seizure payout is a separate, non-atomic Fiber payment.
10. **No production server build**; the API runs through `tsx`.
11. **No CI/CD, metrics, or alerts.**

Resolve these in roughly that order before handling real money. The first three are the difference between a UI prototype and a working end-to-end product; the rest are the difference between a demo and an operator-grade service.
