# Host the API next to Fiber (Tailscale Funnel)

Render cannot reach `127.0.0.1` or a Tailscale IP, so `FIBER_RPC_URL` stays `down` there and every Fiber action fails. The fix is to run the API and reconcile worker on the same machine as the Fiber nodes, then expose only the API over Tailscale Funnel.

```
Browser
  └─ Cloudflare Pages (UI + /api proxy)
       └─ API_ORIGIN ──► https://<machine>.<tailnet>.ts.net:8443
                            ├─ Holdly API + worker
                            └─ 127.0.0.1:8237 merchant / 8227 buyer
```

Fiber RPC is never exposed. Only the authenticated API is public.

## 1. Prerequisites

- Fiber **release** binaries running: merchant RPC `8237`, buyer RPC `8227` (this repo is proven on `v0.10.1`).
- `.env.render` complete: `npm run render:check` exits `0`.
- Tailscale installed, signed in, HTTPS enabled for the tailnet, and **key expiry disabled** for this machine.

## 2. Start the API and worker

```powershell
npm run testnet:host
```

This loads `.env.render`, binds the API to `PORT=8443`, and starts the reconcile worker. State is written to `.testnet-host.pids`; logs are `.testnet-host.api.log` and `.testnet-host.worker.log`.

Verify locally before exposing anything:

```powershell
curl.exe -sS http://127.0.0.1:8443/api/ready
```

Expected: `200` with `fiber: pass`. If `fiber` is `fail`, start the Fiber nodes first — the API is fine, the node is not.

Stop with:

```powershell
npm run testnet:host:stop
```

## 3. Expose the API

```powershell
tailscale funnel --bg --yes 8443
tailscale funnel status
```

The stable URL is `https://<machine>.<tailnet>.ts.net` — `funnel` serves on public **443** by default, so there is no port suffix. Add `--https=8443` before the target if you specifically need the port variant.

**Never funnel 8227 or 8237.** Fiber RPC has no authentication of its own.

### Fallback when Tailscale is not installed

A Cloudflare Quick Tunnel needs no account and no admin rights, but the URL changes every time `cloudflared` restarts:

```powershell
curl.exe -sSL -o tools\cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
.\tools\cloudflared.exe tunnel --url http://localhost:8443 --no-autoupdate
```

Copy the printed `https://<random>.trycloudflare.com` into Pages `API_ORIGIN`. Use Tailscale Funnel or a named Cloudflare Tunnel when the URL must stay stable across restarts.

## 4. Point the UI at it

Cloudflare Pages → project → **Settings → Environment variables**:

```
API_ORIGIN=https://<machine>.<tailnet>.ts.net
```

Funnel publishes on public **443**, so there is no port suffix. Only add `:8443` if you intentionally started the funnel with `--https=8443`.

Redeploy, then verify through the proxy:

```bash
curl -fsS https://holdly.pages.dev/api/ready
```

The response must be `200` with `fiber`, `database`, `artifactStorage`, `preimageEncryption`, `creatorAuth`, and `operatorAuth` all `pass`.

## 5. Keep it available during judging

Run the whole stack as logon-startup entries so a closed terminal or a reboot
does not take the demo down:

```powershell
npm run host:install      # shortcuts for API, worker, and both Fiber nodes
npm run host:uninstall    # remove them
```

Each launcher restarts its process after a crash (5-second backoff) and writes to
`.testnet-host.*.log` and `scripts/fiber-spike/logs/node-*.log`.

Why not Scheduled Tasks: `Register-ScheduledTask` and `schtasks /create` both
fail with **Access is denied** without an elevated shell. Startup-folder
shortcuts need no admin rights.

Then:

- Power: sleep **never**, lid close **do nothing**, wired Ethernet if possible.
- Automatic sign-in (`netplwiz`) so a reboot restores everything unattended.
- Tailscale starts with Windows; **key expiry disabled** on this machine.
- Reconcile runs in-process (worker) **and** through the GitHub Actions cron; both are safe.
- After a reboot, everything starts at logon. Verify with
  `curl.exe -fsS https://<machine>.<tailnet>.ts.net/api/ready`.
- UptimeRobot (free) can poll `https://holdly.pages.dev/api/health` every 5 minutes.

`npm run testnet:host` still exists for a foreground run while debugging.

## 6. What Render is still for

Render remains a valid host for the UI-facing API only while Fiber is irrelevant to the page. It will always report `fiber: fail`. Run **one** API host at a time and point `API_ORIGIN` at it; do not split writes between Render and the Funnel host against the same database.

## 7. Security boundaries

| Boundary | State |
|---|---|
| Public surface | The API over Funnel; every mutation still needs creator, buyer, or operator credentials |
| Fiber RPC | Private, loopback only |
| Rate limiting | Only the hosted payment route (`HOSTED_PAY_RATE_LIMIT_PER_MINUTE`); login and reads are unlimited — keep this testnet-only |
| CSRF middleware | **Not implemented**; cookies are `SameSite=Lax`, mutations require JSON bodies |
| Operator token | Typed into `/admin`, kept in the tab, never stored |

## Troubleshooting

| Symptom | Cause |
|---|---|
| `tailscale funnel 8443 on` refuses | HTTPS certificates not enabled for the tailnet, or the port is not 443/8443/10000 |
| `ready` shows `fiber: fail` on the host | Fiber nodes are not running, or `.env.render` points at the wrong RPC port |
| Pages `/api/ready` returns 503 "API_ORIGIN is not configured" | Pages env var missing or the project was not redeployed |
| `npm run testnet:host` says it is already running | `npm run testnet:host:stop`, or delete `.testnet-host.pids` after confirming no stale `node` processes |
| Login works locally but not through Pages | `API_ORIGIN` must be HTTPS; secure cookies are dropped over plain HTTP in production |
