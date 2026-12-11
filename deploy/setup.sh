#!/usr/bin/env bash
# Prepare an Ubuntu 24.04 host for Holdly: Node 22, Caddy, the API, and the
# reconcile worker. Run as root from the repository root after creating .env.
set -euo pipefail

REPO_DIR=/opt/holdly
APP_USER=holdly
NODE_MAJOR=22

if [[ $EUID -ne 0 ]]; then
  echo "Run as root: sudo bash deploy/setup.sh" >&2
  exit 1
fi

if [[ -z "${HOLDLY_DOMAIN:-}" ]]; then
  echo "ERROR: set HOLDLY_DOMAIN, e.g. HOLDLY_DOMAIN=holdly.example.com sudo -E bash deploy/setup.sh" >&2
  exit 1
fi

echo "==> Installing packages"
apt-get update
apt-get install -y curl git ufw ca-certificates debian-keyring debian-archive-keyring apt-transport-https gnupg

# Caddy is not in every Ubuntu image's default sources; add the official repo if
# the package is missing.
if ! apt-cache show caddy >/dev/null 2>&1; then
  echo "==> Adding the Caddy apt repository"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' > /tmp/caddy.gpg.key
  gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg /tmp/caddy.gpg.key
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
fi
apt-get install -y caddy

# Small hosts (1 GB free tiers) need swap to survive npm ci and the Fiber nodes.
if ! swapon --show | grep -q '/swapfile'; then
  echo "==> Adding 2 GB swap"
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -c2- | cut -d. -f1)" -lt "$NODE_MAJOR" ]]; then
  echo "==> Installing Node.js ${NODE_MAJOR}"
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi

if ! id "$APP_USER" >/dev/null 2>&1; then
  echo "==> Creating ${APP_USER} user"
  adduser --system --group --home "$REPO_DIR" "$APP_USER"
fi

mkdir -p "$REPO_DIR"
chown -R "$APP_USER:$APP_USER" "$REPO_DIR"

if [[ ! -d "$REPO_DIR/.git" ]]; then
  echo "==> Cloning repository"
  sudo -u "$APP_USER" git clone https://github.com/zynorr/holdly.git "$REPO_DIR"
fi

if [[ ! -f "$REPO_DIR/.env" ]]; then
  echo "ERROR: $REPO_DIR/.env is missing. Copy .env.render, set the production values, chmod 600, then rerun." >&2
  exit 1
fi
chown "$APP_USER:$APP_USER" "$REPO_DIR/.env"
chmod 600 "$REPO_DIR/.env"

echo "==> Installing dependencies and building"
cd "$REPO_DIR"
sudo -u "$APP_USER" npm ci
sudo -u "$APP_USER" npx prisma generate
sudo -u "$APP_USER" npm run build
sudo -u "$APP_USER" npm run db:migrate

echo "==> Installing systemd units"
install -m 644 deploy/holdly-api.service /etc/systemd/system/holdly-api.service
install -m 644 deploy/holdly-worker.service /etc/systemd/system/holdly-worker.service
systemctl daemon-reload
systemctl enable --now holdly-api holdly-worker

echo "==> Configuring Caddy"
sed "s/<your-hostname>/${HOLDLY_DOMAIN}/" deploy/Caddyfile > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "==> Firewall"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo
echo "API status:    systemctl status holdly-api"
echo "Worker status: systemctl status holdly-worker"
echo "Readiness:     curl -fsS https://${HOLDLY_DOMAIN}/api/ready"
echo
echo "For Fiber reachability use Tailscale (install, then 'tailscale up'), or"
echo "run the API on the host that already runs the Fiber nodes."
