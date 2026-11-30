/**
 * The server and the form must agree on what a valid message is, sentence for
 * sentence. If they drifted, the form would accept something the server
 * refuses (a confusing late error) or the server would accept something the
 * form promised to refuse.
 *
 * The web module is imported by a path built at runtime, so `tsc` does not
 * follow it into a workspace whose files assume Vite's types. Vitest still
 * transforms it.
 */
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as api from './validate.ts'

interface WebContact {
  FIELD_LIMITS: unknown
  FIELD_LABELS: unknown
  CONTACT_FIELD_ORDER: unknown
  validateContactInput(input: api.ContactInput): api.FieldErrors
}

const WEB_CONTACT = fileURLToPath(new URL('../../web/src/lib/contact.ts', import.meta.url))
const web = (await import(/* @vite-ignore */ WEB_CONTACT)) as WebContact

const VALID: api.ContactInput = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Contract role',
  message: 'We are hiring a senior backend engineer and would like to talk.',
}

const CASES: Partial<api.ContactInput>[] = [
  {},
  { name: '', email: '', subject: '', message: '' },
  { name: '   ', message: '\n\t ' },
  { name: 'A', subject: 'Hi', message: 'too short' },
  { name: '  a  ' },
  { name: 'x'.repeat(80), subject: 'x'.repeat(120), message: 'x'.repeat(2000) },
  { name: 'x'.repeat(81), subject: 'x'.repeat(121), message: 'x'.repeat(2001) },
  { email: 'x'.repeat(250) + '@a.io' },
  ...[
    'adalovelace',
    'ada@example',
    '@example.com',
    'ada @example.com',
    'ada@exa mple.com',
    'ada@@example.com',
    'ada@example.c',
    'ada',
    'ada+portfolio@example.com',
    'ada.lovelace@sub.example.co.uk',
    "o'hara@example.io",
    'ada@example.engineering',
    'a_b-c@example.dev',
    '  ada@example.com  ',
  ].map((email) => ({ email })),
]

describe('validation parity with web/src/lib/contact.ts', () => {
  it('has the same limits, labels and field order', () => {
    expect(api.FIELD_LIMITS).toEqual(web.FIELD_LIMITS)
    expect(api.FIELD_LABELS).toEqual(web.FIELD_LABELS)
    expect(api.CONTACT_FIELD_ORDER).toEqual(web.CONTACT_FIELD_ORDER)
  })

  it.each(CASES.map((overrides, index) => [index, overrides] as const))(
    'case %i gets the same verdict and sentences',
    (_index, overrides) => {
      const input = { ...VALID, ...overrides }
      const fromWeb = web.validateContactInput(input)
      const fromApi = api.parseContact(input)
      if (fromApi.ok) {
        expect(fromWeb).toEqual({})
      } else {
        expect(fromApi.fields).toEqual(fromWeb)
      }
    },
  )
})
