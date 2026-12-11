# Deploy on DigitalOcean

This runs the UI and API on one origin with Caddy, plus the reconcile worker, on an Ubuntu 24.04 Droplet. Fiber stays private: either on the same Droplet or on a tailnet host.

## 1. Create the Droplet

- Image: **Ubuntu 24.04 LTS x64**
- Plan: **Basic, 2 GB RAM / 1 vCPU** (`$12/mo`). 1 GB works only with swap and no Fiber nodes on the box.
- Auth: SSH key
- Monitoring: on (free)

https://cloud.digitalocean.com/droplets/new

Attach a firewall allowing **22, 80, 443** only. Never expose 8227 or 8237.

## 2. Point a hostname at it

Any of these works with Caddy's automatic HTTPS:

- **sslip.io** (no account): `203-0-113-10.sslip.io` using the Droplet IP with dashes.
- **DuckDNS** (free): `holdly-demo.duckdns.org`.
- Your own domain with an `A` record.

Write the chosen name down as `HOLDLY_DOMAIN`.

## 3. Create `.env` on the server

From your machine:

```bash
scp .env.render root@<droplet-ip>:/opt/holdly/.env
ssh root@<droplet-ip> 'chown holdly:holdly /opt/holdly/.env; chmod 600 /opt/holdly/.env'
```

`.env.render` already has `NODE_ENV=production`, Neon, R2 storage, preimage and operator tokens, the hosted payer, and `RECONCILE_TRIGGER_TOKEN`.

Set the public URLs before deploying:

```dotenv
FIBER_RPC_URL=http://127.0.0.1:8237        # or the tailnet address, see §5
FIBER_BUYER_RPC_URL=http://127.0.0.1:8227
HOSTED_PAY_ENABLED=true
```

Do not set `PORT` (the API defaults to 3002) and do not add `VITE_*` variables here.

## 4. Clone and run the setup script

```bash
git clone https://github.com/zynorr/holdly.git /opt/holdly
cd /opt/holdly
HOLDLY_DOMAIN=<your-hostname> sudo -E bash deploy/setup.sh
```

The script installs Node 22 and Caddy, builds the UI, applies migrations, installs two systemd units (`holdly-api`, `holdly-worker`), configures Caddy to serve `dist` and proxy `/api`, and enables UFW for SSH/80/443.

Check:

```bash
systemctl status holdly-api holdly-worker --no-pager
curl -fsS https://<your-hostname>/api/health
curl -fsS https://<your-hostname>/api/ready
```

`/api/ready` must be `200`; `fiber` stays `fail` until §5 is done.

## 5. Fiber: pick one

### A. Fiber on this Droplet (self-contained)

Install the **release** binary from https://github.com/nervosnetwork/fiber/releases (v0.10.1 is the proven version), create `node-merchant` and `node-buyer` directories with the testnet config, bind RPC to `127.0.0.1:8237` / `127.0.0.1:8227`, fund both addresses from https://faucet.nervos.org/, and open a buyer → merchant channel.

Memory: two nodes plus API and worker on 2 GB is tight. Use `4 GB` if you can, or run Fiber on a second host.

### B. Fiber on an existing machine over Tailscale

```bash
curl -fsSL https://tailscale.com/install.sh | sh
tailscale up
```

Bind Fiber RPC to the node host's tailnet IP, and set:

```dotenv
FIBER_RPC_URL=http://<fiber-tailnet-ip>:8237
FIBER_BUYER_RPC_URL=http://<fiber-tailnet-ip>:8227
```

Restart: `systemctl restart holdly-api holdly-worker`.

### C. Public testnet relays

Both local nodes can sit behind NAT and open channels to the public nodes documented in [`fiber.md`](fiber.md) §3. This removes inbound P2P ports but still requires your **merchant** node to run for invoices.

## 6. Point the UI at this API

Cloudflare Pages → **holdly** → Settings → Environment variables:

```
API_ORIGIN=https://<your-hostname>
```

Redeploy. Pages proxies `/api/*` to this host, so cookies stay first-party.

## 7. Verify the product

1. Open `https://<your-hostname>/login`, sign in with the demo creator or create an account.
2. Create a deal, prepare the hold, share the buyer link.
3. Pay from the checkout with the hosted payer.
4. Fund the bond, upload an encrypted file, approve as buyer, download and verify.
5. `curl https://<your-hostname>/api/ready` — all six checks `pass`.

## 8. Operate it

| Task | Command |
|---|---|
| API logs | `journalctl -u holdly-api -f` |
| Worker logs | `journalctl -u holdly-worker -f` |
| Restart | `systemctl restart holdly-api holdly-worker` |
| Update | `cd /opt/holdly && sudo -u holdly git pull && sudo -u holdly npm ci && sudo -u holdly npm run build && sudo -u holdly npm run db:migrate` then restart |
| Caddy | `systemctl reload caddy` |
| Readiness | `curl -fsS https://<host>/api/ready` |

Suspend the Render service once this host is the `API_ORIGIN`, so only one API writes to the database.

## Limits

- No rate limiting or CSRF middleware yet; keep this testnet-only and rotate secrets.
- One Droplet is a single point of failure; keep backups of Neon and the R2 bucket.
- Caddy terminates TLS at the origin; Cloudflare Pages still fronts the browser origin.
