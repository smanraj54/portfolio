/**
 * Sends one test message through the real Gmail login, to CONTACT_TO.
 *
 * The one check nothing else performs until a visitor is waiting on it:
 *
 *   set -a && . ~/.config/portfolio/api.env && set +a && npm -w api run mail:test
 *
 * Then check that the message arrived AND that it did not land in spam. Mark
 * the first one "Not spam" if it did.
 */
import { loadConfig } from '../src/config.ts'
import { SmtpMailer, composeContactEmail } from '../src/mail.ts'

const config = loadConfig()
if (!config.mail) {
  console.error('No SMTP_USER / SMTP_PASSWORD in the environment. Load the env file first.')
  process.exit(1)
}

const mailer = new SmtpMailer(config.mail)
console.log(`Logging in to ${mailer.describe()} …`)
await mailer.verify()

await mailer.send(
  composeContactEmail(
    {
      name: 'Portfolio mail test',
      email: config.mail.user,
      subject: 'Test message from npm run mail:test',
      message: 'If this arrived, the contact form on the home server can send mail.',
    },
    'the mail:test script',
  ),
)
console.log(`Sent to ${config.mail.to}. Check that inbox, including Spam.`)
