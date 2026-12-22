// Counts tries, to stop someone trying over and over. Kept in memory, so a restart forgets.

/**
 * Allows `max` tries for each key in every `windowMs`, counted from that key's first try.
 *   take(key)    counts a try. Returns 0 if it's allowed, or how many seconds to wait.
 *   forget(key)  gives that key all its tries back.
 */
export function createLimiter({ max, windowMs, now = Date.now }) {
  const tries = new Map() // key -> { count, until }

  return {
    take(key) {
      const time = now()
      // Forget the ones whose time is up, so this can't grow forever. Every window is
      // equally long, so the oldest are first in the Map and we can stop at one still running.
      for (const [old, { until }] of tries) {
        if (until > time) break
        tries.delete(old)
      }

      const entry = tries.get(key) ?? { count: 0, until: time + windowMs }
      if (entry.count >= max) return Math.ceil((entry.until - time) / 1000)
      entry.count += 1
      tries.set(key, entry)
      return 0
    },
    forget: (key) => tries.delete(key),
  }
}
