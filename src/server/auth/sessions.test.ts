import { describe, expect, it } from 'vitest';
import {
  createSessionService,
  generateSessionToken,
  hashSessionToken,
  looksLikeSessionToken,
  type SessionRepository,
} from './sessions';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';

function memoryRepository() {
  const rows = new Map<
    string,
    { userId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null }
  >();
  const repo: SessionRepository = {
    async create(input) {
      rows.set(input.tokenHash, { ...input, revokedAt: null });
    },
    async findActiveByTokenHash(tokenHash, now) {
      const row = rows.get(tokenHash);
      if (!row || row.revokedAt || row.expiresAt.getTime() <= now.getTime()) return null;
      return {
        session: { id: tokenHash, ...row },
        user: { id: row.userId, email: 'creator@example.test', displayName: 'Creator', role: 'CREATOR' },
      };
    },
    async revokeByTokenHash(tokenHash, revokedAt) {
      const row = rows.get(tokenHash);
      if (row) row.revokedAt = revokedAt;
    },
  };
  return { repo, rows };
}

describe('creator sessions', () => {
  it('issues an unguessable token and resolves only its hash', async () => {
    const { repo, rows } = memoryRepository();
    const sessions = createSessionService({ repo, now: () => new Date('2026-12-09T10:00:00Z') });

    const issued = await sessions.issue(CREATOR_ID);

    expect(looksLikeSessionToken(issued.token)).toBe(true);
    expect(rows.has(issued.token)).toBe(false);
    expect(rows.has(hashSessionToken(issued.token))).toBe(true);
    await expect(sessions.resolve(issued.token)).resolves.toMatchObject({ id: CREATOR_ID });
  });

  it('rejects expired, revoked, and malformed tokens', async () => {
    const { repo } = memoryRepository();
    let now = new Date('2026-12-09T10:00:00Z');
    const sessions = createSessionService({ repo, ttlMs: 1_000, now: () => now });

    const issued = await sessions.issue(CREATOR_ID);
    now = new Date('2026-12-09T10:00:02Z');
    await expect(sessions.resolve(issued.token)).resolves.toBeNull();

    const second = await sessions.issue(CREATOR_ID);
    await sessions.revoke(second.token);
    await expect(sessions.resolve(second.token)).resolves.toBeNull();

    await expect(sessions.resolve('not-a-session-token')).resolves.toBeNull();
  });

  it('generates unique tokens', () => {
    expect(generateSessionToken()).not.toBe(generateSessionToken());
  });
});
