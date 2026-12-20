/**
 * The HTTP surface: `GET /health` and `POST /contact`.
 *
 * The family relay's Caddy mounts this at https://api.taabish.manrajsingh.ca/portfolio-api
 * and strips that prefix before forwarding, so the routes here are the bare
 * paths. See docs/DevelopmentPlans/CONTACT_HOME_SERVER_PLAN.md §3 for the
 * response table the frontend maps onto its ContactError union.
 */
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import type { Config } from './config.ts'
import { WindowLimiter, clientKey } from './limits.ts'
import type { Logger } from './log.ts'
import { composeContactEmail } from './mail.ts'
import type { Mailer } from './mail.ts'
import { parseContact } from './validate.ts'

export interface AppDeps {
  config: Pick<Config, 'corsOrigins' | 'limits'>
  mailer: Mailer
  log: Logger
  /** Injectable clock, so the limit windows can be tested without waiting. */
  now?: () => number
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** A message is at most ~2.5 KB of text; anything near this is not one. */
export const MAX_BODY_BYTES = 16 * 1024

/** The one bucket every client shares for the daily ceiling. */
const EVERYONE = 'everyone'

export function createApp({ config, mailer, log, now = Date.now }: AppDeps): Hono {
  const app = new Hono()
  const allowed = new Set(config.corsOrigins)
  const perClient = new WindowLimiter(config.limits.perClientPerHour, HOUR_MS)
  const perDay = new WindowLimiter(config.limits.perDay, DAY_MS)

  // One line per request. Path and status only: no query string, no address.
  app.use('*', async (c, next) => {
    const started = performance.now()
    await next()
    log.info('request', {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - started),
    })
  })

  app.use(
    '*',
    cors({
      origin: [...allowed],
      allowMethods: ['GET', 'POST'],
      allowHeaders: ['Content-Type'],
      // Saves the preflight round-trip through the relay on a retry.
      maxAge: 600,
    }),
  )

  app.get('/health', (c) => c.json({ ok: true }))

  app.post(
    '/contact',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json({ error: 'too_large' }, 413),
    }),
    async (c) => {
      // CORS only stops a browser reading the answer; the POST would still have
      // been delivered. Refusing it here is what stops another web page from
      // using its visitors' browsers to post. curl can forge this header, which
      // is what the limits below are for.
      const origin = c.req.header('origin')
      if (!origin || !allowed.has(origin)) {
        log.warn('contact.rejected', { reason: 'origin' })
        return c.json({ error: 'origin' }, 403)
      }

      if (!c.req.header('content-type')?.toLowerCase().startsWith('application/json')) {
        return c.json({ error: 'unsupported_media_type' }, 415)
      }

      let body: unknown
      try {
        body = await c.req.json()
      } catch {
        return c.json({ error: 'bad_request' }, 400)
      }

      const parsed = parseContact(body)
      if (!parsed.ok) {
        log.info('contact.rejected', { reason: 'validation', fields: Object.keys(parsed.fields).join(',') })
        return c.json({ error: 'validation', fields: parsed.fields }, 400)
      }

      // Only a message that would actually be sent counts. A rejected one costs
      // Gmail nothing, so it costs the visitor nothing either.
      const at = now()
      const client = clientKey(c.req.header('x-forwarded-for'))
      const waitClient = perClient.retryAfter(client, at)
      const waitAll = perDay.retryAfter(EVERYONE, at)
      if (waitClient > 0 || waitAll > 0) {
        log.warn('contact.limited', { scope: waitAll > 0 ? 'everyone' : 'client' })
        c.header('Retry-After', String(Math.max(waitClient, waitAll)))
        return c.json({ error: 'rate_limited' }, 429)
      }
      // Counted before the send, so a Gmail failure still uses up an attempt:
      // a retry loop against a failing upstream must run out too.
      perClient.record(client, at)
      perDay.record(EVERYONE, at)

      try {
        await mailer.send(composeContactEmail(parsed.value, origin))
      } catch (cause) {
        const code = (cause as { code?: unknown } | null)?.code
        const responseCode = (cause as { responseCode?: unknown } | null)?.responseCode
        log.error('contact.send_failed', {
          code: typeof code === 'string' ? code : null,
          responseCode: typeof responseCode === 'number' ? responseCode : null,
        })
        return c.json({ error: 'send_failed' }, 502)
      }

      log.info('contact.sent', { chars: parsed.value.message.length })
      return c.json({ ok: true })
    },
  )

  app.notFound((c) => c.json({ error: 'not_found' }, 404))

  app.onError((err, c) => {
    log.error('unhandled', { name: err.name })
    return c.json({ error: 'internal' }, 500)
  })

  return app
}
