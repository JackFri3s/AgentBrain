#!/usr/bin/env bash
# Sets up AgentBrain on a fresh Ubuntu 24.04 or Debian 12 server. Safe to run again.
# Needs SETUP_CODE. TAILSCALE_KEY is optional: without it, setup prints a login link.
# See deploy/README.md.
set -euo pipefail
export HOME="${HOME:-/root}" # not set when a cloud provider runs this

REPO="${REPO:-https://github.com/JackFri3s/AgentBrain.git}"
BRANCH="${BRANCH:-claude/fervent-goodall-8xnp6i}"
BASE=/opt/agentbrain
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
  if [ -n "${TAILSCALE_KEY:-}" ]; then
    tailscale up --auth-key="$TAILSCALE_KEY" --hostname=agentbrain
  else
    echo "Open the link below on your phone to let this server in. Setup waits for you."
    tailscale up --hostname=agentbrain
  fi
fi

if grep -qs OracleCloud /sys/class/dmi/id/chassis_asset_tag; then
  # Oracle warns that ufw can stop its servers from booting. Its images block all but SSH.
  echo "== Keeping Oracle's own firewall"
else
  echo "== Closing the server to the public internet"
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow in on tailscale0
  ufw --force enable
fi

echo "== Installing AgentBrain"
id agentbrain >/dev/null 2>&1 ||
  useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin agentbrain
install -d -o agentbrain -g agentbrain -m 700 "$DATA_DIR"
install -d -m 755 "$BASE" "$BASE/releases"
printf 'REPO=%q\nBRANCH=%q\n' "$REPO" "$BRANCH" >/etc/agentbrain.conf
[ -d "$BASE/repo" ] || git clone -q --bare "$REPO" "$BASE/repo"
git -C "$BASE/repo" remote set-url origin "$REPO"

# The app owns its data but not its code, so an agent cannot rewrite what is running.
printf '%s' "$SETUP_CODE" >"$DATA_DIR/setup-code"
chown agentbrain:agentbrain "$DATA_DIR/setup-code"
chmod 600 "$DATA_DIR/setup-code"

github_repo=${REPO#https://github.com/}
github_repo=${github_repo%.git}
cat >/etc/systemd/system/agentbrain.service <<UNIT
[Unit]
Description=AgentBrain
After=network-online.target
Wants=network-online.target

[Service]
User=agentbrain
WorkingDirectory=$BASE/current
ExecStart=$(command -v node) server/main.ts
Environment=HOME=$DATA_DIR AGENTBRAIN_HOME=$DATA_DIR AGENTBRAIN_PORT=$PORT AGENTBRAIN_HTTPS=1
Environment=AGENTBRAIN_REPO=$github_repo AGENTBRAIN_BRANCH=$BRANCH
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
cat >/etc/systemd/system/agentbrain-update.path <<UNIT
[Unit]
Description=Starts an AgentBrain update when the app asks for one

[Path]
PathExists=$DATA_DIR/update-request

[Install]
WantedBy=multi-user.target
UNIT
cat >/etc/systemd/system/agentbrain-update.service <<UNIT
[Unit]
Description=AgentBrain update

[Service]
Type=oneshot
ExecStart=/usr/bin/env bash $BASE/current/deploy/update.sh
UNIT
systemctl daemon-reload

git -C "$BASE/repo" fetch -q origin "$BRANCH"
updater=$(mktemp)
git -C "$BASE/repo" show FETCH_HEAD:deploy/update.sh >"$updater"
bash "$updater" --latest
rm -f "$updater"
systemctl enable agentbrain
systemctl enable --now agentbrain-update.path

echo "== Making it reachable from your devices"
# Keeps trying, so HTTPS certificates can also be turned on in Tailscale afterwards.
cat >/etc/systemd/system/agentbrain-serve.service <<UNIT
[Unit]
Description=Private HTTPS address for AgentBrain
After=tailscaled.service
Wants=tailscaled.service
StartLimitIntervalSec=0

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/bin/timeout 60 $(command -v tailscale) serve --bg http://127.0.0.1:$PORT
Restart=on-failure
RestartSec=30

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable agentbrain-serve
systemctl start --no-block agentbrain-serve

echo "== AgentBrain is ready"
}

main </dev/null
