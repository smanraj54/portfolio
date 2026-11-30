# Contact Form on the Home Server — Implementation Plan

**Status:** in progress (started 2026-11-30).
**Replaces:** §2 (contact form backend) of
[`CONTACT_API_AND_NOTIFICATIONS_PLAN.md`](CONTACT_API_AND_NOTIFICATIONS_PLAN.md), which planned a
Lambda + SES backend. §3 of that plan (visit notifications) is on hold. Nothing from that plan was deployed.
**Pattern:** the same split as Taabish Memories (`~/workspace/taabish-memories`, `deploy/mac/README.md`).
The website stays on S3 + CloudFront. The backend is a small Node program on the MacBook, reached through
Tailscale Funnel.

---

## 1. Decisions

| Question | Decision | Consequence |
|---|---|---|
| Where the backend runs | The MacBook, next to Taabish, as its own process | Down whenever the Mac sleeps; see §5 |
| How the internet reaches it | A **path** on the existing Funnel hostname, port 443: `https://taabish-home.tailfc6a73.ts.net/portfolio-api` → `127.0.0.1:4100` | Works on office networks that block 8443. The address says "taabish-home"; renaming the machine would break Taabish |
| When the Mac is unreachable | **A plain "email me" link** in place of the form | No second mail provider. EmailJS is removed |
| Gmail login | **Reuse Taabish's app password** (`manrajdocs54@gmail.com`) | Mail is sent *from* that account. Revoking that app password breaks both sites at once |
| Who receives it | `CONTACT_TO=smanraj54@gmail.com`, the address the portfolio already shows | One environment variable to change |
| Replying | `Reply-To` is the visitor, so pressing Reply in Gmail answers them directly | — |
| "Thanks, got it" email to the visitor | **Not sent** | Otherwise anyone could make the account mail any address, and Gmail caps consumer sending at about 500 a day, shared with Taabish |
| Honeypot / time-to-fill trap | **Not added** | `web/src/lib/contact.ts` already records why (autofill fills honeypots; timers punish assistive-technology users). Limits live on the server instead (§3) |
| WhatsApp | Later (§8) | — |

Checked on the machine before writing this, not assumed:

- Funnel **strips** the mount path. `/portfolio-api/contact` arrives at the server as `/contact`.
- Funnel **overwrites** `X-Forwarded-For` with the real client address. A spoofed header did not survive,
  so the per-client limit can trust it.
- Adding the path left `/` → `127.0.0.1:4000` untouched; Taabish's `/api/health` still answered 200.
  The config from before the change is in the session scratchpad. To remove only this path:
  `tailscale funnel --set-path /portfolio-api off`.

## 2. Shape

```
 visitor's browser
   │
   ├─ the site (HTML, JS) ───────────────► CloudFront + S3           unchanged
   │
   └─ GET /health, POST /contact ────────► Tailscale Funnel ──► MacBook
        https://taabish-home…ts.net/portfolio-api                127.0.0.1:4100  api/ (Node 24, Hono)
                                                                    │
                                                                    └─ Gmail SMTP ──► smanraj54@gmail.com
                                                                       (Reply-To: the visitor)
```

## 3. The API

Two routes. Funnel strips `/portfolio-api` before they arrive.

| Route | Answer |
|---|---|
| `GET /health` | `200 {"ok":true}`. The form calls this when it loads, to decide between the form and the "email me" notice |
| `POST /contact` | JSON `{name, email, subject, message}` |

`POST /contact` responses, which the frontend maps onto its existing `ContactError` union:

| Status | Body | Frontend kind |
|---|---|---|
| 200 | `{"ok":true}` | success |
| 400 | `{"error":"validation","fields":{…}}`, with the same sentences the form uses | `validation` |
| 403 | `{"error":"origin"}`: no `Origin`, or one not on the list | `provider` |
| 413 / 415 | body over 16 KB / not JSON | `provider` |
| 429 | `{"error":"rate_limited"}` plus `Retry-After` | `provider`, with a "try later or email me" sentence |
| 502 | `{"error":"send_failed"}`: Gmail refused or timed out | `provider` |
| no answer | — | `network` (unchanged 30 s ceiling and honest wording) |

**Validation** repeats the client's rules (name 2–80, email 5–254 with the same permissive pattern,
subject 3–120, message 20–2000, all trimmed). The client's check is a courtesy; the endpoint can be reached
with `curl`. A parity test runs the web and API validators over the same inputs and requires identical output.

**Limits**, kept in memory (a restart clears them; a visitor cannot trigger a restart):

- 5 sent messages per client address per rolling hour.
- 30 sent messages per rolling 24 hours in total. That keeps the shared Gmail account far from its daily cap
  even under a spoofing botnet.
- Only messages that pass validation count. A rejected one costs Gmail nothing.

**Origin:** `POST /contact` requires an `Origin` on `CORS_ORIGINS` (`https://manrajsingh.ca`,
`https://www.manrajsingh.ca`, plus local dev). This stops other web pages from using visitors' browsers to
post. `curl` can forge it; the limits are what cover that.

**Logs:** one JSON line per request on stdout (launchd writes it to `~/Library/Logs/portfolio-api.log`).
Logs hold the outcome, status and time. They never hold names, email addresses, message text or client
addresses.

## 4. Frontend

- `web/src/lib/contact.ts`: EmailJS is replaced with `fetch` to `${VITE_CONTACT_API_URL}/contact`. Every
  existing guarantee stays: never rejects, 30 s timeout, a timeout never claims failure.
