import { describe, expect, it } from 'vitest'
import { WindowLimiter, clientKey } from './limits.ts'

describe('WindowLimiter', () => {
  it('allows up to max events in the window, then names the wait', () => {
    const limiter = new WindowLimiter(2, 60_000)
    limiter.record('a', 0)
    expect(limiter.retryAfter('a', 1_000)).toBe(0)
    limiter.record('a', 10_000)
    // The first hit leaves the window at 60s, so from 30s that is 30s away.
    expect(limiter.retryAfter('a', 30_000)).toBe(30)
  })

  it('slides: old events stop counting', () => {
    const limiter = new WindowLimiter(1, 60_000)
    limiter.record('a', 0)
    expect(limiter.retryAfter('a', 59_999)).toBe(1)
    expect(limiter.retryAfter('a', 60_000)).toBe(0)
  })

  it('keeps keys apart', () => {
    const limiter = new WindowLimiter(1, 60_000)
    limiter.record('a', 0)
    expect(limiter.retryAfter('b', 0)).toBe(0)
  })
})

describe('clientKey', () => {
  it('takes the last forwarded address', () => {
    expect(clientKey('203.0.113.7')).toBe('203.0.113.7')
    expect(clientKey('10.0.0.1, 203.0.113.7')).toBe('203.0.113.7')
  })

  it('shares one bucket when there is no header', () => {
    expect(clientKey(undefined)).toBe('unknown')
    expect(clientKey('')).toBe('unknown')
  })
})
