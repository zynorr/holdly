# Deploy the UI on Cloudflare Pages

This repository is ready to import into Cloudflare Pages. The UI is static; `/api/*` is proxied same-origin through a Pages Function so session cookies work without CORS.

## 1. Import the repo

1. Open <https://dash.cloudflare.com/> → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select `zynorr/holdly` and the `main` branch.
3. Project name: e.g. `holdly`.
4. Build settings:

| Setting | Value |
|---|---|
| Framework preset | **None** (or Vite) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | *(blank)* |
| Node version | `22` (also pinned in `.nvmrc`) |

## 2. Environment variables

Set these for **Production** (and **Preview** if you use preview deployments):

| Variable | Value | Notes |
|---|---|---|
| `NODE_VERSION` | `22` | Vite 8 / Vitest 5 need Node 22.12+ |
| `VITE_APP_URL` | `https://<project>.pages.dev` or custom domain | Build-time; used in generated buyer links |
| `VITE_API_BASE_URL` | *(empty)* | Keep empty so the browser calls same-origin `/api` |
| `API_ORIGIN` | `https://<your-api-host>` | **Server-side only**; used by the Pages Function |

**Do not set `VITE_CREATOR_API_TOKEN`.** Anything with `VITE_` is bundled into the browser. Creator auth uses the session cookie through the proxy.

`API_ORIGIN` must be a public HTTPS URL (localhost is allowed only for local `wrangler pages dev`). No trailing slash needed.

## 3. How the proxy works

- `functions/api/[[path]].js` forwards `/api/*` to `${API_ORIGIN}/api/*`.
- It forwards cookies, `authorization`, `x-holdly-buyer-token`, `idempotency-key`, method, body, and query string.
- It returns the API response including `Set-Cookie`, so the browser sees a first-party session cookie on the Pages host.
- It strips hop-by-hop/host headers and removes stale `content-encoding` / `content-length`.
- If `API_ORIGIN` is missing it returns `503` JSON; if the API is unreachable it returns `502`.
- This avoids adding CORS to the API and keeps the API origin private from the bundle.

`public/_redirects` provides the SPA fallback, `public/_headers` sets basic security headers, and `public/_routes.json` limits Functions to `/api/*`.

## 4. What works without the API

The fixture UI works immediately after the Pages deploy. `/`, `/demo`, fixture deals, checkout preview, receipts, and the landing page need no API.

Live features require `API_ORIGIN` to point at a running Holdly API, and that API must be publicly reachable. Sign-in, deal creation, vault reads, delivery, approval, and downloads go through the proxy.

## 5. Verify after deploy

- `https://<project>.pages.dev/` and `/demo` load.
- `https://<project>.pages.dev/api/health` returns the API JSON (proxied).
- `/login` signs in and the cookie is set on the Pages host.
- Create a deal; confirm it appears under **Live testnet deals**.
- If the API is down, live calls return a JSON error while fixtures still work.

## 6. Limits and caveats

- The proxy is an open path to the configured API, but every mutation still requires creator/buyer/operator auth.
- There is no rate limiting or CSRF middleware; do not expose real money through this deployment.
- Preview deployments get their own hostname and cookies. Set `VITE_APP_URL` appropriately for each environment if you share buyer links from preview builds.
- Do not put `API_ORIGIN` behind `VITE_`; it is intentionally server-side only.
- If you later add CORS to the API, you can bypass the Function by setting `VITE_API_BASE_URL` to the API origin — but keep the same-origin proxy unless you have a reason to change it.
