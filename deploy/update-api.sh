#!/usr/bin/env bash
#
# Brings the portfolio API on the home Mac up to `origin/main`, and leaves it
# serving. A slimmer copy of Taabish Memories' deploy/update-backend.sh: same
# shape, no database, no build step.
#
# Run three ways:
#   1. Every fifteen minutes by the LaunchAgent ca.manrajsingh.portfolio-update,
#      as `portfolio-api-update --quiet-if-current`.
#   2. By hand, to deploy now:   portfolio-api-update
#   3. By hand, to look:         portfolio-api-update --check
#
# The timer must run an INSTALLED copy (/usr/local/bin/portfolio-api-update),
# never the one inside $APP_DIR: bash reads a script as it runs it, and this one
# hard-resets that very checkout partway through.
#
# What it does: fetch; nothing more if already current; refuse if the checkout
# has local edits; if only non-API files changed, fast-forward and stop (the
# running process is unaffected); otherwise reset, `npm ci`, typecheck and test
# the API, restart it with launchctl, and poll /health. A release that fails its
# tests is never started. A release that starts but does not answer /health is
# rolled back to the previous commit and restarted. Either failure is
# remembered, so the timer does not retry the same broken commit every quarter
# hour; the next commit on main clears it.
#
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/portfolio-server}"
BRANCH="${BRANCH:-main}"
LABEL="${LAUNCHD_LABEL:-ca.manrajsingh.portfolio-api}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:4100/health}"
HEALTH_WAIT_SECONDS="${HEALTH_WAIT_SECONDS:-60}"

# launchd starts this with almost no PATH. Node 24 first: the service runs on it.
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
# Unattended: fail in seconds rather than wait on a credential prompt.
export GIT_TERMINAL_PROMPT=0

QUIET=0
CHECK=0
for arg in "$@"; do
  case "$arg" in
    --quiet-if-current) QUIET=1 ;;
    --check) CHECK=1 ;;
    -h | --help)
      sed -n '2,25p' "$0"
      exit 0
      ;;
    *)
      echo "unknown argument: $arg" >&2
      exit 2
      ;;
  esac
done

log() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
short() { git rev-parse --short "$1"; }

cd "$APP_DIR"
FAILED_MARK="$(git rev-parse --absolute-git-dir)/portfolio-api-failed"

git fetch --quiet origin "$BRANCH"
current="$(git rev-parse HEAD)"
target="$(git rev-parse "origin/$BRANCH")"

if [[ "$current" == "$target" ]]; then
  [[ "$QUIET" == 1 ]] || log "Already on $(short "$current"). Nothing to do."
  exit 0
fi

if [[ -f "$FAILED_MARK" && "$(cat "$FAILED_MARK")" == "$target" ]]; then
  [[ "$QUIET" == 1 ]] || log "$(short "$target") failed before and is skipped. Push a fix, or delete $FAILED_MARK to retry."
  exit 1
fi

# Did anything the server runs change? The API, the lockfile, or the root
# manifest. (The parity test also reads web/src/lib/contact.ts, but CI runs it
# before anything reaches main.)
api_changed=1
if git diff --quiet "$current" "$target" -- api package.json package-lock.json; then
  api_changed=0
fi

if [[ "$CHECK" == 1 ]]; then
  log "Would move $(short "$current") -> $(short "$target") ($([[ $api_changed == 1 ]] && echo "API changed: install, test, restart" || echo "no API change: fast-forward only"))."
  git --no-pager log --oneline "$current..$target"
  exit 0
fi

if ! git diff --quiet || ! git diff --cached --quiet; then
  log "Refusing: $APP_DIR has local edits. It is the server's own checkout; work elsewhere."
  exit 1
fi

if [[ "$api_changed" == 0 ]]; then
  git reset --quiet --hard "$target"
  log "Fast-forwarded $(short "$current") -> $(short "$target"); no API change, no restart."
  exit 0
fi

install_and_test() {
  npm ci --no-audit --no-fund --loglevel=error
  npm -w api run --silent typecheck
  npm -w api run --silent test
}

# Never fatal by itself: a failed kickstart (say, the agent is not loaded) shows
# up as a failed health check below, which is what decides to roll back.
restart() {
  launchctl kickstart -k "gui/$(id -u)/$LABEL" || log "launchctl kickstart $LABEL failed."
}

healthy() {
  local waited=0
  while (( waited < HEALTH_WAIT_SECONDS )); do
    if curl -fsS --max-time 3 "$HEALTH_URL" > /dev/null 2>&1; then return 0; fi
    sleep 2
    waited=$((waited + 2))
  done
  return 1
}

log "Deploying $(short "$current") -> $(short "$target")."
git reset --quiet --hard "$target"

if ! install_and_test; then
  log "Tests failed on $(short "$target"). Not restarting; putting $(short "$current") back."
  echo "$target" > "$FAILED_MARK"
  git reset --quiet --hard "$current"
  npm ci --no-audit --no-fund --loglevel=error
  exit 1
fi

restart
if healthy; then
  rm -f "$FAILED_MARK"
  log "Live on $(short "$target")."
  exit 0
fi

log "$(short "$target") did not answer $HEALTH_URL within ${HEALTH_WAIT_SECONDS}s. Rolling back to $(short "$current")."
echo "$target" > "$FAILED_MARK"
git reset --quiet --hard "$current"
npm ci --no-audit --no-fund --loglevel=error
restart
if healthy; then
  log "Rolled back; live on $(short "$current")."
else
  log "Rolled back, but $(short "$current") is not answering either. See ~/Library/Logs/portfolio-api.log."
fi
exit 1
