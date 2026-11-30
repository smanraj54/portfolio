/**
 * One JSON line per event on stdout. launchd sends stdout to
 * ~/Library/Logs/portfolio-api.log.
 *
 * What a line may hold: an event name, an outcome, a status, a duration, an
 * error code. What it must never hold: a visitor's name, email address, subject,
 * message or network address. `app.test.ts` asserts that.
 */

export type LogFields = Record<string, string | number | boolean | null | undefined>

export interface Logger {
  info(event: string, fields?: LogFields): void
  warn(event: string, fields?: LogFields): void
  error(event: string, fields?: LogFields): void
}

type Level = 'info' | 'warn' | 'error'

export function createLogger(
  write: (line: string) => void = (line) => {
    process.stdout.write(`${line}\n`)
  },
): Logger {
  const emit = (level: Level, event: string, fields: LogFields = {}) => {
    write(JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }))
  }
  return {
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
  }
}
