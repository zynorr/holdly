import express, { type ErrorRequestHandler } from 'express';
import { describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { authenticateCreator, type CreatorAuthConfig } from './creatorAuth';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'creator-test-token-which-is-long-enough-123456';
const SESSION_TOKEN = 'A'.repeat(43);

function testApp(config: CreatorAuthConfig) {
  const app = express();
  app.get('/auth', async (req, res, next) => {
    try {
      res.json({ creatorId: await authenticateCreator(req, config) });
    } catch (error) {
      next(error);
    }
  });
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const appError = error instanceof AppError ? error : new AppError('INTERNAL', 'Internal server error', 500);
    res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
  };
  app.use(errorHandler);
  return app;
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

describe('creator authentication', () => {
  it('maps a valid Bearer token to the configured creator', async () => {
    await withServer(testApp({ token: TOKEN, creatorId: CREATOR_ID }), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth`, { headers: { authorization: `Bearer ${TOKEN}` } });
      await expect(response.json()).resolves.toEqual({ creatorId: CREATOR_ID });
      expect(response.status).toBe(200);
    });
  });

  it('accepts a valid browser session cookie before the bearer token', async () => {
    const resolved: string[] = [];
    const app = testApp({
      token: TOKEN,
      creatorId: CREATOR_ID,
      resolveSession: async (token) => {
        resolved.push(token);
        return CREATOR_ID;
      },
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth`, { headers: { cookie: `holdly_session=${SESSION_TOKEN}` } });
      await expect(response.json()).resolves.toEqual({ creatorId: CREATOR_ID });
      expect(resolved).toEqual([SESSION_TOKEN]);
    });
  });

  it('rejects a stale session cookie when no bearer token is present', async () => {
    const app = testApp({ token: TOKEN, creatorId: CREATOR_ID, resolveSession: async () => null });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth`, { headers: { cookie: `holdly_session=${SESSION_TOKEN}` } });
      expect(response.status).toBe(401);
      const body = (await response.json()) as { error: { message: string } };
      expect(body.error.message).toContain('sign in again');
    });
  });

  it('rejects missing and invalid bearer tokens', async () => {
    await withServer(testApp({ token: TOKEN, creatorId: CREATOR_ID }), async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/auth`);
      expect(missing.status).toBe(401);
      const invalid = await fetch(`${baseUrl}/auth`, { headers: { authorization: 'Bearer wrong-token' } });
      expect(invalid.status).toBe(401);
    });
  });

  it('fails closed when bearer auth is not configured and no session is used', async () => {
    await withServer(testApp({}), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/auth`, { headers: { authorization: `Bearer ${TOKEN}` } });
      expect(response.status).toBe(403);
    });
  });
});
