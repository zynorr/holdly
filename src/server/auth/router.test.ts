import express, { type ErrorRequestHandler } from 'express';
import { describe, expect, it } from 'vitest';
import { AppError } from './../errors';
import { createAuditLogger, type AuditRecord } from '../audit';
import { createRateLimiter } from '../rateLimit';
import { hashPassword, verifyPassword } from './password';
import { createAuthRouter, type AuthUserRecord } from './router';
import { createSessionService, hashSessionToken, type SessionRepository } from './sessions';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const PASSWORD = 'correct horse battery staple';

async function fixture(options: { loginLimit?: number } = {}) {
  const auditRecords: AuditRecord[] = [];
  const passwordHash = await hashPassword(PASSWORD);
  const rows = new Map<string, { userId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null }>();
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
  const user: AuthUserRecord = {
    id: CREATOR_ID,
    email: 'creator@example.test',
    displayName: 'Creator',
    role: 'CREATOR',
    passwordHash,
  };
  const users = new Map<string, AuthUserRecord>([[user.email, user]]);
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createAuthRouter({
      findUserByEmail: async (email) => users.get(email.toLowerCase()) ?? null,
      verifyPassword,
      hashPassword,
      createUser: async ({ email, passwordHash: createdHash, displayName }) => {
        const created: AuthUserRecord = {
          id: '22222222-2222-4222-8222-222222222222',
          email,
          displayName,
          role: 'CREATOR',
          passwordHash: createdHash,
        };
        users.set(email, created);
        return created;
      },
      sessions: createSessionService({ repo }),
      audit: createAuditLogger({
        sink: {
          async write(record) {
            auditRecords.push(record);
          },
        },
      }),
      limiters: {
        login: createRateLimiter({ limit: options.loginLimit ?? 20, windowMs: 60_000 }),
      },
    }),
  );
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const appError = error instanceof AppError ? error : new AppError('INTERNAL', 'Internal server error', 500);
    res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
  };
  app.use(errorHandler);
  return { app, rows, auditRecords };
}

async function withServer<T>(app: express.Express, callback: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = app.listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('test server did not expose a TCP port');
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function cookieFrom(response: Response): string {
  const setCookie = response.headers.getSetCookie()[0] ?? '';
  return setCookie.split(';')[0] ?? '';
}


describe('auth router', () => {
  it('signs a creator in with an httpOnly session cookie and resolves the session', async () => {
    const { app, rows } = await fixture();

    await withServer(app, async (baseUrl) => {
      const login = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'creator@example.test', password: PASSWORD }),
      });
      expect(login.status).toBe(200);
      await expect(login.json()).resolves.toMatchObject({
        creator: { id: CREATOR_ID, email: 'creator@example.test' },
      });
      const setCookie = login.headers.getSetCookie()[0] ?? '';
      expect(setCookie).toContain('holdly_session=');
      expect(setCookie.toLowerCase()).toContain('httponly');
      expect(rows.size).toBe(1);

      const cookie = cookieFrom(login);
      const session = await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie } });
      expect(session.status).toBe(200);
      await expect(session.json()).resolves.toMatchObject({ creator: { id: CREATOR_ID } });
    });
  });

  it('rejects a wrong password and an unknown email with the same message', async () => {
    const { app, rows } = await fixture();

    await withServer(app, async (baseUrl) => {
      for (const credentials of [
        { email: 'creator@example.test', password: 'wrong password value' },
        { email: 'nobody@example.test', password: PASSWORD },
      ]) {
        const response = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(credentials),
        });
        expect(response.status).toBe(401);
        await expect(response.json()).resolves.toMatchObject({ error: { message: 'invalid email or password' } });
      }
      expect(rows.size).toBe(0);
    });
  });

  it('validates the login body', async () => {
    const { app } = await fixture();

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email', password: 'short' }),
      });
      expect(response.status).toBe(400);
    });
  });

  it('returns 401 without a session and revokes the session on logout', async () => {
    const { app, rows } = await fixture();

    await withServer(app, async (baseUrl) => {
      expect((await fetch(`${baseUrl}/api/auth/session`)).status).toBe(401);

      const login = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'creator@example.test', password: PASSWORD }),
      });
      const cookie = cookieFrom(login);
      const token = cookie.split('=')[1] ?? '';

      const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { cookie } });
      expect(logout.status).toBe(204);
      expect(rows.get(hashSessionToken(token))?.revokedAt).toBeInstanceOf(Date);

      expect((await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie } })).status).toBe(401);
    });
  });

  it('registers a creator, signs it in, normalizes the email, and rejects a duplicate', async () => {
    const { app, rows } = await fixture();

    await withServer(app, async (baseUrl) => {
      const register = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'New.Creator@Example.test', password: PASSWORD, displayName: 'New' }),
      });
      expect(register.status).toBe(201);
      await expect(register.json()).resolves.toMatchObject({
        creator: { email: 'new.creator@example.test', displayName: 'New', role: 'CREATOR' },
      });
      expect(register.headers.getSetCookie()[0] ?? '').toContain('holdly_session=');
      expect(rows.size).toBe(1);

      const cookie = cookieFrom(register);
      expect((await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie } })).status).toBe(200);

      const duplicate = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'new.creator@example.test', password: PASSWORD }),
      });
      expect(duplicate.status).toBe(409);
    });
  });

  it('rejects a registration with a weak password or an invalid email', async () => {
    const { app } = await fixture();

    await withServer(app, async (baseUrl) => {
      for (const body of [
        { email: 'weak@example.test', password: 'short' },
        { email: 'not-an-email', password: PASSWORD },
      ]) {
        const response = await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        expect(response.status).toBe(400);
      }
    });
  });

  it('treats sign-in emails as case-insensitive', async () => {
    const { app } = await fixture();

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'CREATOR@Example.Test', password: PASSWORD }),
      });
      expect(response.status).toBe(200);
    });
  });

  it('throttles repeated failed sign-ins and audits each failure', async () => {
    const { app, auditRecords } = await fixture({ loginLimit: 3 });

    await withServer(app, async (baseUrl) => {
      const attempt = () =>
        fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'creator@example.test', password: 'wrong-password-1' }),
        });

      expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(401);
      const throttled = await attempt();
      expect(throttled.status).toBe(429);
      const body = (await throttled.json()) as { error: { code: string } };
      expect(body.error.code).toBe('RATE_LIMITED');
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(auditRecords.filter((record) => record.action === 'auth.login.failed')).toHaveLength(3);
  });

  it('audits a successful sign-in with the creator id', async () => {
    const { app, auditRecords } = await fixture();

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'creator@example.test', password: PASSWORD }),
      });
      expect(response.status).toBe(200);
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    const success = auditRecords.find((record) => record.action === 'auth.login');
    expect(success).toMatchObject({ entity: 'Creator', entityId: CREATOR_ID });
  });
});
