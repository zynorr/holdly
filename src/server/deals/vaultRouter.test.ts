import express, { type ErrorRequestHandler } from 'express';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../errors';
import { createVaultRouter, type VaultRouterDependencies } from './vaultRouter';
import type { VaultDealRecord, VaultService } from './vaultService';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const DEAL: VaultDealRecord = {
  id: 'deal-1',
  publicId: 'CKBTEST',
  creatorId: OWNER_ID,
  status: 'DRAFT',
  amountMinor: 100n,
  settlementAsset: 'CKB',
  bondBps: 1_500,
  bondAmountMinor: 15n,
  bondStatus: 'NONE',
  bondFundingDeadlineAt: null,
  deliveryKeyStatus: 'PENDING',
  buyerTokenHash: null,
  buyerTokenExpiresAt: null,
  deadlineAt: new Date('2026-12-16T10:00:00Z'),
  reviewWindowHours: 48,
  deliverySubmitted: false,
  delivery: null,
  invoices: [],
};

function testApp(dependencies: VaultRouterDependencies) {
  const app = express();
  app.use(express.json());
  app.use('/api', createVaultRouter(dependencies));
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

describe('vault creator authorization', () => {
  it('rejects delivery before touching the vault service when creator auth fails', async () => {
    let authCalls = 0;
    const app = testApp({
      authenticateCreator: async () => {
        authCalls += 1;
        throw new AppError('UNAUTHORIZED', 'creator API token is invalid', 401);
      },
      getDealByPublicId: async () => DEAL,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/delivery`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKey: '0x', manifest: {} }),
      });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    });

    expect(authCalls).toBe(1);
  });

  it('rejects payment-hold creation without creator authentication', async () => {
    let serviceCalls = 0;
    const app = testApp({
      authenticateCreator: async () => {
        throw new AppError('UNAUTHORIZED', 'creator session required', 401);
      },
      getDealByPublicId: async () => DEAL,
      createService: () => {
        serviceCalls += 1;
        return {} as VaultService;
      },
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/payment-hold`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKeyCommitment: `0x${'11'.repeat(32)}` }),
      });
      expect(response.status).toBe(401);
    });
    expect(serviceCalls).toBe(0);
  });

  it('rejects payment-hold creation for a different creator', async () => {
    const app = testApp({
      authenticateCreator: async () => '22222222-2222-4222-8222-222222222222',
      getDealByPublicId: async () => DEAL,
      createService: () => ({}) as VaultService,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/payment-hold`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKeyCommitment: `0x${'11'.repeat(32)}` }),
      });
      expect(response.status).toBe(403);
    });
  });

  it('issues the payment hold for the owning creator and forwards the commitment', async () => {
    const commitments: string[] = [];
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      createService: () =>
        ({
          async issuePaymentHold(_publicId: string, input: { deliveryKeyCommitment: string }) {
            commitments.push(input.deliveryKeyCommitment);
            return { status: 'AWAITING_PAYMENT' };
          },
        }) as unknown as VaultService,
    });

    const commitment = `0x${'11'.repeat(32)}`;
    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/payment-hold`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKeyCommitment: commitment }),
      });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ vault: { status: 'AWAITING_PAYMENT' } });
    });
    expect(commitments).toEqual([commitment]);
  });


describe('delivery authorization', () => {
  it('rejects delivery for a different creator and accepts the owner', async () => {
    const deliveries: string[] = [];
    const createService = () =>
      ({
        async submitDelivery(publicId: string) {
          deliveries.push(publicId);
          return { status: 'DELIVERED' };
        },
      }) as unknown as VaultService;

    const foreign = testApp({
      authenticateCreator: async () => '22222222-2222-4222-8222-222222222222',
      getDealByPublicId: async () => DEAL,
      createService,
    });
    await withServer(foreign, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/delivery`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKey: `0x${'11'.repeat(32)}`, manifest: {} }),
      });
      expect(response.status).toBe(403);
    });
    expect(deliveries).toHaveLength(0);

    const owner = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      createService,
    });
    await withServer(owner, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/delivery`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryKey: `0x${'11'.repeat(32)}`, manifest: {} }),
      });
      expect(response.status).toBe(200);
    });
    expect(deliveries).toEqual(['CKBTEST']);
  });
});

