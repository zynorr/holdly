import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const BUYER_TOKEN_HEADER = 'x-holdly-buyer-token';

export const buyerTokenSchema = z.string().regex(TOKEN_PATTERN);

export interface IssuedBuyerToken {
  /** Shown once to the creator; only the hash is persisted. */
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

export function hashBuyerToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function looksLikeBuyerToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

export function issueBuyerToken(input: {
  now?: Date;
  ttlDays?: number;
} = {}): IssuedBuyerToken {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  const now = input.now ?? new Date();
  const ttlDays = input.ttlDays ?? 30;
  return {
    token,
    tokenHash: hashBuyerToken(token),
    expiresAt: new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1_000),
  };
}

/** Constant-time-ish comparison of the presented token against the stored hash. */
export function buyerTokenMatches(presented: string | null | undefined, storedHash: string | null): boolean {
  if (!presented || !storedHash || !looksLikeBuyerToken(presented)) return false;
  return hashBuyerToken(presented) === storedHash;
}

export function buyerTokenIsExpired(expiresAt: Date | null, now: Date = new Date()): boolean {
  return !expiresAt || expiresAt.getTime() <= now.getTime();
}
