/**
 * A rolling-window counter: at most `max` events per key in any `windowMs`.
 *
 * In memory on purpose, as Taabish's sign-in limiter is. A restart clears the
 * counts, and a visitor cannot cause a restart. A table would mean a disk write
 * per attempt for a process that otherwise has no storage at all.
 */
export class WindowLimiter {
  readonly #max: number
  readonly #windowMs: number
  readonly #hits = new Map<string, number[]>()

  constructor(max: number, windowMs: number) {
    this.#max = max
    this.#windowMs = windowMs
  }

  /** Seconds until one more event is allowed for `key`; 0 means allowed now. */
  retryAfter(key: string, now: number): number {
    const hits = this.#live(key, now)
    if (hits.length < this.#max) return 0
    // The oldest hit in the window is the next one to fall out of it.
    const oldest = hits[0] ?? now
    return Math.max(1, Math.ceil((oldest + this.#windowMs - now) / 1000))
  }

  record(key: string, now: number): void {
    const hits = this.#live(key, now)
    hits.push(now)
    this.#hits.set(key, hits)
    this.#prune(now)
  }

  #live(key: string, now: number): number[] {
    return (this.#hits.get(key) ?? []).filter((at) => now - at < this.#windowMs)
  }

  /** Drops keys with nothing left in the window, so the map stays small. */
  #prune(now: number): void {
    if (this.#hits.size < 1000) return
    for (const [key, hits] of this.#hits) {
      if (hits.every((at) => now - at >= this.#windowMs)) this.#hits.delete(key)
    }
  }
}

/**
 * Who is asking, for counting purposes.
 *
 * Behind the family relay the server only ever sees loopback, and the Mac's
 * Caddy sets `X-Forwarded-For` to the visitor's address (which the relay hands
 * it by PROXY protocol), replacing whatever the client sent (checked with a
 * forged header on 20 December 2026). The LAST entry is taken
 * anyway, which is the right one for any single trusted proxy that appends
 * instead. With no header at all everyone shares one bucket, which is the safe
 * direction to fail.
 */
export function clientKey(forwardedFor: string | undefined): string {
  const last = forwardedFor?.split(',').at(-1)?.trim()
  return last || 'unknown'
}
