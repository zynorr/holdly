import express, { type ErrorRequestHandler } from 'express';
import type { Deal } from '@prisma/client';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { createDealsRouter, type DealsRouterDependencies } from './router';

const CREATOR_ID = '11111111-1111-4111-8111-111111111111';
const CREATOR_TOKEN = 'creator-test-token-which-is-long-enough-123456';
const BUYER_TOKEN = 'B'.repeat(43);
const BUYER_TOKEN_HASH = createHash('sha256').update(BUYER_TOKEN).digest('hex');
const DEAL: Deal = {
  id: '22222222-2222-4222-8222-222222222222',
  publicId: 'CKB1DOLLAR01',
  creatorId: CREATOR_ID,
  title: 'CKB testnet delivery demo',
  description: 'A small CKB testnet deal for the live Holdly path.',
  amountMinor: 100n,
  currency: 'USD',
  settlementAsset: 'CKB',
  buyerEmail: 'buyer@example.com',
  buyerName: 'Demo Buyer',
  deadlineAt: new Date('2026-12-14T12:00:00.000Z'),
  reviewWindowHours: 48,
  status: 'DRAFT',
  bondBps: 1500,
  bondAmountMinor: 15n,
  bondStatus: 'NONE',
  bondFundingDeadlineAt: null,
  deliveryKeyStatus: 'PENDING',
  buyerTokenHash: BUYER_TOKEN_HASH,
  buyerTokenExpiresAt: new Date('2027-01-01T00:00:00.000Z'),
  termsVersion: null,
  createdAt: new Date('2026-12-09T12:00:00.000Z'),
  updatedAt: new Date('2026-12-09T12:00:00.000Z'),
};

function testApp(dependencies: DealsRouterDependencies) {
  const app = express();
  app.use(express.json());
  app.use('/api', createDealsRouter(dependencies));
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const appError = error instanceof AppError ? error : new AppError('INTERNAL', 'Internal server error', 500);
    res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
  };
  app.use(errorHandler);
  return app;
}

async function withServer<T>(app: express.Express, callback: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = app.listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('test server did not expose a TCP port');
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

afterEach(() => {
  // Keep this test file explicit about not depending on a database.
});

describe('deal API router', () => {
  it('creates a draft deal with an explicit creator identity and serializes bigint money', async () => {
    const calls: Array<{ draft: unknown; actorId: string }> = [];
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => DEAL,
      listDealsForCreator: async () => [],
      rotateBuyerToken: async (_publicId, tokenHash, expiresAt) => ({ ...DEAL, buyerTokenHash: tokenHash, buyerTokenExpiresAt: expiresAt }),
      authenticateCreator: async () => CREATOR_ID,
      createDealDraft: async (draft, actorId) => {
        calls.push({ draft, actorId });
        return {
          deal: DEAL,
          fees: {
            grossUsdCents: 100,
            grossRusdBaseUnits: '100000000',
            buyerFeeCents: 5,
            buyerTotalDueCents: 105,
            buyerTotalDueRusdBaseUnits: '105000000',
            creatorEscrowFeeCents: 3,
            creatorNetAfterEscrowCents: 97,
            creatorNetAfterEscrowRusdBaseUnits: '97000000',
            creatorCashoutFeeCents: 2,
            creatorNetAfterCashoutCents: 95,
            totalFeesKeepRusdCents: 8,
            totalFeesWithCashoutCents: 10,
            keepRusdAllInPercent: '7.5%',
            cashoutAllInPercent: '9.5%',
          },
          buyerToken: BUYER_TOKEN,
          buyerTokenExpiresAt: new Date('2027-01-01T00:00:00.000Z'),
        };
      },
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${CREATOR_TOKEN}`,
        },
        body: JSON.stringify({
          title: 'CKB testnet delivery demo',
          description: 'A small CKB testnet deal for the live Holdly path.',
          clientName: 'Demo Buyer',
          clientEmail: 'buyer@example.com',
          amountUsd: '1.00',
          deliveryDays: 5,
        }),
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body.deal.amountMinor).toBe('100');
      expect(body.deal.bondAmountMinor).toBe('15');
      expect(calls).toEqual([
        {
          actorId: CREATOR_ID,
          draft: {
            title: 'CKB testnet delivery demo',
            description: 'A small CKB testnet deal for the live Holdly path.',
            clientName: 'Demo Buyer',
            clientEmail: 'buyer@example.com',
            amountUsd: '1.00',
            deliveryDays: 5,
          },
        },
      ]);
    });
  });

  it('lists live creator deals', async () => {
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => DEAL,
      createDealDraft: async () => {
        throw new Error('must not call service');
      },
      rotateBuyerToken: async () => DEAL,
      listDealsForCreator: async (creatorId) => (creatorId === CREATOR_ID ? [DEAL] : []),
      authenticateCreator: async () => CREATOR_ID,
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals`, {
        headers: { authorization: `Bearer ${CREATOR_TOKEN}` },
      });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        deals: [{ publicId: DEAL.publicId, title: DEAL.title, amountMinor: '100' }],
      });
    });
  });

  it('rejects deal creation without creator authentication', async () => {
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => null,
      listDealsForCreator: async () => [],
      rotateBuyerToken: async () => { throw new Error('must not rotate'); },
      authenticateCreator: async () => {
        throw new AppError('UNAUTHORIZED', 'Authorization Bearer token is required', 401);
      },
      createDealDraft: async () => {
        throw new Error('must not call service');
      },
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    });
  });

  it('returns validation errors for unknown or malformed create fields', async () => {
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => null,
      listDealsForCreator: async () => [],
      rotateBuyerToken: async () => { throw new Error('must not rotate'); },
      authenticateCreator: async () => CREATOR_ID,
      createDealDraft: async () => {
        throw new Error('must not call service');
      },
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${CREATOR_TOKEN}`,
        },
        body: JSON.stringify({ title: 'Too short', unknown: true }),
      });
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    });
  });

  it('serializes bigint fields on public deal lookup', async () => {
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => DEAL,
      listDealsForCreator: async () => [],
      rotateBuyerToken: async (_publicId, tokenHash, expiresAt) => ({ ...DEAL, buyerTokenHash: tokenHash, buyerTokenExpiresAt: expiresAt }),
      authenticateCreator: async () => CREATOR_ID,
      createDealDraft: async () => {
        throw new Error('must not call service');
      },
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/public/deals/${DEAL.publicId}`, {
        headers: { 'x-holdly-buyer-token': BUYER_TOKEN },
      });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ deal: { amountMinor: '100', bondAmountMinor: '15' } });
    });
  });

  it('rejects public deal lookup without a buyer token or creator session', async () => {
    const dependencies: DealsRouterDependencies = {
      getDealByPublicId: async () => DEAL,
      listDealsForCreator: async () => [],
      rotateBuyerToken: async (_publicId, tokenHash, expiresAt) => ({ ...DEAL, buyerTokenHash: tokenHash, buyerTokenExpiresAt: expiresAt }),
      authenticateCreator: async () => CREATOR_ID,
      createDealDraft: async () => {
        throw new Error('must not call service');
      },
    };

    await withServer(testApp(dependencies), async (baseUrl) => {
      const anonymous = await fetch(`${baseUrl}/api/public/deals/${DEAL.publicId}`);
      expect(anonymous.status).toBe(401);

      const wrongToken = await fetch(`${baseUrl}/api/public/deals/${DEAL.publicId}`, {
        headers: { 'x-holdly-buyer-token': 'C'.repeat(43) },
      });
      expect(wrongToken.status).toBe(401);
    });
  });
});