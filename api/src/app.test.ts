import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_BODY_BYTES, createApp } from './app.ts'
import type { AppDeps } from './app.ts'
import { createLogger } from './log.ts'
import type { Mailer, OutgoingMessage } from './mail.ts'

const SITE = 'https://manrajsingh.ca'

const VALID = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Contract role',
  message: 'We are hiring a senior backend engineer and would like to talk.',
}

class FakeMailer implements Mailer {
  sent: OutgoingMessage[] = []
  failWith: unknown = null
  describe() {
    return 'fake'
  }
  async send(message: OutgoingMessage) {
    if (this.failWith) throw this.failWith
    this.sent.push(message)
  }
  async verify() {}
}

let mailer: FakeMailer
let lines: string[]
let clock: number

function app(overrides: Partial<AppDeps['config']['limits']> = {}) {
  return createApp({
    config: {
      corsOrigins: [SITE, 'https://www.manrajsingh.ca'],
      limits: { perClientPerHour: 5, perDay: 30, ...overrides },
    },
    mailer,
    log: createLogger((line) => lines.push(line)),
    now: () => clock,
  })
}

function post(
  target: ReturnType<typeof app>,
  body: unknown = VALID,
  headers: Record<string, string> = {},
) {
  return target.request('/contact', {
    method: 'POST',
    headers: {
      origin: SITE,
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.7',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

beforeEach(() => {
  mailer = new FakeMailer()
  lines = []
  clock = Date.UTC(2026, 10, 30, 12)
})

describe('GET /health', () => {
  it('answers ok, with CORS for the site', async () => {
    const res = await app().request('/health', { headers: { origin: SITE } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(res.headers.get('access-control-allow-origin')).toBe(SITE)
  })

  it('gives no CORS grant to another origin, so its pages cannot read the answer', async () => {
    const res = await app().request('/health', { headers: { origin: 'https://evil.example' } })
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('POST /contact preflight', () => {
  it('allows the site to send JSON', async () => {
    const res = await app().request('/contact', {
      method: 'OPTIONS',
      headers: {
        origin: SITE,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe(SITE)
    expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('content-type')
  })
})

describe('POST /contact', () => {
  it('sends one email with Reply-To set to the visitor', async () => {
    const res = await post(app())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })

    expect(mailer.sent).toHaveLength(1)
    const [message] = mailer.sent
    expect(message?.replyTo).toEqual({ name: VALID.name, address: VALID.email })
    expect(message?.subject).toBe(`Portfolio: ${VALID.subject}`)
    expect(message?.text).toContain(VALID.message)
    expect(message?.text).toContain(SITE)
  })

  it('trims what it sends', async () => {
    await post(app(), { ...VALID, name: `  ${VALID.name}  `, email: ` ${VALID.email} ` })
    expect(mailer.sent[0]?.replyTo).toEqual({ name: VALID.name, address: VALID.email })
  })

  it('keeps a newline in the subject out of the header', async () => {
    await post(app(), { ...VALID, subject: 'Hello\r\nBcc: someone@example.com' })
    expect(mailer.sent[0]?.subject).not.toMatch(/[\r\n]/)
  })

  it.each([
    ['no Origin', { origin: '' }],
    ['another Origin', { origin: 'https://evil.example' }],
  ])('refuses %s with 403 and sends nothing', async (_label, headers) => {
    const res = await post(app(), VALID, headers)
    expect(res.status).toBe(403)
    expect(mailer.sent).toHaveLength(0)
  })

  it('refuses a body that is not JSON with 415', async () => {
    const res = await post(app(), 'name=Ada', { 'content-type': 'application/x-www-form-urlencoded' })
    expect(res.status).toBe(415)
  })

  it('refuses malformed JSON with 400 and no field map', async () => {
    const res = await post(app(), '{"name":')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'bad_request' })
  })

  it('refuses an oversized body with 413', async () => {
    const res = await post(app(), { ...VALID, message: 'x'.repeat(MAX_BODY_BYTES) })
    expect(res.status).toBe(413)
    expect(mailer.sent).toHaveLength(0)
  })

  it('returns the form’s own sentences for invalid fields, and sends nothing', async () => {
    const res = await post(app(), { ...VALID, email: 'not-an-email', message: 'short' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      error: 'validation',
      fields: {
        email: 'Enter a valid email address.',
        message: 'Message must be at least 20 characters.',
      },
    })
    expect(mailer.sent).toHaveLength(0)
  })

  it('treats non-string fields as empty', async () => {
    const res = await post(app(), { ...VALID, name: 42, subject: ['a'] })
    const body = (await res.json()) as { fields: Record<string, string> }
    expect(body.fields).toEqual({ name: 'Name is required.', subject: 'Subject is required.' })
  })

  it('reports a Gmail failure as 502', async () => {
    mailer.failWith = Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 })
    const res = await post(app())
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'send_failed' })
    expect(lines.some((line) => line.includes('"code":"EAUTH"'))).toBe(true)
  })

  it('answers 404 as JSON for anything else', async () => {
    const res = await app().request('/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found' })
  })
})

describe('limits', () => {
  it('allows five messages per client per hour, then 429 with Retry-After', async () => {
    const target = app()
    for (let i = 0; i < 5; i += 1) {
      expect((await post(target)).status).toBe(200)
    }
    const res = await post(target)
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(mailer.sent).toHaveLength(5)
  })

  it('counts each client separately', async () => {
    const target = app({ perClientPerHour: 1 })
    expect((await post(target, VALID, { 'x-forwarded-for': '203.0.113.1' })).status).toBe(200)
    expect((await post(target, VALID, { 'x-forwarded-for': '203.0.113.1' })).status).toBe(429)
    expect((await post(target, VALID, { 'x-forwarded-for': '203.0.113.2' })).status).toBe(200)
  })

  it('lets a client send again once the hour has passed', async () => {
    const target = app({ perClientPerHour: 1 })
    expect((await post(target)).status).toBe(200)
    expect((await post(target)).status).toBe(429)
    clock += 60 * 60 * 1000
    expect((await post(target)).status).toBe(200)
  })

  it('caps everyone together per day, however many addresses are used', async () => {
    const target = app({ perDay: 3 })
    for (let i = 1; i <= 3; i += 1) {
      expect((await post(target, VALID, { 'x-forwarded-for': `198.51.100.${i}` })).status).toBe(200)
    }
    expect((await post(target, VALID, { 'x-forwarded-for': '198.51.100.99' })).status).toBe(429)
  })

  it('does not count a rejected message against the visitor', async () => {
    const target = app({ perClientPerHour: 1 })
    for (let i = 0; i < 3; i += 1) {
      expect((await post(target, { ...VALID, email: 'nope' })).status).toBe(400)
    }
    expect((await post(target)).status).toBe(200)
  })
})

describe('logs', () => {
  it('never contain the visitor’s name, address, subject, message or network address', async () => {
    const target = app({ perClientPerHour: 1 })
    await post(target)
    await post(target) // limited
    await post(target, { ...VALID, email: 'nope' }) // rejected
    mailer.failWith = new Error(`could not deliver to ${VALID.email}`)
    await post(target, VALID, { 'x-forwarded-for': '192.0.2.50' }) // failed

    expect(lines.length).toBeGreaterThan(0)
    const all = lines.join('\n')
    for (const secret of [VALID.name, VALID.email, VALID.subject, VALID.message, '203.0.113.7', '192.0.2.50']) {
      expect(all, secret).not.toContain(secret)
    }
  })

  it('writes one JSON line per request with path and status', async () => {
    await app().request('/health')
    const request = lines.map((line) => JSON.parse(line) as Record<string, unknown>).find((entry) => entry.event === 'request')
    expect(request).toMatchObject({ method: 'GET', path: '/health', status: 200 })
  })
})
