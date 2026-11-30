/**
 * Server-side validation of a contact message.
 *
 * The same rules, and the same sentences, as `web/src/lib/contact.ts`. The
 * form's check is a courtesy to the visitor; this one is the boundary, because
 * the endpoint can be reached without the form. `parity.test.ts` runs both
 * validators over the same inputs and fails if they ever disagree, so a 400
 * from here always names a problem the form would have named too.
 *
 * Copied rather than imported: the web file assumes Vite (`import.meta.env`,
 * extensionless imports) and the server runs on plain Node.
 */

export interface ContactInput {
  name: string
  email: string
  subject: string
  message: string
}

export type ContactField = keyof ContactInput

export type FieldErrors = Partial<Record<ContactField, string>>

export const FIELD_LIMITS = {
  name: { min: 2, max: 80 },
  email: { min: 5, max: 254 },
  subject: { min: 3, max: 120 },
  message: { min: 20, max: 2000 },
} as const

export const FIELD_LABELS: Record<ContactField, string> = {
  name: 'Name',
  email: 'Email',
  subject: 'Subject',
  message: 'Message',
}

export const CONTACT_FIELD_ORDER: readonly ContactField[] = [
  'name',
  'email',
  'subject',
  'message',
]

/** Deliberately permissive, exactly as the form's pattern is. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateField(field: ContactField, value: string): string | undefined {
  const trimmed = value.trim()
  const limits = FIELD_LIMITS[field]

  if (trimmed.length === 0) return `${FIELD_LABELS[field]} is required.`
  if (trimmed.length < limits.min) {
    return `${FIELD_LABELS[field]} must be at least ${limits.min} characters.`
  }
  if (trimmed.length > limits.max) {
    return `${FIELD_LABELS[field]} must be ${limits.max} characters or fewer.`
  }
  if (field === 'email' && !EMAIL.test(trimmed)) return 'Enter a valid email address.'
  return undefined
}

export type ParseResult =
  | { ok: true; value: ContactInput }
  | { ok: false; fields: FieldErrors }

/**
 * Turns an untrusted JSON body into a trimmed message, or per-field errors.
 *
 * Anything that is not a string — a missing key, a number, an array — is
 * treated as an empty field, so it gets the same "is required" sentence the
 * form would show rather than a different kind of error. Unknown keys are
 * ignored.
 */
export function parseContact(body: unknown): ParseResult {
  const source = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  const raw = {} as ContactInput
  for (const field of CONTACT_FIELD_ORDER) {
    const value = source[field]
    raw[field] = typeof value === 'string' ? value : ''
  }

  const fields: FieldErrors = {}
  for (const field of CONTACT_FIELD_ORDER) {
    const message = validateField(field, raw[field])
    if (message) fields[field] = message
  }
  if (Object.keys(fields).length > 0) return { ok: false, fields }

  return {
    ok: true,
    value: {
      name: raw.name.trim(),
      email: raw.email.trim(),
      subject: raw.subject.trim(),
      message: raw.message.trim(),
    },
  }
}
