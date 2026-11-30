/**
 * Everything the server reads from its environment, checked once at startup.
 *
 * On the Mac the values live in ~/.config/portfolio/api.env (chmod 600), which
 * Node reads itself through `--env-file`, so the launchd plist holds no secret.
 * Locally, `api/.env` (gitignored) does the same job.
 *
 * MODE=server is the live machine: it refuses to start without a Gmail login
 * and an explicit origin list, because a server that silently printed messages
 * to a log, or accepted posts from any page, would look healthy and not be.
 */

export interface MailConfig {
  host: string
  port: number
  user: string
  password: string
  /** The From header. Gmail rewrites any other address to `user`, so it is always `user`. */
  from: string
  /** Who receives contact messages. */
  to: string
}

export interface Config {
  mode: 'server' | 'dev'
  host: string
  port: number
  corsOrigins: readonly string[]
  /** Null only in dev with no SMTP login: messages are printed instead of sent. */
  mail: MailConfig | null
  limits: {
    /** Sent messages per client address per rolling hour. */
    perClientPerHour: number
    /** Sent messages per rolling 24 hours, all clients together. */
    perDay: number
  }
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']

type Env = Record<string, string | undefined>

function positiveInt(env: Env, key: string, fallback: number): number {
  const raw = env[key]?.trim()
  if (!raw) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1) {
    throw new ConfigError(`${key} must be a positive whole number, got "${raw}"`)
  }
  return value
}

function list(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => item.length > 0)
}

export function loadConfig(env: Env = process.env): Config {
  const mode = env.MODE === 'server' ? 'server' : 'dev'
  const missing: string[] = []

  const corsOrigins = list(env.CORS_ORIGINS)
  if (mode === 'server' && corsOrigins.length === 0) missing.push('CORS_ORIGINS')

  const user = env.SMTP_USER?.trim() ?? ''
  const password = env.SMTP_PASSWORD?.trim() ?? ''
  if (mode === 'server') {
    if (!user) missing.push('SMTP_USER')
    if (!password) missing.push('SMTP_PASSWORD')
  }

  if (missing.length > 0) {
    throw new ConfigError(`MODE=server needs ${missing.join(', ')}`)
  }

  const mail: MailConfig | null =
    user && password
      ? {
          host: env.SMTP_HOST?.trim() || 'smtp.gmail.com',
          port: positiveInt(env, 'SMTP_PORT', 465),
          user,
          password,
          from: `Portfolio contact form <${user}>`,
          to: env.CONTACT_TO?.trim() || user,
        }
      : null

  return {
    mode,
    host: env.HOST?.trim() || '127.0.0.1',
    port: positiveInt(env, 'PORT', 4100),
    corsOrigins: corsOrigins.length > 0 ? corsOrigins : DEV_ORIGINS,
    mail,
    limits: {
      perClientPerHour: positiveInt(env, 'CONTACT_PER_CLIENT_PER_HOUR', 5),
      perDay: positiveInt(env, 'CONTACT_PER_DAY', 30),
    },
  }
}
