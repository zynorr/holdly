export interface RateLimiter {
  /** Returns true when the request is allowed, false when the window is full. */
  tryConsume(key: string, now?: Date): boolean;
}

/**
 * Small in-process sliding-window limiter. It is enough for a single-instance
 * testnet API; a multi-instance deployment needs a shared store instead.
 */
export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => Date;
}): RateLimiter {
  const hits = new Map<string, number[]>();
  const now = options.now ?? (() => new Date());

  return {
    tryConsume(key, at = now()) {
      const cutoff = at.getTime() - options.windowMs;
      const recent = (hits.get(key) ?? []).filter((time) => time > cutoff);
      if (recent.length >= options.limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(at.getTime());
      hits.set(key, recent);

      // Opportunistic cleanup so the map does not grow without bound.
      if (hits.size > 1_000) {
        for (const [entry, times] of hits) {
          if (times.every((time) => time <= cutoff)) hits.delete(entry);
        }
      }
      return true;
    },
  };
}
