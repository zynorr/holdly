# Deploy the API on Render

`render.yaml` is a Render Blueprint for the API. Import it from GitHub; Render prompts for the secret values.

## 1. Import

1. Render Dashboard → **New +** → **Blueprint**.
2. Connect `zynorr/holdly`, branch `main`.
3. Render reads `render.yaml` and creates **`holdly-api`** (free web service).
4. Fill every environment variable marked `sync: false`.

Build command:

```bash
npm ci && npx prisma generate
```

Start command:

```bash
npm run db:migrate && npm run start:server
```

Migrations run at **startup**, where Render injects `DATABASE_URL`. They are not run at build time, because build environments may not receive the database secret. `prisma migrate deploy` is idempotent; a free single-instance service is safe for the testnet.

Health check: `/api/health`

## 2. Environment variables

Generate a local, gitignored template from your existing `.env`:

```bash
npm run render:env
```

This writes `.env.render` with `DATABASE_URL`, the existing preimage/operator tokens, optional creator credentials, a fresh `RECONCILE_TRIGGER_TOKEN`, and S3 placeholders. It prints only classifications, never values. Rerunning preserves values you have already filled in `.env.render` (R2 keys, public Fiber URLs, reconcile token), so it will not overwrite them. Open the file and copy each value into Render. **Do not commit `.env.render`.**

| Variable | Required | Notes |
|---|---|---|
| `NODE_VERSION` | yes (set to `22.12.0`) | Blueprint sets it |
| `NODE_ENV` | yes (`production`) | Enables secure cookies + requires S3 |
| `DATABASE_URL` | yes | Neon PostgreSQL |
| `FIBER_RPC_URL` | live Fiber | Merchant node RPC reachable from Render |
| `FIBER_BUYER_RPC_URL` | live payer | Buyer/test payer RPC reachable from Render |
| `PREIMAGE_ENCRYPTION_KEY` | yes | 32-byte hex/base64 |
| `PREIMAGE_KEY_VERSION` | no | `v1` |
| `VAULT_OPERATOR_TOKEN` | yes | 32+ chars |
| `RECONCILE_TRIGGER_TOKEN` | yes | 32+ chars; same value in GitHub secret |
| `CREATOR_API_TOKEN` / `CREATOR_API_USER_ID` | optional | Bearer fallback; sessions preferred |
| `DELIVERY_STORAGE_DRIVER` | yes (`s3`) | Render has no persistent disk |
| `DELIVERY_S3_*` | yes | R2/S3 private bucket |
| `SESSION_TTL_HOURS` | no | `168` |
| `LOG_LEVEL` | no | `info` |

`PORT` is injected by Render; do not set it.

### Validate before importing

```bash
npm run render:check
```

It checks that `.env.render` has no `<placeholders>`, that `DATABASE_URL` is a public host with `sslmode=require`, that the S3 keys are present, and that `NODE_ENV` / `DELIVERY_STORAGE_DRIVER` match production. It also warns when the Fiber URLs are local or tailnet addresses, because Render cannot reach those. Values are never printed.

## 3. Free-tier limits

- The free web service **sleeps after 15 minutes** without traffic; the first request after sleep is slow.
- Free Render does **not** include background workers or cron jobs.
- There is no persistent disk; artifacts must use S3/R2.

### Free worker substitute

`.github/workflows/reconcile.yml` calls:

```
POST https://<service>.onrender.com/api/internal/reconcile
x-holdly-reconcile-token: <RECONCILE_TRIGGER_TOKEN>
```

Configure in GitHub:

| Kind | Name | Value |
|---|---|---|
| Repository variable | `HOLDLY_API_URL` | `https://<service>.onrender.com` |
| Repository secret | `HOLDLY_RECONCILE_TOKEN` | same as `RECONCILE_TRIGGER_TOKEN` |

The workflow runs every 5 minutes (GitHub minimum) and exits cleanly if either value is missing. Run it manually from **Actions → Reconcile → Run workflow** after changing env.

Optionally point UptimeRobot at `/api/health` every 5 minutes to keep the free service warm.

## 4. Fiber connectivity is the hard part

Render **cannot install Tailscale** and has no stable private network into your Fiber nodes. `FIBER_RPC_URL` and `FIBER_BUYER_RPC_URL` must be reachable from Render over the public internet.

Options:

1. Host the Fiber nodes on a public VM with RPC bound to a private interface and a narrow firewall; only the Render service IPs (not static on free) would be difficult to allowlist.
2. Use a public HTTPS reverse proxy in front of Fiber RPC, with its own authentication — **not implemented in this repo and not recommended without review**.
3. Keep the API on a tailnet host (home PC, GCP e2-micro, Oracle free VM, DigitalOcean droplet) when Fiber RPC must stay private. Render is then only a fallback for fixture/UI work.

If Fiber is unreachable, the API still starts and fixtures work, but `/api/health` shows `fiber: down`, `/api/ready` returns `503`, and Fiber actions fail. Do not present the Render deployment as fully live until Fiber connectivity is solved.

