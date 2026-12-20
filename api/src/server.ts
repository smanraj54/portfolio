/**
 * Entry point. On the Mac, launchd runs:
 *
 *   caffeinate -i node --env-file=~/.config/portfolio/api.env \
 *     ~/portfolio-server/api/src/server.ts
 *
 * Node 24 strips the types itself; there is no build step. It binds loopback
 * only: the family relay, through Caddy on this Mac, is the one way in from the
 * internet.
 */
import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { ConfigError, loadConfig } from './config.ts'
import type { Config } from './config.ts'
import { createLogger } from './log.ts'
import { ConsoleMailer, SmtpMailer } from './mail.ts'

const log = createLogger()

let config: Config
try {
  config = loadConfig()
} catch (cause) {
  if (!(cause instanceof ConfigError)) throw cause
  log.error('config.invalid', { message: cause.message })
  process.exit(1)
}

const mailer = config.mail ? new SmtpMailer(config.mail) : new ConsoleMailer(log)
const app = createApp({ config, mailer, log })

const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  log.info('server.start', {
    mode: config.mode,
    address: `${info.address}:${info.port}`,
    origins: config.corsOrigins.join(','),
    mail: mailer.describe(),
    perClientPerHour: config.limits.perClientPerHour,
    perDay: config.limits.perDay,
  })
})

// A failed login is logged, not fatal: the Mac may have woken without Wi-Fi,
// and launchd's KeepAlive would otherwise restart-loop it. /health still
// answers so the deploy check can tell "process up" from "mail broken" in the log.
mailer
  .verify()
  .then(() => log.info('mail.ready'))
  .catch((cause: unknown) => {
    const code = (cause as { code?: unknown } | null)?.code
    log.error('mail.login_failed', { code: typeof code === 'string' ? code : null })
  })

function shutdown(signal: string): void {
  log.info('server.stop', { signal })
  server.close(() => process.exit(0))
  // A keep-alive connection must not hold a restart open.
  setTimeout(() => process.exit(0), 5_000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
