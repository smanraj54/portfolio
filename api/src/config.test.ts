import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from './config.ts'

const SERVER = {
  MODE: 'server',
  CORS_ORIGINS: 'https://manrajsingh.ca, https://www.manrajsingh.ca/',
  SMTP_USER: 'sender@gmail.com',
  SMTP_PASSWORD: 'abcdabcdabcdabcd',
  CONTACT_TO: 'owner@gmail.com',
}

describe('loadConfig', () => {
  it('reads the live machine’s settings', () => {
    const config = loadConfig(SERVER)
    expect(config.mode).toBe('server')
    expect(config.host).toBe('127.0.0.1')
    expect(config.port).toBe(4100)
    // Trailing slashes dropped: a browser's Origin header never has one.
    expect(config.corsOrigins).toEqual(['https://manrajsingh.ca', 'https://www.manrajsingh.ca'])
    expect(config.mail).toMatchObject({
      host: 'smtp.gmail.com',
      port: 465,
      user: 'sender@gmail.com',
      to: 'owner@gmail.com',
      from: 'Portfolio contact form <sender@gmail.com>',
    })
    expect(config.limits).toEqual({ perClientPerHour: 5, perDay: 30 })
  })

  it('sends to the login’s own inbox when CONTACT_TO is unset', () => {
    const { CONTACT_TO: _unused, ...rest } = SERVER
    expect(loadConfig(rest).mail?.to).toBe('sender@gmail.com')
  })

  it.each(['CORS_ORIGINS', 'SMTP_USER', 'SMTP_PASSWORD'])(
    'refuses to start in server mode without %s',
    (key) => {
      expect(() => loadConfig({ ...SERVER, [key]: '' })).toThrow(ConfigError)
      expect(() => loadConfig({ ...SERVER, [key]: '' })).toThrow(key)
    },
  )

  it('runs in dev with nothing set: local origins, no mail login', () => {
    const config = loadConfig({})
    expect(config.mode).toBe('dev')
    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173'])
    expect(config.mail).toBeNull()
  })

  it('rejects a limit that is not a positive whole number', () => {
    expect(() => loadConfig({ CONTACT_PER_DAY: '0' })).toThrow(/CONTACT_PER_DAY/)
    expect(() => loadConfig({ PORT: 'eighty' })).toThrow(/PORT/)
  })
})
