# Google Cloud deployment (Always Free)

The same bundle used for DigitalOcean runs on a Google Compute Engine `e2-micro`.
This is the cheapest option that can also host the Fiber nodes, so the API and
Fiber live on one machine.

- Always Free: https://cloud.google.com/free/docs/free-cloud-features#compute
- Pricing: https://cloud.google.com/compute/vm-instance-pricing

## What Always Free actually gives you

| Resource | Allowance |
|---|---|
| `e2-micro` VM | 1 instance, `us-west1` / `us-central1` / `us-east1` |
| Disk | 30 GB standard persistent disk |
| Egress | 1 GB/month from North America |
| Static IP | 1, while attached to a running VM |

`e2-micro` is **2 shared vCPU and 1 GB RAM**. Swap is mandatory: the API, the
worker, and two Fiber nodes do not fit in 1 GB otherwise. `deploy/setup.sh`
creates a 2 GB swap file for exactly this case.

A **billing account with a card is required**, but you stay at $0 as long as you
remain inside these limits. Google changes free-tier terms occasionally; check
the link above before you rely on it.

Egress is the limit to watch: every encrypted artifact download leaves this
machine. A handful of reviewers downloading 10 MiB files is fine; dozens are not.

## 1. Create the VM

Console: https://console.cloud.google.com/compute/instancesAdd

| Setting | Value |
|---|---|
| Name | `holdly-host` |
| Region | `us-central1` (or `us-west1`, `us-east1`) |
| Series | **E2** |
| Machine type | **e2-micro** (Always Free eligible) |
| Boot disk | Ubuntu 24.04 LTS, **30 GB standard** |
| Firewall | Allow HTTP + HTTPS |
| External IP | Reserve a **static** address |

Static IP: https://console.cloud.google.com/networking/addresses

Or with `gcloud`:

```bash
gcloud compute addresses create holdly-ip --region=us-central1
gcloud compute instances create holdly-host \
  --zone=us-central1-a \
  --machine-type=e2-micro \
  --image-family=ubuntu-2404-lts-amd64 \
  --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB \
  --boot-disk-type=pd-standard \
  --address=holdly-ip \
  --tags=http-server,https-server
```

## 2. Firewall

`ufw` inside the VM is not enough: GCP filters at the VPC layer. The default
network usually has `default-allow-http`/`https`; if you changed it, add rules:

```bash
gcloud compute firewall-rules create allow-holdly-web \
  --allow=tcp:80,tcp:443 \
  --target-tags=http-server,https-server \
  --source-ranges=0.0.0.0/0
```

Never open `3002`, `8227`, or `8237`. Fiber RPC stays loopback or Tailscale only.


## 3. Point a hostname at the static IP

Caddy needs a real hostname to issue a certificate.

- DuckDNS (free): https://www.duckdns.org
- sslip.io (free, no account): `34-123-45-67.sslip.io`
- Cloud DNS: https://console.cloud.google.com/net-services/dns

## 4. Install Holdly

```bash
gcloud compute ssh holdly-host

git clone https://github.com/zynorr/holdly /tmp/holdly
sudo mkdir -p /opt/holdly
sudo chown "$USER":"$USER" /opt/holdly
cp -r /tmp/holdly/. /opt/holdly/
cd /opt/holdly
```

Create `/opt/holdly/.env` from your local `.env.render`, then:

```bash
chmod 600 /opt/holdly/.env
# Build-time values for the UI (same origin):
#   VITE_APP_URL=https://<hostname>
#   VITE_API_BASE_URL=
HOLDLY_DOMAIN=<hostname> sudo -E bash deploy/setup.sh
```

`setup.sh` installs Node 22, Caddy, swap, the API and the worker as systemd
units, runs migrations, and builds the UI.

```bash
curl -fsS https://<hostname>/api/ready
```


## 5. Fiber on the same VM

This is the advantage over Render: the VM can run the nodes.

```bash
# release build, not debug — it is dramatically lighter
curl -L -o fnn.tar.gz https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn-x86_64-unknown-linux-gnu.tar.gz
tar -xzf fnn.tar.gz
sudo install -m 755 fnn /usr/local/bin/fnn
```

Copy your working node configs (`scripts/fiber-spike/node-merchant`,
`node-buyer`) and run both under systemd, then set:

```dotenv
FIBER_RPC_URL=http://127.0.0.1:8237
FIBER_BUYER_RPC_URL=http://127.0.0.1:8227
```

Restart the API:

```bash
sudo systemctl restart holdly-api holdly-worker
curl -fsS https://<hostname>/api/ready
```

Both Fiber nodes must be funded from https://faucet.nervos.org/ and the
buyer→merchant channel opened before payments work. See
[Fiber](./fiber.md) and the [testnet runbook](./testnet-runbook.md).

### If Fiber stays on another machine

Keep that machine on Tailscale, install Tailscale on the VM, and bind Fiber RPC
to the tailnet IP. Point `FIBER_RPC_URL` at `http://100.x.y.z:8237`. See
[tailnet hosting](./tailnet-hosting.md).

## 6. Cloudflare Pages

In the Pages project, set:

```dotenv
API_ORIGIN=https://<hostname>
```

The Pages function proxies `/api/*`, so cookies stay first-party. You can also
serve the UI entirely from the VM and skip Pages; Caddy already serves `dist`.

## 7. Operations

```bash
sudo systemctl status holdly-api holdly-worker
sudo journalctl -u holdly-api -f
free -h        # watch swap usage
```

- Uptime check: `https://<hostname>/api/health` and `/api/ready`
  (https://uptimerobot.com is free).
- Update: `cd /opt/holdly && git pull && npm ci && npm run build && sudo systemctl restart holdly-api holdly-worker`.
- Backups: Neon holds the database; R2 holds artifacts. The VM is disposable.

## Comparison with the alternatives

| Host | Free? | Runs Fiber? | Always on? | Notes |
|---|---|---|---|---|
| **GCE `e2-micro`** | Yes (Always Free) | **Yes** | Yes | Tight RAM; needs swap; 1 GB/month egress |
| DigitalOcean Droplet | No ($6+) | Yes | Yes | Simplest UX |
| Render free | Yes | No (no Tailscale) | No (sleeps) | Fixtures only |
| Oracle Always Free | Yes | Yes | Yes | More RAM, but capacity and reclaim risk |

## Honest limitations

- 1 GB RAM with two Fiber nodes is a real constraint. If the worker and nodes
  thrash, move Fiber to a second free host or upgrade the machine.
- Egress caps will bite if many reviewers download artifacts.
- The shared hosted payer wallet is still custodial testnet funds; see
  [security](./security.md).

All six checks must pass. `fiber` will fail until step 5 is done.