describe('bond hold authorization', () => {
  it('rejects bond-hold creation without authentication or for a different creator', async () => {
    let serviceCalls = 0;
    const createService = () => {
      serviceCalls += 1;
      return {} as VaultService;
    };

    const unauthenticated = testApp({
      authenticateCreator: async () => {
        throw new AppError('UNAUTHORIZED', 'creator session required', 401);
      },
      getDealByPublicId: async () => DEAL,
      createService,
    });
    await withServer(unauthenticated, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/bond-hold`, { method: 'POST' });
      expect(response.status).toBe(401);
    });

    const foreign = testApp({
      authenticateCreator: async () => '22222222-2222-4222-8222-222222222222',
      getDealByPublicId: async () => DEAL,
      createService,
    });
    await withServer(foreign, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/bond-hold`, { method: 'POST' });
      expect(response.status).toBe(403);
    });

    expect(serviceCalls).toBe(0);
  });

  it('issues the bond hold for the owning creator', async () => {
    let calls = 0;
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      createService: () =>
        ({
          async requestBondHold() {
            calls += 1;
            return { status: 'AWAITING_BOND', bondStatus: 'AWAITING_FUNDING' };
          },
        }) as unknown as VaultService,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/bond-hold`, { method: 'POST' });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        vault: { status: 'AWAITING_BOND', bondStatus: 'AWAITING_FUNDING' },
      });
    });
    expect(calls).toBe(1);
  });
});


describe('buyer approval and dispute routes', () => {
  const BUYER_TOKEN = 'E'.repeat(43);
  const BUYER_DEAL: VaultDealRecord = {
    ...DEAL,
    buyerTokenHash: createHash('sha256').update(BUYER_TOKEN).digest('hex'),
    buyerTokenExpiresAt: new Date('2027-01-01T00:00:00Z'),
  };

  function buyerApp(overrides: Partial<{
    release: () => Promise<unknown>;
    openDispute: (publicId: string, input: { reason?: string | null }) => Promise<unknown>;
  }> = {}) {
    return testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => BUYER_DEAL,
      createService: () =>
        ({
          async release() {
            return overrides.release ? overrides.release() : { status: 'RELEASED' };
          },
          async openDispute(publicId: string, input: { reason?: string | null }) {
            return overrides.openDispute ? overrides.openDispute(publicId, input) : { status: 'DISPUTED' };
          },
        }) as unknown as VaultService,
    });
  }

  it('requires the buyer capability for approval', async () => {
    await withServer(buyerApp(), async (baseUrl) => {
      expect((await fetch(`${baseUrl}/api/deals/CKBTEST/vault/approve`, { method: 'POST' })).status).toBe(401);
      const ok = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/approve`, {
        method: 'POST',
        headers: { 'x-holdly-buyer-token': BUYER_TOKEN },
      });
      expect(ok.status).toBe(200);
      await expect(ok.json()).resolves.toEqual({ vault: { status: 'RELEASED' } });
    });
  });

  it('requires the buyer capability and a reason to open a dispute', async () => {
    const reasons: Array<string | null | undefined> = [];
    await withServer(
      buyerApp({
        openDispute: async (_publicId, input) => {
          reasons.push(input.reason);
          return { status: 'DISPUTED' };
        },
      }),
      async (baseUrl) => {
        expect((await fetch(`${baseUrl}/api/deals/CKBTEST/vault/dispute`, { method: 'POST' })).status).toBe(401);

        const tooShort = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/dispute`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-holdly-buyer-token': BUYER_TOKEN },
          body: JSON.stringify({ reason: 'short' }),
        });
        expect(tooShort.status).toBe(400);

        const ok = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/dispute`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-holdly-buyer-token': BUYER_TOKEN },
          body: JSON.stringify({ reason: 'The logo files are missing.' }),
        });
        expect(ok.status).toBe(200);
      },
    );
    expect(reasons).toEqual(['The logo files are missing.']);
  });
});


describe('operator route authorization', () => {
  const tokenStatuses = (status: number) => [401, 403].includes(status);

  it('blocks refund, seize, and dispute resolution without a valid operator token', async () => {
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      createService: () => ({}) as VaultService,
    });

    await withServer(app, async (baseUrl) => {
      const refund = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/refund`, { method: 'POST' });
      expect(tokenStatuses(refund.status)).toBe(true);

      const seize = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/seize`, { method: 'POST' });
      expect(tokenStatuses(seize.status)).toBe(true);

      const resolve = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/dispute/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-holdly-operator-token': 'wrong-token' },
        body: JSON.stringify({ resolution: 'release' }),
      });
      expect(tokenStatuses(resolve.status)).toBe(true);

      const payout = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/bond-payout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-holdly-operator-token': 'wrong-token' },
        body: JSON.stringify({ buyerInvoice: 'fiber:buyer' }),
      });
      expect(tokenStatuses(payout.status)).toBe(true);
    });
  });
});

});

describe('operator dispute queue', () => {
  it('rejects the open-dispute list without a valid operator token', async () => {
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      listOpenDisputes: async () => [],
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/operator/disputes`);
      expect([401, 403]).toContain(response.status);
    });
  });
});


describe('hosted payment route', () => {
  it('is disabled unless hostedPayEnabled is set', async () => {
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'PAYMENT', confirm: true }),
      });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'FORBIDDEN' } });
    });
  });

  it('requires the buyer capability for a payment invoice', async () => {
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      hostedPayEnabled: true,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'PAYMENT', confirm: true }),
      });
      expect(response.status).toBe(401);
    });
  });

  it('rejects a bond payment from a different creator', async () => {
    const hostedPayment = vi.fn();
    const app = testApp({
      authenticateCreator: async () => '22222222-2222-4222-8222-222222222222',
      getDealByPublicId: async () => DEAL,
      hostedPayEnabled: true,
      hostedPayment,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'BOND', confirm: true }),
      });
      expect(response.status).toBe(403);
    });

    expect(hostedPayment).not.toHaveBeenCalled();
  });

  it('pays the bond for the owning creator and returns the payment result', async () => {
    const hostedPayment = vi.fn(async () => ({
      publicId: 'CKBTEST',
      role: 'BOND' as const,
      amountBaseUnits: '1500000000',
      alreadySettled: true,
      invoiceState: 'RECEIVED' as const,
      paymentStatus: null,
    }));
    const app = testApp({
      authenticateCreator: async () => OWNER_ID,
      getDealByPublicId: async () => DEAL,
      hostedPayEnabled: true,
      hostedPayment,
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/deals/CKBTEST/vault/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'BOND', confirm: true }),
      });
      expect(response.status).toBe(200);
      const body = (await response.json()) as { payment: { invoiceState: string } };
      expect(body.payment.invoiceState).toBe('RECEIVED');
    });

    expect(hostedPayment).toHaveBeenCalledWith({ publicId: 'CKBTEST', role: 'BOND' });
  });
});
