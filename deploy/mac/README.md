# The portfolio contact API on the MacBook

The website is on S3 + CloudFront. The one thing it needs a server for, the contact form, is answered by
a small Node program on the MacBook, next to Taabish Memories, reached through the same family relay
address, under its own path. Design and reasons:
[`docs/DevelopmentPlans/CONTACT_HOME_SERVER_PLAN.md`](../../docs/DevelopmentPlans/CONTACT_HOME_SERVER_PLAN.md).

```
browser ──► https://api.taabish.manrajsingh.ca/portfolio-api/{health,contact}
              │  relay1 passes the still-encrypted connection down the Mac's WireGuard tunnel
              ▼
            Caddy on the Mac (Taabish's deploy/relay): strips /portfolio-api
              ▼
            127.0.0.1:4100  node api/src/server.ts   (launchd: ca.manrajsingh.portfolio-api)
              │
              └─► Gmail SMTP as manrajdocs54@gmail.com ──► smanraj54@gmail.com, Reply-To: the visitor
```

Until 20 December 2026 Tailscale Funnel published it at `https://taabish-home.<tailnet>.ts.net/portfolio-api`.
Tailscale is gone from the Mac since then.

**Expect downtime.** When the Mac sleeps, loses Wi-Fi or shuts down, or the relay is down, the form is
replaced by an "email me" link to the same inbox. Closing the lid sleeps it regardless of `caffeinate`.

| | Where |
|---|---|
| Server checkout (never edit here) | `~/portfolio-server` |
| Settings and the Gmail app password | `~/.config/portfolio/api.env`, `chmod 600` |
| Server log | `~/Library/Logs/portfolio-api.log` |
| Updater log | `~/Library/Logs/portfolio-api-update.log` |
| Updater, installed copy | `/usr/local/bin/portfolio-api-update` |
| LaunchAgents | `~/Library/LaunchAgents/ca.manrajsingh.portfolio-{api,update}.plist` |

---

## One-time setup

### 1. Settings

```bash
umask 077 && mkdir -p ~/.config/portfolio
cat > ~/.config/portfolio/api.env <<'EOF'
MODE=server
HOST=127.0.0.1
PORT=4100
CORS_ORIGINS=https://manrajsingh.ca,https://www.manrajsingh.ca
SMTP_USER=manrajdocs54@gmail.com
SMTP_PASSWORD=<the 16-character Gmail app password; the same one as ~/.config/taabish/server.env>
CONTACT_TO=smanraj54@gmail.com
EOF
chmod 600 ~/.config/portfolio/api.env
```

The app password is **shared with Taabish**. Rotating it means editing both files and restarting both
services.

Optional: `CONTACT_PER_CLIENT_PER_HOUR` (default 5) and `CONTACT_PER_DAY` (default 30).

Prove the Gmail login before anything else depends on it:

```bash
cd ~/workspace/portfolio
set -a && . ~/.config/portfolio/api.env && set +a && npm -w api run mail:test
```

Check the message arrived at `CONTACT_TO`, and that it is not in Spam.

### 2. The path on the relay

The family relay's list (`families.yaml` in `~/workspace/family-relay`) gives Taabish's site the path:

```yaml
    paths:
      portfolio-api: 4100
```

`pnpm settings:make` there writes it into the Mac's Caddyfile as `handle_path /portfolio-api/*`, and
Taabish's `deploy/relay/install.sh <the settings folder>` installs it (it uses `sudo`; Caddy reloads, no
restart). Nothing on the relay itself changes. Check:
`curl -s https://api.taabish.manrajsingh.ca/portfolio-api/health`.

### 3. Install

Once the API is on `main`:

```bash
~/workspace/portfolio/deploy/mac/install.sh
```

It clones `~/portfolio-server`, runs `npm ci` and the API's tests there, installs the updater, loads both
agents, and waits for `/health`. Re-running it is safe, and is how an edited plist gets picked up.

### 4. The website

GitHub → Settings → Secrets and variables → Actions → **Variables**:

| Name | Value |
|---|---|
| `VITE_CONTACT_API_URL` | `https://api.taabish.manrajsingh.ca/portfolio-api` |

A variable, not a secret: it ends up in the public bundle anyway. The next push to `main`, or running
the **Deploy web** workflow by hand, builds it in. Unset, the form shows "email me".

---

## Day to day

A merge to `main` reaches this Mac within 15 minutes of it being awake:

```bash
portfolio-api-update --check    # what would happen; changes nothing
portfolio-api-update            # deploy now
tail -f ~/Library/Logs/portfolio-api-update.log
```

If only the site or the docs changed, it fast-forwards the checkout and does not restart anything. If the
API changed, it installs and tests the new commit first. A commit that fails its tests is never started;
one that starts but does not answer `/health` within 60 s is rolled back. Either way it is skipped until
a newer commit arrives.

Is it up?

```bash
curl -s http://127.0.0.1:4100/health                                          # on the Mac
curl -s https://api.taabish.manrajsingh.ca/portfolio-api/health              # through the relay
launchctl print gui/$(id -u)/ca.manrajsingh.portfolio-api | grep -E 'state|pid'
grep -E '"event":"(server.start|mail.ready|mail.login_failed|contact.send_failed)"' ~/Library/Logs/portfolio-api.log | tail
```

The log holds outcomes only (`contact.sent`, `contact.limited`, `contact.rejected`), never a visitor's
name, address, message or IP.

Restart after editing `api.env` (the plist has not changed, so `kickstart` is enough):

```bash
launchctl kickstart -k gui/$(id -u)/ca.manrajsingh.portfolio-api
```

## Removing it

```bash
for l in ca.manrajsingh.portfolio-update ca.manrajsingh.portfolio-api; do
  launchctl bootout gui/$(id -u)/$l; rm ~/Library/LaunchAgents/$l.plist
done
rm /usr/local/bin/portfolio-api-update
```

Remove `paths: portfolio-api` from family-relay's `families.yaml`, make the settings and install them
again. Then either unset `VITE_CONTACT_API_URL` (the form shows "email me") or set `formEnabled` to `false` in
`web/src/content/data/contact.json` (no form at all).
