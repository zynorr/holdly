import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE_NAME = 'holdly_session';
export const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface SessionUser {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface SessionRepository {
  create(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findActiveByTokenHash(tokenHash: string, now: Date): Promise<{ session: SessionRecord; user: SessionUser } | null>;
  revokeByTokenHash(tokenHash: string, revokedAt: Date): Promise<void>;
}

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

export interface SessionService {
  issue(userId: string): Promise<IssuedSession>;
  resolve(token: string): Promise<SessionUser | null>;
  revoke(token: string): Promise<void>;
}

/** Only the SHA-256 digest of a session token is persisted. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

export function looksLikeSessionToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

export function createSessionService(deps: {
  repo: SessionRepository;
  now?: () => Date;
  ttlMs?: number;
}): SessionService {
  const now = deps.now ?? (() => new Date());
  const ttlMs = deps.ttlMs ?? DEFAULT_SESSION_TTL_MS;

  return {
    async issue(userId) {
      const token = generateSessionToken();
      const expiresAt = new Date(now().getTime() + ttlMs);
      await deps.repo.create({ userId, tokenHash: hashSessionToken(token), expiresAt });
      return { token, expiresAt };
    },
    async resolve(token) {
      if (!looksLikeSessionToken(token)) return null;
      const active = await deps.repo.findActiveByTokenHash(hashSessionToken(token), now());
      return active ? active.user : null;
    },
    async revoke(token) {
      if (!looksLikeSessionToken(token)) return;
      await deps.repo.revokeByTokenHash(hashSessionToken(token), now());
    },
  };
}
