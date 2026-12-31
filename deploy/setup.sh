#!/usr/bin/env bash
# Sets up AgentBrain on a fresh Ubuntu 24.04 or Debian 12 server. Safe to run again.
# Needs SETUP_CODE, and TAILSCALE_KEY the first time. See deploy/README.md.
set -euo pipefail
export HOME="${HOME:-/root}" # not set when a cloud provider runs this

REPO="${REPO:-https://github.com/JackFri3s/AgentBrain.git}"
BRANCH="${BRANCH:-claude/fervent-goodall-8xnp6i}"
APP_DIR=/opt/agentbrain
DATA_DIR=/var/lib/agentbrain
PORT=8787

# Wrapped in a function so that nothing runs until the whole script has arrived.
main() {
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }
[ "${#SETUP_CODE}" -ge 12 ] || { echo "SETUP_CODE needs at least 12 characters." >&2; exit 1; }

echo "== Installing packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq ca-certificates curl git ufw unattended-upgrades
if ! command -v node >/dev/null || ! node -e \
  'const [a, b] = process.versions.node.split("."); process.exit(a > 22 || (a == 22 && b >= 18) ? 0 : 1)'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -yq nodejs
fi
command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh

echo "== Joining your private network"
if ! tailscale status >/dev/null 2>&1; then
  tailscale up --auth-key="${TAILSCALE_KEY:?TAILSCALE_KEY is needed the first time}" --hostname=agentbrain
fi

echo "== Closing the server to the public internet"
ufw default deny incoming
ufw default allow outgoing
ufw allow in on tailscale0
ufw --force enable

echo "== Installing AgentBrain"
id agentbrain >/dev/null 2>&1 ||
  useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin agentbrain
install -d -o agentbrain -g agentbrain -m 700 "$DATA_DIR"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch -q origin "$BRANCH"
  git -C "$APP_DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  git clone -q --branch "$BRANCH" "$REPO" "$APP_DIR"
fi
(cd "$APP_DIR" && npm ci --no-audit --no-fund && npm run build)

# The app owns its data but not its code, so an agent cannot rewrite what is running.
printf '%s' "$SETUP_CODE" >"$DATA_DIR/setup-code"
chown agentbrain:agentbrain "$DATA_DIR/setup-code"
chmod 600 "$DATA_DIR/setup-code"

cat >/etc/systemd/system/agentbrain.service <<UNIT
[Unit]
Description=AgentBrain
After=network-online.target
Wants=network-online.target

[Service]
User=agentbrain
WorkingDirectory=$APP_DIR
ExecStart=$(command -v node) server/main.ts
Environment=HOME=$DATA_DIR AGENTBRAIN_HOME=$DATA_DIR AGENTBRAIN_PORT=$PORT AGENTBRAIN_HTTPS=1
Restart=always
RestartSec=3
UMask=0077
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DATA_DIR
# Cloud providers expose the setup script, and the keys in it, at this address.
IPAddressDeny=169.254.169.254

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable agentbrain
systemctl restart agentbrain

echo "== Checking"
for _ in $(seq 30); do
  curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null && ready=1 && break
  sleep 1
done
[ "${ready:-}" = 1 ] || { journalctl -u agentbrain -n 30 --no-pager; exit 1; }
timeout 60 tailscale serve --bg "http://127.0.0.1:$PORT" ||
  { echo "Turn on HTTPS certificates in the Tailscale admin console, then run this again." >&2; exit 1; }
tailscale serve status
echo "== AgentBrain is ready"
}

main </dev/null