## 5. Connect Cloudflare Pages

In Pages → Settings → Environment variables, set:

```
API_ORIGIN=https://<service>.onrender.com
```

The Pages Function proxies `/api/*` so cookies stay first-party. See [`cloudflare-pages.md`](cloudflare-pages.md).

## 6. Verify

```bash
curl -fsS https://<service>.onrender.com/api/health
curl -fsS https://<service>.onrender.com/api/ready
```

- `ready` must be `200` with `database`, `fiber`, `artifactStorage`, `preimageEncryption`, `creatorAuth`, `operatorAuth` all `pass`.
- Sign in at the Pages `/login`, create a deal, and confirm it appears in the dashboard.
- Trigger **Reconcile** manually once and confirm a `200 { ok: true }`.

## 7. Caveats

No rate limiting, CSRF middleware, audit-event writer, or production notifications. Render free is a demo host, not a production escrow deployment.

## 8. Troubleshooting

### Build fails: `P1012 … Environment variable not found: DATABASE_URL`

Two things are wrong at the same time:

1. `DATABASE_URL` is not set on the service. The Blueprint marks it `sync: false`, so Render never fills it automatically.
2. The service is still running an older build command that ends with `npx prisma migrate deploy`. Migrations need `DATABASE_URL`, and this repository moved them to the start command in commit `2981a7e`.

Fix:

1. **Environment** → add `DATABASE_URL` (copy it from `.env.render`) → **Save**.
2. **Settings → Build & Deploy**:
   - **Build Command:** `npm ci && npx prisma generate`
   - **Start Command:** `npm run db:migrate && npm run start:server`
3. **Manual Deploy → Deploy latest commit**.

`npm ci` also runs `postinstall: prisma generate`, so the Prisma client exists even if the explicit `npx prisma generate` is removed.

### Confirm the service uses the current commands

A Blueprint applies its `buildCommand` / `startCommand` only when the service is created or the Blueprint is synced. Editing `render.yaml` does not retroactively change an existing service.

Open **Service → Settings → Build & Deploy**. It must show:

```
Build: npm ci && npx prisma generate
Start: npm run db:migrate && npm run start:server
```

If the build command still ends with `npx prisma migrate deploy`, either edit it by hand or use **Blueprints → holdly → Sync**.

### Why devDependencies are installed in production

`tsx` runs the TypeScript server and `prisma` applies migrations, but both are devDependencies. npm defaults to `omit=dev` when `NODE_ENV=production`, so `.npmrc` in this repository pins `include=dev`. Without it the service builds and then fails at start with `tsx: not found`.

The Render build log shows the effect: **~173 packages** without devDependencies versus **~202** with them.

### Startup: `Invalid server configuration.`

The API validates its environment before it binds a port. A typical Render failure:

```
Invalid server configuration.
  - DELIVERY_S3_ENDPOINT: DELIVERY_S3_ENDPOINT is required when DELIVERY_STORAGE_DRIVER=s3
  - DELIVERY_S3_BUCKET: DELIVERY_S3_BUCKET is required when DELIVERY_STORAGE_DRIVER=s3
  - DELIVERY_S3_ACCESS_KEY_ID: DELIVERY_S3_ACCESS_KEY_ID is required when DELIVERY_STORAGE_DRIVER=s3
  - DELIVERY_S3_SECRET_ACCESS_KEY: DELIVERY_S3_SECRET_ACCESS_KEY is required when DELIVERY_STORAGE_DRIVER=s3
```

Cause: the Blueprint sets `DELIVERY_STORAGE_DRIVER=s3`, but the four R2 values are `sync: false` and were never added.

Fix: Service → **Environment** → import the four `DELIVERY_S3_*` values from `.env.render`, then redeploy. `npm run render:check` catches this before deploying.

### Login returns `500 Internal server error`

`/api/ready` then shows `database: fail` with:

```
PostgreSQL reachable but the schema is missing; run `npm run db:migrate`
```

The service is connecting to a database where migrations never ran. The usual cause is a Render start command of `npm run start:server` instead of the chained command, or a `DATABASE_URL` that points at a different Neon branch than the one that was migrated.

Fix: set the start command to `npm run db:migrate && npm run start:server` and redeploy. Then confirm the creator account exists in that database:

```bash
DATABASE_URL='<render database>' npm run creator:password -- demo-creator@holdly.test '<password>'
```

The real exception is written to the Render log as `detail` and `stack`; the HTTP response stays generic on purpose.

### Startup exits immediately after deploy

The start command is chained with `&&`: a failed `prisma migrate deploy` prevents the server from starting. Check the deploy log for the Prisma error; the usual causes are a wrong `DATABASE_URL`, a Neon project that is suspended, or a missing `sslmode=require`.

### `/api/ready` returns 503 but the service runs

Read the `checks` object in the response. `fiber: fail` means `FIBER_RPC_URL` is unreachable from Render (localhost and tailnet addresses always fail). `artifactStorage: fail` means the S3 values are wrong; run a direct R2 probe before redeploying.
