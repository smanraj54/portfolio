# API Context — `api/`

**What this is:** the reference for the backend workspace: what runs, where, what the contract with the
browser is, and the constraints any change here has to keep. Companions:
[`WEB_APP_CONTEXT.md`](./WEB_APP_CONTEXT.md) and [`INFRA_CONTEXT.md`](./INFRA_CONTEXT.md).

**Design and reasons:** [`CONTACT_HOME_SERVER_PLAN.md`](../DevelopmentPlans/CONTACT_HOME_SERVER_PLAN.md).
**Operating it:** [`deploy/mac/README.md`](../../deploy/mac/README.md).

**Last verified:** 2026-11-30, by running `npm -w api run typecheck`, `npm -w api test` (57 tests), the
server on Node 22 and 24, and one real message through Funnel to Gmail. On 2026-12-20 it moved from
Tailscale Funnel to the family relay; the path and the forwarded address were checked against a copy of
the Mac's Caddy routing.

> **History.** Until 2026-11-30 this workspace was empty and this document described a planned Lambda +
> SES backend behind a CloudFront `/api/*` behaviour. That was never built. The backend now runs on the
> MacBook, in the same way Taabish Memories does, and nothing in `infra/` serves it.

---

## 1. What it is

A small Node program that answers the contact form. It runs on the home MacBook and is reached through
the family relay (`~/workspace/family-relay`), under a path of Taabish Memories' address:

```
https://api.taabish.manrajsingh.ca/portfolio-api/…  ──relay1 ─ WireGuard ─ Caddy on the Mac strips the prefix──►  127.0.0.1:4100
```

The path comes from `paths: portfolio-api: 4100` on family `taabish` in family-relay's `families.yaml`.
Until 2026-12-20 Tailscale Funnel published it at `https://taabish-home.<tailnet>.ts.net/portfolio-api`.

```
api/
├── package.json        hono, @hono/node-server, nodemailer (+ two unused Bedrock clients, §6)
├── tsconfig.json       NodeNext, noEmit, allowImportingTsExtensions, erasableSyntaxOnly
├── .env.example        local dev settings; api/.env is gitignored
├── scripts/
│   └── mail-test.ts    one real message through the configured Gmail login
└── src/
    ├── server.ts       entry: config → mailer → app → listen; SIGTERM-graceful
    ├── app.ts          the two routes, CORS, Origin check, limits, request logging
    ├── validate.ts     server-side copy of the form's rules, same sentences
    ├── limits.ts       rolling-window limiter; client key from X-Forwarded-For
    ├── mail.ts         Gmail SMTP mailer, console mailer (dev), message composition
    ├── config.ts       environment → Config; MODE=server refuses to start half-configured
    ├── log.ts          one JSON line per event on stdout
    └── *.test.ts       Vitest: routes, limits, config, and parity with web/src/lib/contact.ts
```

**No build step.** Node 24 (and 22.18+) runs the TypeScript directly by stripping types. That is why the
`tsconfig` has `allowImportingTsExtensions` and `erasableSyntaxOnly`, and why every relative import ends in
`.ts`: Node resolves the file exactly as written. No enums, namespaces or parameter properties.

| Script | Does |
|---|---|
| `npm run dev:api` (root) | `node --watch --env-file-if-exists=.env src/server.ts`. With no SMTP login it prints messages instead of sending |
| `npm -w api test` | Vitest |
| `npm -w api run typecheck` / `build` | `tsc --noEmit` |
| `npm -w api run mail:test` | Sends one test message; load `api.env` first |
| `npm -w api start` | `node src/server.ts` |

## 2. Routes

| Route | Answer |
|---|---|
| `GET /health` | `200 {"ok":true}`. The form calls it on mount to choose between itself and the "email me" notice |
| `POST /contact` | JSON `{name, email, subject, message}` → one email to `CONTACT_TO`, Reply-To the visitor |
| anything else | `404 {"error":"not_found"}` |

`POST /contact` answers, in the order they are checked:

