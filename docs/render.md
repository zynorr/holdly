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
