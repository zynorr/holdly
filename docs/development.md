# Development guide

## Prerequisites

- Node.js **22.12+** (`.nvmrc` pins the major)
- npm
- Optional for the full path: PostgreSQL (Neon free tier), a private S3-compatible bucket (Cloudflare R2), and two Fiber `v0.10.1` testnet nodes

## Install

```bash
git clone https://github.com/zynorr/holdly.git
cd holdly
npm ci
```

`npm ci` installs dependencies and runs `prisma generate` (`postinstall`).

## Environment

```bash
cp .env.example .env
```

Never commit `.env`. `.env*` is gitignored; only `.env.example` is tracked.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | For any persisted route | PostgreSQL connection string |
| `PREIMAGE_ENCRYPTION_KEY` | For delivery/settle | 32-byte hex or base64 key |
| `PREIMAGE_KEY_VERSION` | No (`v1`) | Key version stored with ciphertext |
| `VAULT_OPERATOR_TOKEN` | For operator actions | Shared secret for `/admin` actions |
| `CREATOR_API_TOKEN` / `CREATOR_API_USER_ID` | No | Server-side bearer fallback for automation |
| `FIBER_RPC_URL` | For live Fiber | Merchant node RPC (default `127.0.0.1:8237`) |
| `FIBER_BUYER_RPC_URL` | For hosted payer | Payer node RPC (default `127.0.0.1:8227`) |
| `HOSTED_PAY_ENABLED` | No (`false`) | Enables one-click testnet payment/bond |
| `HOSTED_PAY_MAX_USD_CENTS` | No (`100000`) | Refuses hosted payments above this amount |
| `DELIVERY_STORAGE_DRIVER` | No (`filesystem`) | `filesystem` locally, `s3` in production |
| `DELIVERY_S3_*` | When `s3` | Endpoint, region, bucket, access key, secret, path style |
| `RECONCILE_TRIGGER_TOKEN` | For cron trigger | Secures `POST /api/internal/reconcile` |
| `SESSION_TTL_HOURS` | No (`168`) | Creator session lifetime |

Production (`NODE_ENV=production`) refuses to start unless `DELIVERY_STORAGE_DRIVER=s3` and the bucket settings are present.

## Database

```bash
npm run db:migrate   # prisma migrate deploy
npm run db:seed      # optional demo creator + fixture deals
```

`npm run creator:password -- <email> <password>` sets a password for an existing account and revokes its sessions.

## Run modes

### Fixture UI only (no database)

```bash
npm run dev -- --port 3003
```

- `/` landing, `/demo` nine-state gallery, fixture deal pages.
- No API, DB, Fiber node, or wallet required.

### API + database

```bash
npm run dev:server        # tsx watch, API on :3002
npm run worker:reconcile  # separate terminal
npm run dev -- --port 3003
```

The Vite dev server proxies `/api` to `127.0.0.1:3002`.

### Live Fiber path beside the nodes

```bash
npm run testnet:host        # API on :8443 + worker, loads .env.render
npm run testnet:host:stop
tailscale funnel --bg --yes 8443
```

See [`tailnet-hosting.md`](tailnet-hosting.md) for the full setup and [`testnet-runbook.md`](testnet-runbook.md) for the deal walkthrough.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev -- --port 3003` | Vite UI |
| `npm run dev:server` | API with watch |
| `npm run start:server` | API without watch |
| `npm run worker:reconcile` | Reconcile loop |
| `npm run build` / `npm run preview` | Production build / preview |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | Vitest suite |
| `npm run db:generate` / `db:migrate` / `db:seed` | Prisma |
| `npm run check:testnet` | Readiness for DB, Fiber, storage, keys, auth |
| `npm run testnet:pay -- --deal <ID> --role payment\|bond` | CLI fallback payment |
| `npm run testnet:public-node` | Inspect/open a channel with a Fiber public relay |
| `npm run creator:password -- <email> <password>` | Set password, revoke sessions |

## Testing and quality

```bash
npm run lint
npm test
npm run build
```

The suite has 274 tests across 34 files. See the README testing table for coverage.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `P1012 Environment variable not found: DATABASE_URL` during build | `prisma migrate deploy` ran without a database URL. Build with `prisma generate`; run migrations at startup |
| `/api/ready` shows `database: fail … schema is missing` | Migrations not applied: `npm run db:migrate` |
| `fiber: fail` | Merchant node not reachable at `FIBER_RPC_URL`; start the release-build node |
| `send_payment` fails with `max outbound liquidity 0` | Nodes restarted without reconnecting. `connect_peer` with an explicit address (buyer → `/ip4/127.0.0.1/tcp/8238`) |
| `403 hosted payments are disabled` | `HOSTED_PAY_ENABLED` is not `true` |
| Pages shows `API_ORIGIN is not configured` | Set `API_ORIGIN` in Pages and redeploy |
| Login succeeds but the cookie is not stored | Production cookies are `Secure`; use HTTPS |
| `401` on every creator call | Session expired or cookie blocked; sign in again |

## Repository conventions

- TypeScript strict mode; no `any` unless unavoidable.
- Server code is dependency-injected so routes and services are testable without PostgreSQL or Fiber.
- Money movement lives in `vaultService.ts`; routes validate and authorize only.
- New state transitions must be added to `stateMachine.ts` with an actor and guard.
- Tests live next to the code they cover (`*.test.ts`).
