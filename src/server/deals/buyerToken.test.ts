import { describe, expect, it } from 'vitest';
import { buyerTokenMatches, buyerTokenIsExpired, issueBuyerToken, looksLikeBuyerToken } from './buyerToken';

describe('buyer capability tokens', () => {
  it('issues an unguessable token and persists only its hash', () => {
    const issued = issueBuyerToken({ now: new Date('2026-12-09T10:00:00Z'), ttlDays: 30 });

    expect(looksLikeBuyerToken(issued.token)).toBe(true);
    expect(issued.tokenHash).toHaveLength(64);
    expect(issued.tokenHash).not.toBe(issued.token);
    expect(issued.expiresAt.toISOString()).toBe('2027-01-08T10:00:00.000Z');
    expect(buyerTokenMatches(issued.token, issued.tokenHash)).toBe(true);
    expect(buyerTokenMatches(`${issued.token}x`, issued.tokenHash)).toBe(false);
  });

  it('rejects malformed, missing, and expired capabilities', () => {
    const issued = issueBuyerToken({ now: new Date('2026-12-09T10:00:00Z') });

    expect(buyerTokenMatches('short', issued.tokenHash)).toBe(false);
    expect(buyerTokenMatches(issued.token, null)).toBe(false);
    expect(buyerTokenMatches(null, issued.tokenHash)).toBe(false);
    expect(buyerTokenIsExpired(issued.expiresAt, new Date('2027-06-01T00:00:00Z'))).toBe(true);
    expect(buyerTokenIsExpired(null)).toBe(true);
  });

  it('generates a different token each time', () => {
    expect(issueBuyerToken().token).not.toBe(issueBuyerToken().token);
  });
});