- New `checkContactAvailable()`: `GET /health` with a 5 s ceiling, answering `online`, `offline` or
  `unconfigured`. It never rejects.
- `ArticleContactForm`: probes once on mount. If the home server is unreachable *and the visitor has not
  started typing*, the form is replaced by "The form is offline right now. Email me at …", a `mailto:` link
  to `profile.email`. A form someone has started is never swapped out under them; a later send failure
  already says to email directly.
- `contact.json` `formEnabled` → `true`. The section's split layout and meta description follow it.
- `VITE_CONTACT_API_URL` is a **repository Variable**, like the EmailJS values were. The repository is
  public, so the address is not written into source, although it ends up in the public bundle.
  If it is unset, the form shows the "email me" notice.
- `@emailjs/browser` and the three `VITE_EMAILJS_*` values are removed from `package.json`,
  `.env.example`, `vite-env.d.ts` and `deploy-web.yml`.

## 5. Hosting on the Mac

Same layout as Taabish, separate everything:

| | Portfolio API | (Taabish, for comparison) |
|---|---|---|
| Checkout the service runs from | `~/portfolio-server` (a clone of its own, never the working copy) | `~/taabish-server` |
| Secrets | `~/.config/portfolio/api.env`, `chmod 600`, read with `node --env-file` | plist + `~/.config/taabish/server.env` |
| launchd agent | `ca.manrajsingh.portfolio-api`, `caffeinate -i`, KeepAlive | `ca.taabish.server` |
| Port | `127.0.0.1:4100` | `127.0.0.1:4000` |
| Funnel | `/portfolio-api` on the same hostname | `/` |
| Build step | none: Node 24 runs the TypeScript directly (erasable syntax only) | esbuild bundle |

The secrets file is read by Node itself, so unlike Taabish's plist the agent's definition holds no password.

**Downtime:** a closed lid or no Wi-Fi means no form. The page shows the "email me" link, which reaches
the same inbox.

## 6. Delivery

- `deploy/update-api.sh`, a slimmer copy of Taabish's `update-backend.sh`. It fetches `main`, does nothing
  if already current, then hard-resets `~/portfolio-server`, runs `npm ci` and **the API's tests**, and
  restarts with `launchctl kickstart -k`. It then polls `127.0.0.1:4100/health` and puts the previous commit
  back if the server stays quiet.
- A LaunchAgent, `ca.manrajsingh.portfolio-update`, runs the installed copy every 15 minutes.
- **No self-hosted runner for now.** On a personal account a runner serves one repository, so this would
  be a second one. The timer covers it with up to 15 minutes' lag; a runner can come later.
- The site half is unchanged: `deploy-web.yml` publishes `web/dist` on every push to `main`.
- **Deploy order:** the API has to be live before the web build that turns the form on. Even out of order
  nothing breaks badly: the probe fails and the "email me" notice shows.

## 7. Work items

1. ✅ `api/`: Hono server, validation, limits, Gmail mailer, JSON logging; 57 Vitest tests including parity.
2. ✅ `web/`: transport swap, availability probe, offline notice, `formEnabled: true`, tests moved to a
   `fetch` stub, EmailJS removed. 634 tests, lint and build green.
3. ✅ `.github/workflows/deploy-web.yml`: `VITE_CONTACT_API_URL` in place of the EmailJS values; API typecheck
   and tests gate the deploy.
4. ✅ `deploy/`: `update-api.sh` (all three paths exercised against a scratch clone: deploy with rollback,
   skip-after-failure, docs-only fast-forward), both plists, `mac/install.sh`, `mac/README.md`.
5. Mac: ✅ `~/.config/portfolio/api.env` (SMTP values copied from Taabish's file, never printed); ✅ Funnel
   path; ✅ one real message sent through Funnel to Gmail (2026-11-30). ⏳ `deploy/mac/install.sh`, once
   this is on `main`.
6. ⏳ GitHub: set the `VITE_CONTACT_API_URL` repository Variable before the merge that turns the form on.
7. ✅ Docs: `API_CONTEXT.md` rewritten; `PROJECT_CONTEXT.md`, `INFRA_CONTEXT.md` and `WEB_APP_CONTEXT.md`
   updated where they described EmailJS or a Lambda.

## 8. Later: WhatsApp

The WhatsApp Cloud API (Meta) sends incoming messages to a **webhook**. The Mac behind Funnel can receive
one at, say, `/portfolio-api/whatsapp`, so it fits this design without new hosting. What it needs:

- A Meta business app, a phone number registered to it, and webhook verification.
- Outbound messages the business starts need pre-approved templates. Free-form replies are allowed for
  24 hours after the visitor's last message.

The simplest first step needs none of that: a `https://wa.me/<number>` link in the direct channels.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Mac asleep or offline | Probe + "email me" notice; the channels list sits beside the form anyway |
| Spam burns the shared Gmail quota | Per-client and global limits; no acknowledgement email; Origin check |
| The shared app password is revoked or rotated | Both sites fail to send. The startup log reports SMTP login failure; rotate both env files together |
| A change to the Funnel config breaks Taabish | Only `--set-path /portfolio-api` is ever touched; `/` is checked after each change |
| The updater resets a working copy | It only ever runs in `~/portfolio-server`, a checkout of its own |
| Mail lands in spam | Gmail-to-Gmail with Gmail's own DKIM. `npm -w api run mail:test`, then mark the first one "Not spam" if needed |
