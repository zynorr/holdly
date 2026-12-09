import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deal } from '@prisma/client';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $transaction: vi.fn(),
    deal: { findUnique: vi.fn() },
  },
}));

vi.mock('../db/client', () => ({ prisma: prismaMock }));

import { AppError } from '../errors';
import { createDealDraft } from './dealsService';

const ACTOR_ID = '11111111-1111-4111-8111-111111111111';
const DEAL: Deal = {
  id: '22222222-2222-4222-8222-222222222222',
  publicId: 'CKBTESTDEAL1',
  creatorId: ACTOR_ID,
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
  bondBps: 0,
  bondAmountMinor: 0n,
  bondStatus: 'NONE',
  bondFundingDeadlineAt: null,
  deliveryKeyStatus: 'PENDING',
  buyerTokenHash: null,
  buyerTokenExpiresAt: null,
  termsVersion: null,
  createdAt: new Date('2026-12-09T12:00:00.000Z'),
  updatedAt: new Date('2026-12-09T12:00:00.000Z'),
};

const VALID_DRAFT = {
  title: 'CKB testnet delivery demo',
  description: 'A small CKB testnet deal for the live Holdly path.',
  clientName: 'Demo Buyer',
  clientEmail: 'buyer@example.com',
  amountUsd: '1.00',
  deliveryDays: 5,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createDealDraft persistence', () => {
  it('writes the deal and CREATED event inside one transaction', async () => {
    const dealCreate = vi.fn().mockResolvedValue(DEAL);
    const dealEventCreate = vi.fn().mockResolvedValue({});
    const transactionClient = { deal: { create: dealCreate }, dealEvent: { create: dealEventCreate } };
    prismaMock.$transaction.mockImplementation(async (callback: (tx: typeof transactionClient) => Promise<Deal>) =>
      callback(transactionClient),
    );

    const result = await createDealDraft(VALID_DRAFT, ACTOR_ID);

    expect(result.deal).toBe(DEAL);
    expect(result.fees.grossUsdCents).toBe(100);
    expect(result.buyerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.buyerTokenExpiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(dealCreate).toHaveBeenCalledTimes(1);
    expect(dealCreate.mock.calls[0]?.[0].data.settlementAsset).toBe('CKB');
    expect(dealCreate.mock.calls[0]?.[0].data.bondBps).toBe(1_500);
    expect(dealCreate.mock.calls[0]?.[0].data.bondAmountMinor).toBe(15n);
    expect(dealCreate.mock.calls[0]?.[0].data.buyerTokenHash).toHaveLength(64);
    expect(dealEventCreate).toHaveBeenCalledWith({
      data: {
        dealId: DEAL.id,
        type: 'CREATED',
        actor: ACTOR_ID,
        data: expect.objectContaining({ publicId: DEAL.publicId }),
      },
    });

  });

  it('rejects invalid drafts before opening a transaction', async () => {
    await expect(createDealDraft({ ...VALID_DRAFT, amountUsd: 'not-money' }, ACTOR_ID)).rejects.toBeInstanceOf(AppError);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});