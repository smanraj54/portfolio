import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactInput } from './contact'
import {
  CONTACT_FIELD_ORDER,
  FIELD_LABELS,
  FIELD_LIMITS,
  HEALTH_TIMEOUT_MS,
  SEND_TIMEOUT_MS,
  checkContactAvailable,
  sendMessage,
  validateContactInput,
  validateField,
} from './contact'

const VALID: ContactInput = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Contract role',
  message: 'We are hiring a senior backend engineer and would like to talk.',
}

/**
 * The seam is `fetch` itself. A stub can express every answer the home server
 * gives — and the one it cannot give, a hang, as a promise that never settles.
 */
const fetchMock = vi.fn<typeof fetch>()

/** With a trailing slash, which the transport must not double. */
const BASE = 'https://home.test/portfolio-api/'

/** The server address present and the fake transport off, i.e. the real code path. */
function configure(): void {
  vi.stubEnv('VITE_CONTACT_FAKE', '')
  vi.stubEnv('VITE_CONTACT_API_URL', BASE)
}

function reply(status: number, body: unknown = status < 300 ? { ok: true } : {}): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': typeof body === 'string' ? 'text/html' : 'application/json' },
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('validateField', () => {
  it('accepts a good value', () => {
    expect(validateField('name', 'Ada Lovelace')).toBeUndefined()
    expect(validateField('email', 'ada@example.com')).toBeUndefined()
  })

  it('reports required before length, so an empty field reads naturally', () => {
    expect(validateField('name', '')).toBe('Name is required.')
    expect(validateField('message', '   ')).toBe('Message is required.')
  })

  it('trims before measuring', () => {
    // "  a  " is 5 characters but 1 of content.
    expect(validateField('name', '  a  ')).toMatch(/at least 2 characters/)
  })

  it('enforces each minimum', () => {
    expect(validateField('name', 'A')).toMatch(/at least 2/)
    expect(validateField('subject', 'Hi')).toMatch(/at least 3/)
    expect(validateField('message', 'too short')).toMatch(/at least 20/)
  })

  it('enforces each maximum', () => {
    for (const field of ['name', 'subject', 'message'] as const) {
      const over = 'x'.repeat(FIELD_LIMITS[field].max + 1)
      expect(validateField(field, over)).toMatch(/characters or fewer/)
    }
  })

  it('accepts a value exactly at the boundary', () => {
    expect(validateField('name', 'x'.repeat(FIELD_LIMITS.name.max))).toBeUndefined()
    expect(validateField('name', 'x'.repeat(FIELD_LIMITS.name.min))).toBeUndefined()
  })

  it('names the field in every message, so aria-describedby reads sensibly', () => {
    expect(validateField('subject', '')).toContain('Subject')
    expect(validateField('email', '')).toContain('Email')
  })

  describe('email shape', () => {
    it('rejects obvious typos', () => {
      for (const bad of [
        'adalovelace',
        'ada@example',
        '@example.com',
        'ada @example.com',
        'ada@exa mple.com',
        'ada@@example.com',
        'ada@example.c',
      ]) {
        expect(validateField('email', bad), bad).toBe('Enter a valid email address.')
      }
    })

    it('reports length before shape, so "ada" gets the more useful message', () => {
      expect(validateField('email', 'ada')).toMatch(/at least 5 characters/)
    })

    it('accepts addresses a stricter pattern would wrongly reject', () => {
      for (const good of [
        'ada+portfolio@example.com',
        'ada.lovelace@sub.example.co.uk',
        "o'hara@example.io",
        'ada@example.engineering',
        'a_b-c@example.dev',
      ]) {
        expect(validateField('email', good), good).toBeUndefined()
      }
    })
  })
})

describe('FIELD_LABELS and CONTACT_FIELD_ORDER', () => {
  it('names every field exactly once, in DOM order', () => {
    // A field added to ContactInput but forgotten here would never be validated
    // by validateContactInput and would never be a focus target on rejection.
    expect([...CONTACT_FIELD_ORDER].sort()).toEqual(Object.keys(FIELD_LABELS).sort())
    expect(CONTACT_FIELD_ORDER).toEqual(['name', 'email', 'subject', 'message'])
  })

  it('supplies the words validateField puts in its messages', () => {
    // The form renders FIELD_LABELS as its visible <label>s. If these drifted
    // apart, an error would name a field the visitor cannot see (WCAG 3.3.1).
    for (const field of CONTACT_FIELD_ORDER) {
      expect(validateField(field, ''), field).toContain(FIELD_LABELS[field])
    }
  })
})

