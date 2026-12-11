import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rateLimit';

describe('createRateLimiter', () => {
  it('allows requests up to the limit and blocks the next one', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });

    expect(limiter.tryConsume('deal')).toBe(true);
    expect(limiter.tryConsume('deal')).toBe(true);
    expect(limiter.tryConsume('deal')).toBe(false);
  });

  it('starts a new window after the interval', () => {
    let now = new Date('2026-12-10T12:00:00Z');
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now: () => now });

    expect(limiter.tryConsume('deal')).toBe(true);
    expect(limiter.tryConsume('deal')).toBe(false);

    now = new Date('2026-12-10T12:01:01Z');
    expect(limiter.tryConsume('deal')).toBe(true);
  });

  it('scopes limits per key', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });

    expect(limiter.tryConsume('a')).toBe(true);
    expect(limiter.tryConsume('a')).toBe(false);
    expect(limiter.tryConsume('b')).toBe(true);
  });
});
