# Deployment

> **Testnet only.** No mainnet, real money, card checkout, or M-Pesa payout. The live CKB path is proven locally; this repository does not include a public deployment.

## 1. Shape

```text
Browser ── HTTPS, same origin ── reverse proxy
                                  ├── /      → built UI (dist/)
                                  └── /api/* → Express API :3002
                                                   ├── PostgreSQL (Neon)
                                                   ├── artifact storage (filesystem or S3-compatible)
                                                   └── Fiber merchant RPC
Reconcile worker ── PostgreSQL + Fiber merchant RPC
```

Rules:

- **Same origin** is required today: there is no CORS middleware.
- The API and worker are long-running Node processes (`tsx`); serverless platforms that cannot keep a process are unsuitable.
- Keep Fiber RPC on localhost or a private network. Never expose it publicly.
- The merchant node must run continuously; it issues and settles the hold invoices.

## 2. Environment

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | prod: `production` | Enables secure cookies and requires S3 storage |
| `PORT` | No (3002) | API port |
| `DATABASE_URL` | Yes | PostgreSQL/Neon connection |
| `FIBER_RPC_URL` | Yes | Merchant node RPC |
| `FIBER_BUYER_RPC_URL` | Live payer | Buyer/test payer node RPC |
| `PREIMAGE_ENCRYPTION_KEY` | Yes | 32-byte hex/base64 key for preimages |
| `PREIMAGE_KEY_VERSION` | No (`v1`) | Key rotation label |
| `VAULT_OPERATOR_TOKEN` | Yes | Operator actions; routes are disabled without it |
| `CREATOR_API_TOKEN` / `CREATOR_API_USER_ID` | Optional | Testnet bearer fallback; sessions are preferred |
| `SESSION_TTL_HOURS` | No (168) | Creator session lifetime |
| `DELIVERY_STORAGE_DRIVER` | `filesystem` or `s3` | Production requires `s3` |
| `DELIVERY_STORAGE_DIR` | filesystem | Local artifact root |
| `DELIVERY_S3_ENDPOINT` / `REGION` / `BUCKET` | s3 | Private bucket |
| `DELIVERY_S3_ACCESS_KEY_ID` / `SECRET_ACCESS_KEY` | s3 | Service credentials |
| `DELIVERY_S3_FORCE_PATH_STYLE` | No (`true`) | Provider-specific |
| `LOG_LEVEL` | No (`info`) | Pino level |
| `VITE_APP_URL` | Build-time | Public UI origin for generated links |
| `VITE_API_BASE_URL` | Build-time | Empty when UI and API share an origin |

`NODE_ENV=production` fails startup unless `DELIVERY_STORAGE_DRIVER=s3` and the S3 values are present. Cookies are `secure`, so serve over HTTPS.

## 3. Build and run

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build              # UI → dist/
npm run start:server       # API
npm run worker:reconcile   # second process
```

Set a creator password:

```bash
npm run creator:password -- you@example.com 'strong-testnet-password'
```

## 4. Reverse proxy

Caddy example (same origin, SPA fallback):

```caddyfile
app.example.com {
    encode gzip
    handle /api/* {
        reverse_proxy 127.0.0.1:3002
    }
    handle {
        root * /srv/holdly/dist
        try_files {path} /index.html
        file_server
    }
}
```

Nginx equivalent:

```nginx
location /api/ { proxy_pass http://127.0.0.1:3002; }
location / { try_files $uri /index.html; }
```

If the UI is hosted separately, add CORS with credentials **before** pointing the browser at the API. Until then, the browser calls will fail cross-origin.

## 5. Database and storage

- Migrations are forward-only; back up before applying.
- `IdempotencyKey` rows currently never expire; plan a cleanup job.
- Filesystem storage is private per-file random names; S3 storage uses SigV4 with an injected fetch.
- The S3 adapter is unit-tested against a mock transport, **not** a live bucket.
- Restrict the bucket to the API service identity. The browser never receives storage credentials.

## 6. Fiber

- Use the **release build** (`fnn` release asset or `cargo build --release`), not debug.
- Run the merchant node as a service with restart-on-failure. Use a persistent data directory.
- A buyer/test payer node is needed unless a hosted wallet exists.
- Fund channels with testnet CKB; **99 CKB per side** is reserved. Public relays need ≥499 CKB local funding and provide ~151 CKB inbound.
- Public testnet node pubkeys, relay topology, channel commands, and the `v0.10.1` vs `v0.11.0-rc2` caveat: [`fiber.md`](fiber.md) §3.
- Monitor channels and invoice states; `SETTLEMENT_PENDING` is a real outcome and must not be recorded as released.

## 7. Readiness and monitoring

```bash
curl -fsS https://app.example.com/api/health
curl -fsS https://app.example.com/api/ready
npm run check:testnet
```

- `/api/health`: process + DB + Fiber reachability; `degraded` if any is down.
- `/api/ready`: strict contract for DB, Fiber, storage, preimage key, creator auth, operator auth.
- Point an uptime monitor at both; `ready` returning `503` is actionable.
- The worker only writes `DealEvent` on inconsistency; alert delivery is not built.

## 8. Security checklist

Before any public testnet exposure:

- [ ] HTTPS; cookies `secure`
- [ ] Same-origin UI/API (or explicit CORS with credentials)
- [ ] Fiber RPC private; no public ports
- [ ] Testnet-only keys; no mainnet credentials
- [ ] Strong `PREIMAGE_ENCRYPTION_KEY`, `VAULT_OPERATOR_TOKEN`, creator passwords
- [ ] Rate limits (not implemented)
- [ ] CSRF/origin checks for cookie mutations (not implemented)
- [ ] Audit-event writer (not implemented)
- [ ] Log redaction for tokens/preimages/capabilities
- [ ] Idempotency-key cleanup
- [ ] Artifact bucket private and scoped
- [ ] Backup/restore for PostgreSQL and artifacts
- [ ] Worker restarts verified

## 9. Serverless UI (Cloudflare Pages)

The UI is ready to import into Cloudflare Pages. Build `npm run build`, output `dist`, and use the Pages Function at `functions/api/[[path]].js` to proxy `/api/*` to the API same-origin. Full setup: [`cloudflare-pages.md`](cloudflare-pages.md).

Do not add `VITE_CREATOR_API_TOKEN` to Pages; use creator sessions through the proxy.

## 10. API on Render

`render.yaml` imports as a Render Blueprint for a free API web service. Prisma migrations run at **startup** (`npm run db:migrate && npm run start:server`), where `DATABASE_URL` is available, and artifacts use S3/R2. Free Render has no background worker, so `.github/workflows/reconcile.yml` calls `POST /api/internal/reconcile` every 5 minutes with `RECONCILE_TRIGGER_TOKEN`.

Render cannot install Tailscale. `FIBER_RPC_URL` must be publicly reachable from Render, or the API will run with `fiber: down` and Fiber actions will fail. Full setup and caveats: [`render.md`](render.md).

## 11. What is not built

Public deployment config, CDN, CI/CD deployment, card checkout, KYC, M-Pesa sandbox payout, RUSD, fiat on/off-ramps, hosted-LSP wallets, email notifications, automatic review-window release, dispute evidence upload, and a production audit pipeline.
