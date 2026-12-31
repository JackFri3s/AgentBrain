#!/usr/bin/env bash
# Installs one version of AgentBrain next to the current one and switches to it.
# Goes back, database included, if the new version does not start.
#
#   update.sh           install the commit the app asked for (run by systemd)
#   update.sh --latest  install the newest commit on the branch (run by setup.sh)
set -euo pipefail
export HOME="${HOME:-/root}"

BASE=/opt/agentbrain
DATA_DIR=/var/lib/agentbrain
STATUS_DIR=/run/agentbrain-updater # a reboot empties it, so a cut-off update never looks busy
REQUEST="$DATA_DIR/update-request"
PORT=8787
# shellcheck source=/dev/null
. /etc/agentbrain.conf # REPO and BRANCH

report() {
  printf '{"state":"%s","message":"%s"}' "$1" "$2" >"$STATUS_DIR/status.new"
  chmod 644 "$STATUS_DIR/status.new"
  mv "$STATUS_DIR/status.new" "$STATUS_DIR/status.json"
  echo "== $1: $2"
}

give_up() {
  report failed "$1"
  exit 1
}

build() { # sha
  local release="$BASE/releases/$1" draft="$BASE/releases/.new"
  [ -d "$release" ] && return
  rm -rf "$draft"
  mkdir -p "$draft"
  git -C "$BASE/repo" archive "$1" | tar -x -C "$draft"
  (cd "$draft" && npm ci --ignore-scripts --no-audit --no-fund && npm run build)
  echo "$1" >"$draft/RELEASE"
  mv "$draft" "$release"
}

point_to() { # sha
  ln -s "releases/$1" "$BASE/current.new"
  mv -T "$BASE/current.new" "$BASE/current"
}

healthy() { # sha
  for _ in $(seq 30); do
    if curl -fs "http://127.0.0.1:$PORT/api/health" | grep "$1" >/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

# The app's own user copies its files, so links placed there cannot fool root.
as_app() { runuser -u agentbrain -- "$@"; }

save_database() {
  as_app sh -c "cd $DATA_DIR && rm -rf before-update && mkdir before-update &&
    for f in agentbrain.db agentbrain.db-wal; do [ ! -e \$f ] || cp \$f before-update/; done"
}

restore_database() {
  as_app sh -c "cd $DATA_DIR && rm -f agentbrain.db agentbrain.db-wal agentbrain.db-shm &&
    cp before-update/* ."
}

remove_old_releases() { # the two shas to keep
  find "$BASE/releases" -mindepth 1 -maxdepth 1 ! -name "$1" ! -name "${2:-$1}" \
    -exec rm -rf {} +
}

main() {
  local target previous=""
  install -d -m 755 "$STATUS_DIR"
  exec 9>"$STATUS_DIR/lock"
  flock -n 9 || { echo "An update is already running."; exit 0; }

  report installing "Downloading"
  git -C "$BASE/repo" fetch -q origin "+refs/heads/$BRANCH:refs/remotes/origin/$BRANCH" ||
    { rm -f "$REQUEST"; give_up "Could not reach GitHub. Nothing was changed."; }
  if [ "${1:-}" = --latest ]; then
    target=$(git -C "$BASE/repo" rev-parse "refs/remotes/origin/$BRANCH")
  else
    target=$(head -c 40 "$REQUEST")
  fi
  rm -f "$REQUEST"
  [[ "$target" =~ ^[0-9a-f]{40}$ ]] || give_up "The update request was not valid."
  git -C "$BASE/repo" merge-base --is-ancestor "$target" "refs/remotes/origin/$BRANCH" ||
    give_up "That version is not on the branch this server follows."
  [ -L "$BASE/current" ] && previous=$(basename "$(readlink "$BASE/current")")

  report installing "Building"
  # In a subshell so that a failing step stops the build but not this script.
  set +e
  (set -e; build "$target")
  local built=$?
  set -e
  [ "$built" = 0 ] || give_up "The new version could not be built. Nothing was changed."

  report installing "Restarting"
  systemctl stop agentbrain 2>/dev/null || true
  save_database
  point_to "$target"
  systemctl start agentbrain || true
  if healthy "$target"; then
    remove_old_releases "$target" "$previous"
    report "done" "Updated"
    return
  fi

  journalctl -u agentbrain -n 30 --no-pager || true
  [ -n "$previous" ] && [ "$previous" != "$target" ] || give_up "AgentBrain did not start."
  systemctl stop agentbrain || true
  point_to "$previous"
  restore_database
  systemctl start agentbrain || true
  healthy "$previous" || give_up "The update failed, and so did going back."
  rm -rf "${BASE:?}/releases/$target"
  give_up "The new version did not start, so the previous one was put back."
}

main "$@" </dev/null
