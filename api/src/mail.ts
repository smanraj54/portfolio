/**
 * Sending a contact message to the owner's Gmail.
 *
 * Gmail SMTP with an app password, the same account and password Taabish
 * Memories uses, so there is no new service. The message goes to CONTACT_TO
 * with Reply-To set to the visitor, so pressing Reply in Gmail answers them.
 * Nothing is ever sent to the visitor's address.
 */
import { createTransport } from 'nodemailer'
import type { MailConfig } from './config.ts'
import type { Logger } from './log.ts'
import type { ContactInput } from './validate.ts'

export interface OutgoingMessage {
  replyTo: { name: string; address: string }
  subject: string
  text: string
}

export interface Mailer {
  /** For the startup log. Never includes the password. */
  describe(): string
  send(message: OutgoingMessage): Promise<void>
  /** Proves the login works, for the startup check and `npm -w api run mail:test`. */
  verify(): Promise<void>
}

/** Strips anything that could end a header line and start another. */
export function headerSafe(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').trim()
}

/**
 * The email the owner receives. Plain text only: there is no HTML to escape,
 * so there is nothing a visitor can inject into it.
 *
 * `site` is the page the message came from (the request's verified Origin), so
 * a test sent from local dev is recognisable at a glance.
 */
export function composeContactEmail(input: ContactInput, site: string): OutgoingMessage {
  const name = headerSafe(input.name)
  const email = headerSafe(input.email)
  return {
    replyTo: { name, address: email },
    subject: `Portfolio: ${headerSafe(input.subject)}`,
    text: [
      `${name} <${email}> wrote through the contact form on ${site}.`,
      '',
      `Subject: ${headerSafe(input.subject)}`,
      '',
      input.message,
      '',
      '-- ',
      `Reply to this email to answer ${name} directly.`,
      '',
    ].join('\n'),
  }
}

export class SmtpMailer implements Mailer {
  readonly #settings: MailConfig
  readonly #transport: ReturnType<typeof createTransport>

  constructor(settings: MailConfig) {
    this.#settings = settings
    this.#transport = createTransport({
      host: settings.host,
      port: settings.port,
      // 465 is TLS from the first byte; 587 upgrades with STARTTLS.
      secure: settings.port === 465,
      auth: { user: settings.user, pass: settings.password },
      // Inside the browser's 30-second ceiling, so a stalled Gmail ends in a
      // definite 502 the form can report, rather than in the form giving up.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    })
  }

  describe(): string {
    return `${this.#settings.host}:${this.#settings.port} as ${this.#settings.user}`
  }

  async send(message: OutgoingMessage): Promise<void> {
    await this.#transport.sendMail({
      from: this.#settings.from,
      to: this.#settings.to,
      replyTo: message.replyTo,
      subject: message.subject,
      text: message.text,
    })
  }

  async verify(): Promise<void> {
    await this.#transport.verify()
  }
}

/**
 * Dev's mailer, used only when there is no SMTP login: prints what would have
 * been sent. Server mode refuses to start without a login, so the message text
 * this prints can never reach the live log.
 */
export class ConsoleMailer implements Mailer {
  readonly #log: Logger

  constructor(log: Logger) {
    this.#log = log
  }

  describe(): string {
    return 'console (no SMTP login; messages are printed, not sent)'
  }

  async send(message: OutgoingMessage): Promise<void> {
    this.#log.info('mail.printed', { subject: message.subject, text: message.text })
  }

  async verify(): Promise<void> {}
}
