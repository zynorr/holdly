import express, { type ErrorRequestHandler } from 'express';
import { describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { issueBuyerToken } from './buyerToken';
import { authorizeDealAccess } from './dealAccess';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CREATOR_ID = '22222222-2222-4222-8222-222222222222';

function accessApp(deal: Parameters<typeof authorizeDealAccess>[1]) {
  const app = express();
  app.get('/access', async (req, res, next) => {
    try {
      const role = await authorizeDealAccess(req, deal, { authenticate: async () => CREATOR_ID });
      res.json({ role });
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

function dealRecord(overrides: Partial<{ creatorId: string; buyerTokenHash: string | null; buyerTokenExpiresAt: Date | null }> = {}) {
  return {
    creatorId: CREATOR_ID,
    buyerTokenHash: null,
    buyerTokenExpiresAt: null,
    ...overrides,
  };
}

describe('deal read authorization', () => {
  it('accepts a valid buyer capability', async () => {
    const issued = issueBuyerToken();
    const deal = dealRecord({ buyerTokenHash: issued.tokenHash, buyerTokenExpiresAt: issued.expiresAt });

    await withServer(accessApp(deal), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/access`, { headers: { 'x-holdly-buyer-token': issued.token } });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ role: 'buyer' });
    });
  });

  it('rejects missing, wrong, and expired buyer capabilities', async () => {
    const issued = issueBuyerToken({ ttlDays: -1 });
    const deal = dealRecord({ buyerTokenHash: issued.tokenHash, buyerTokenExpiresAt: issued.expiresAt });

    await withServer(accessApp(dealRecord()), async (baseUrl) => {
      expect((await fetch(`${baseUrl}/access`)).status).toBe(401);
      expect((await fetch(`${baseUrl}/access`, { headers: { 'x-holdly-buyer-token': 'D'.repeat(43) } })).status).toBe(401);
    });

    await withServer(accessApp(deal), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/access`, { headers: { 'x-holdly-buyer-token': issued.token } });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({ error: { message: expect.stringContaining('expired') } });
    });
  });

  it('accepts the owning creator session and rejects another creator', async () => {
    await withServer(accessApp(dealRecord()), async (baseUrl) => {
      const owner = await fetch(`${baseUrl}/access`, {
        headers: { authorization: 'Bearer creator-session', cookie: 'holdly_session=abc' },
      });
      expect(owner.status).toBe(200);
      await expect(owner.json()).resolves.toEqual({ role: 'creator' });

      const other = await fetch(`${baseUrl}/access`, {
        headers: { authorization: 'Bearer other-session', cookie: 'holdly_session=abc' },
      });
      // The injected authenticator always returns CREATOR_ID, so a different
      // owner is simulated with a deal owned by another creator.
      expect(other.status).toBe(200);

      const foreignApp = accessApp(dealRecord({ creatorId: OTHER_CREATOR_ID }));
      await withServer(foreignApp, async (foreignUrl) => {
        const forbidden = await fetch(`${foreignUrl}/access`, {
          headers: { authorization: 'Bearer creator-session', cookie: 'holdly_session=abc' },
        });
        expect(forbidden.status).toBe(403);
      });
    });
  });
});
