#!/usr/bin/env bash
#
# One-time setup of the portfolio contact API on the home Mac. Safe to re-run:
# it also re-applies edited plists.
#
#   deploy/mac/install.sh
#
# Needs, already in place (deploy/mac/README.md says how):
#   - ~/.config/portfolio/api.env           the server's settings, chmod 600
#   - /opt/homebrew/opt/node@24/bin/node    brew install node@24
#   - the relay path                        family-relay's paths: portfolio-api: 4100 (README, section 2)
#
# Does:
#   1. clones the repository into ~/portfolio-server (the server's own checkout)
#      and brings it to origin/main
#   2. npm ci, then typechecks and tests the API there
#   3. installs deploy/update-api.sh as /usr/local/bin/portfolio-api-update
#   4. renders both plists into ~/Library/LaunchAgents and (re)loads them
#   5. waits for http://127.0.0.1:4100/health
#
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/smanraj54/portfolio.git}"
APP_DIR="${APP_DIR:-$HOME/portfolio-server}"
ENV_FILE="$HOME/.config/portfolio/api.env"
NODE="/opt/homebrew/opt/node@24/bin/node"
UPDATER="/usr/local/bin/portfolio-api-update"
AGENTS="$HOME/Library/LaunchAgents"
HERE="$(cd "$(dirname "$0")" && pwd)"
DOMAIN="gui/$(id -u)"

export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

say() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

[[ -x "$NODE" ]] || die "$NODE not found. brew install node@24"
[[ -f "$ENV_FILE" ]] || die "$ENV_FILE is missing. See deploy/mac/README.md, step 1."
[[ "$(stat -f '%Lp' "$ENV_FILE")" == 600 ]] || die "$ENV_FILE must be chmod 600; it holds the Gmail app password."

say "Server checkout: $APP_DIR"
if [[ ! -d "$APP_DIR/.git" ]]; then
  git clone --quiet "$REPO_URL" "$APP_DIR"
fi
git -C "$APP_DIR" fetch --quiet origin main
git -C "$APP_DIR" checkout --quiet main
git -C "$APP_DIR" reset --quiet --hard origin/main
echo "at $(git -C "$APP_DIR" rev-parse --short HEAD)"
[[ -f "$APP_DIR/api/src/server.ts" ]] || die "origin/main has no api/src/server.ts yet. Merge the contact API first."

say "Install and test"
(cd "$APP_DIR" && npm ci --no-audit --no-fund --loglevel=error && npm -w api run --silent typecheck && npm -w api run --silent test)

say "Updater: $UPDATER"
install -m 755 "$HERE/../update-api.sh" "$UPDATER"

say "LaunchAgents"
mkdir -p "$AGENTS" "$HOME/Library/Logs"
for label in ca.manrajsingh.portfolio-api ca.manrajsingh.portfolio-update; do
  sed "s#/Users/YOU#$HOME#g" "$HERE/$label.plist" > "$AGENTS/$label.plist"
  chmod 644 "$AGENTS/$label.plist"
  plutil -lint -s "$AGENTS/$label.plist"
  # bootout first, so an edited plist is really re-read rather than kickstarted.
  launchctl bootout "$DOMAIN/$label" 2> /dev/null || true
  launchctl bootstrap "$DOMAIN" "$AGENTS/$label.plist"
  echo "loaded $label"
done

say "Waiting for /health"
for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:4100/health > /dev/null 2>&1; then
    echo "up."
    grep -E '"event":"(server.start|mail.ready|mail.login_failed)"' "$HOME/Library/Logs/portfolio-api.log" | tail -2
    if ! curl -fsS --max-time 5 https://api.taabish.manrajsingh.ca/portfolio-api/health > /dev/null 2>&1; then
      echo
      echo "Note: https://api.taabish.manrajsingh.ca/portfolio-api/health doesn't answer yet."
      echo "  The relay path is set up in deploy/mac/README.md, section 2."
    fi
    exit 0
  fi
  sleep 2
done
die "the API did not answer within 60s. See ~/Library/Logs/portfolio-api.log"