| Status | Body | Why |
|---|---|---|
| 413 | `too_large` | Body over 16 KB |
| 403 | `origin` | No `Origin`, or one not in `CORS_ORIGINS` |
| 415 | `unsupported_media_type` | Not `application/json` |
| 400 | `bad_request` | Unparseable JSON |
| 400 | `validation` + `fields` | The form's own sentences, from `validate.ts` |
| 429 | `rate_limited` + `Retry-After` | §3 |
| 502 | `send_failed` | Gmail refused or timed out (nodemailer gives up within ~15 s, inside the browser's 30 s) |
| 200 | `{"ok":true}` | Sent |

The browser maps these onto `ContactError` in `web/src/lib/contact.ts`: 400 with a field map → `validation`;
429 and every other status → `provider` with its own sentence; no answer → `network`.

Constraints from the client side that the server must keep:

- **Answer inside 30 s** (`SEND_TIMEOUT_MS`). After that the client says "cannot confirm", which is honest
  but ambiguous. The SMTP timeouts in `mail.ts` are set to stay well inside it.
- **Same validation, same words.** `parity.test.ts` imports the web module and runs both validators over the
  same cases. Change one, change both.

## 3. Abuse

The form has no client-side spam defence on purpose (`web/src/lib/contact.ts` explains why a honeypot or a
timer is worse than nothing). The defences are here, where a visitor cannot read them:

- **Origin check** on `POST /contact`. It stops other web pages from using their visitors' browsers to
  post. `curl` can forge it.
- **5 sent messages per client per rolling hour.** The client is the last `X-Forwarded-For` entry. The Mac's
  Caddy overwrites that header with the visitor's address, which the relay passes it by PROXY protocol
  (checked with a forged header), so it can be trusted here.
- **30 sent messages per rolling day in total.** It protects the Gmail account, which is shared with
  Taabish, from a spoofing botnet.
- **Only valid messages count.** A rejected one costs Gmail nothing.
- **Nothing is ever sent to the visitor's address**, so the form cannot be used to mail third parties.

The counters are in memory. A restart clears them, and a visitor cannot cause one.

## 4. Configuration

From `~/.config/portfolio/api.env` on the Mac (`chmod 600`, read by `node --env-file`, never in a plist),
or `api/.env` locally.

| Variable | Default | Notes |
|---|---|---|
| `MODE` | dev | `server` requires `SMTP_USER`, `SMTP_PASSWORD` and `CORS_ORIGINS`, or exits |
| `HOST` / `PORT` | `127.0.0.1` / `4100` | Loopback only; the relay, through Caddy, is the way in |
| `CORS_ORIGINS` | localhost:5173 pair (dev) | Comma-separated, trailing slashes dropped |
| `SMTP_USER` / `SMTP_PASSWORD` | — | Gmail + app password. **Shared with Taabish** (`manrajdocs54@gmail.com`) |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `465` | |
| `CONTACT_TO` | `SMTP_USER` | Live: `smanraj54@gmail.com`, the address the site shows |
| `CONTACT_PER_CLIENT_PER_HOUR` / `CONTACT_PER_DAY` | `5` / `30` | |

## 5. Logs

One JSON line per event on stdout, which goes to `~/Library/Logs/portfolio-api.log` on the Mac. Events:
`server.start`, `mail.ready` / `mail.login_failed`, `request` (method, path, status, ms),
`contact.sent` (message length only), `contact.rejected` (reason, field names), `contact.limited` (scope),
`contact.send_failed` (SMTP error code). **Never** a visitor's name, address, subject, message or IP. A
test asserts that.

The dev console mailer prints the whole message. It runs only without an SMTP login, which server mode
refuses.

## 6. Known gaps

- **One machine.** Lid closed, Wi-Fi gone or the relay down, and there is no form; the site shows an
  "email me" link.
- **Delivery lags by up to 15 minutes** and only runs while the Mac is awake. There is no GitHub runner.
- **The app password is shared with Taabish.** Revoking it breaks both sites' mail.
- **The two Bedrock clients in `package.json` are unused.** They were scaffolded for the planned RAG chat
  (`PROJECT_CONTEXT.md` §7). Where that runs is undecided.
- **The address says "taabish".** It is Taabish Memories' relay address; this API is a path on it.
- **WhatsApp** is planned, not built. See the plan's §8.