describe('validateContactInput', () => {
  it('returns an empty object for a submittable form', () => {
    expect(validateContactInput(VALID)).toEqual({})
  })

  it('keys the result in DOM order, so "the first invalid field" is meaningful', () => {
    const errors = validateContactInput({ name: '', email: '', subject: '', message: '' })
    expect(Object.keys(errors)).toEqual([...CONTACT_FIELD_ORDER])
  })

  it('reports every bad field at once rather than one at a time', () => {
    const errors = validateContactInput({
      name: '',
      email: 'nope',
      subject: '',
      message: '',
    })
    expect(Object.keys(errors).sort()).toEqual(['email', 'message', 'name', 'subject'])
  })

  it('omits fields that are fine', () => {
    const errors = validateContactInput({ ...VALID, email: 'nope' })
    expect(Object.keys(errors)).toEqual(['email'])
  })
})

describe('sendMessage', () => {
  it('validates before doing any I/O', async () => {
    configure()
    const result = await sendMessage({ ...VALID, email: 'not-an-email' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.kind).toBe('validation')
    if (result.error.kind !== 'validation') return
    expect(result.error.fields.email).toBe('Enter a valid email address.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('resolves without sending mail when VITE_CONTACT_FAKE is on', async () => {
    vi.stubEnv('VITE_CONTACT_FAKE', 'true')
    vi.useFakeTimers()

    const pending = sendMessage(VALID)
    await vi.runAllTimersAsync()
    const result = await pending

    expect(result.ok).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('simulates a server failure for a message starting with "fail"', async () => {
    vi.stubEnv('VITE_CONTACT_FAKE', 'true')
    vi.useFakeTimers()

    const pending = sendMessage({
      ...VALID,
      message: 'Fail this one please, I am testing the error path.',
    })
    await vi.runAllTimersAsync()
    const result = await pending

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.kind).toBe('provider')
    vi.useRealTimers()
  })

  it('reports `unconfigured` rather than throwing when the server address is absent', async () => {
    vi.stubEnv('VITE_CONTACT_FAKE', '')
    vi.stubEnv('VITE_CONTACT_API_URL', '')

    const result = await sendMessage(VALID)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.kind).toBe('unconfigured')
    if (result.error.kind !== 'unconfigured') return
    // The message has to give the visitor somewhere else to go.
    expect(result.error.message).toMatch(/email me directly/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('points at the direct channels without pointing sideways', async () => {
    // The two contact articles are only side by side from `lg` up, so "beside
    // this form" is false at every phone width and says nothing in linear order.
    vi.stubEnv('VITE_CONTACT_FAKE', '')
    vi.stubEnv('VITE_CONTACT_API_URL', '')

    const result = await sendMessage(VALID)
    expect(result.ok).toBe(false)
    if (result.ok) return
    if (result.error.kind !== 'unconfigured') return
    expect(result.error.message).not.toMatch(/beside|next to|above|below|left|right/i)
  })

  it('posts the trimmed message as JSON to /contact', async () => {
    configure()
    fetchMock.mockResolvedValue(reply(200))

    const result = await sendMessage({ ...VALID, name: '  Ada Lovelace  ' })

    expect(result.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('https://home.test/portfolio-api/contact')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json')
    expect(JSON.parse(String(init?.body))).toEqual(VALID)
  })

  describe('timeout', () => {
    it('gives up after SEND_TIMEOUT_MS rather than staying busy forever', async () => {
      configure()
      // Neither resolves nor rejects: the hang the timeout exists for. Without
      // it the form stays `busy` and `readOnly` until the page is reloaded.
      fetchMock.mockReturnValue(new Promise(() => {}))
      vi.useFakeTimers()

      let settled = false
      const pending = sendMessage(VALID).then((result) => {
        settled = true
        return result
      })

      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS - 1)
      expect(settled).toBe(false)

      await vi.advanceTimersByTimeAsync(1)
      const result = await pending

      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error.kind).toBe('network')
      vi.useRealTimers()
    })

    it('never claims the timed-out message failed, because it may still arrive', async () => {
      configure()
      fetchMock.mockReturnValue(new Promise(() => {}))
      vi.useFakeTimers()

      const pending = sendMessage(VALID)
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS)
      const result = await pending

      expect(result.ok).toBe(false)
      if (result.ok) return
      if (result.error.kind !== 'network') return
      // Telling someone their message failed when it did not is how a duplicate
      // gets sent; the sentence may only report the missing confirmation.
      expect(result.error.message).not.toMatch(/failed|was not sent|did not send/i)
      expect(result.error.message).toMatch(/may still/i)
      expect(result.error.message).toMatch(/email me directly/i)
      vi.useRealTimers()
    })

    it('leaves no timer pending once the send resolves', async () => {
      configure()
      fetchMock.mockResolvedValue(reply(200))
      vi.useFakeTimers()

      const result = await sendMessage(VALID)

      expect(result.ok).toBe(true)
      // A 30-second timer left armed behind every successful send would hold the
      // event loop open, which is the bug `finally { clearTimeout }` prevents.
      expect(vi.getTimerCount()).toBe(0)
      vi.useRealTimers()
    })
  })

  describe('server answers', () => {
    it("hands the server's own field sentences back as `validation`", async () => {
      configure()
      fetchMock.mockResolvedValue(
        reply(400, { error: 'validation', fields: { email: 'Enter a valid email address.' } }),
      )

      const result = await sendMessage(VALID)
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toEqual({
        kind: 'validation',
        fields: { email: 'Enter a valid email address.' },
      })
    })

    it('treats a 400 without a usable field map as `provider`', async () => {
      configure()
      for (const body of [{ error: 'bad_request' }, { error: 'validation', fields: { phone: 'x' } }]) {
        fetchMock.mockResolvedValueOnce(reply(400, body))
        const result = await sendMessage(VALID)
        expect(result.ok, JSON.stringify(body)).toBe(false)
        if (result.ok) return
        expect(result.error.kind, JSON.stringify(body)).toBe('provider')
      }
    })

    it('says so plainly when the rate limit refused the message', async () => {
      configure()
      fetchMock.mockResolvedValue(reply(429, { error: 'rate_limited' }))

      const result = await sendMessage(VALID)
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error.kind).toBe('provider')
      if (result.error.kind !== 'provider') return
      expect(result.error.message).toMatch(/too many messages/i)
      expect(result.error.message).toMatch(/email me directly/i)
    })

    it('quotes the status for any other refusal, JSON or not', async () => {
      configure()
      // 502 as JSON is the server's "Gmail refused"; 502 as HTML is the relay's
      // "nothing is listening on that port".
      for (const response of [reply(502, { error: 'send_failed' }), reply(502, '<html>Bad Gateway</html>')]) {
        fetchMock.mockResolvedValueOnce(response)
        const result = await sendMessage(VALID)
        expect(result.ok).toBe(false)
        if (result.ok) return
        expect(result.error.kind).toBe('provider')
        if (result.error.kind !== 'provider') return
        expect(result.error.message).toContain('502')
        expect(result.error.message).toMatch(/email me directly/i)
      }
    })

    it('reports a request that never left the browser as `network`', async () => {
      configure()
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

      const result = await sendMessage(VALID)
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error.kind).toBe('network')
    })
  })
})

describe('checkContactAvailable', () => {
  it('answers `online` without asking when VITE_CONTACT_FAKE is on', async () => {
    vi.stubEnv('VITE_CONTACT_FAKE', 'true')
    expect(await checkContactAvailable()).toBe('online')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers `unconfigured` without asking when there is no server address', async () => {
    vi.stubEnv('VITE_CONTACT_FAKE', '')
    vi.stubEnv('VITE_CONTACT_API_URL', '')
    expect(await checkContactAvailable()).toBe('unconfigured')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks /health and answers `online` when it says ok', async () => {
    configure()
    fetchMock.mockResolvedValue(reply(200))
    expect(await checkContactAvailable()).toBe('online')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://home.test/portfolio-api/health')
  })

  it.each([
    ['a 502 from the relay (nothing listening)', () => fetchMock.mockResolvedValue(reply(502, 'Bad Gateway'))],
    ['a failed request (Mac asleep, CORS refused)', () => fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))],
  ])('answers `offline` for %s', async (_label, arrange) => {
    configure()
    arrange()
    expect(await checkContactAvailable()).toBe('offline')
  })

  it('gives up after HEALTH_TIMEOUT_MS and leaves no timer behind', async () => {
    configure()
    // Settles only when aborted, as a real fetch does.
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )
    vi.useFakeTimers()

    let answer: string | undefined
    const pending = checkContactAvailable().then((result) => {
      answer = result
    })
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS - 1)
    expect(answer).toBeUndefined()

    await vi.advanceTimersByTimeAsync(1)
    await pending
    expect(answer).toBe('offline')
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })
})
