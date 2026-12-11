import { describe, expect, it, vi } from 'vitest';
import type { FiberInvoiceState } from '../../features/deals/types';
import { AppError } from '../errors';
import { payInvoiceFromWallet, type HostedPaymentDeps } from './hostedPayment';
import type { VaultDealRecord, VaultInvoiceRecord } from './vaultService';

function invoice(overrides: Partial<VaultInvoiceRecord> = {}): VaultInvoiceRecord {
  const base: VaultInvoiceRecord = {
    role: 'PAYMENT',
    paymentHash: `0x${'11'.repeat(32)}`,
    invoiceString: 'fibt1testinvoice',
    settlementAsset: 'CKB',
    amountBaseUnits: 50_000_000_000n,
    state: 'OPEN',
    expiresAt: null,
    receivedAt: null,
    tlcExpiryAt: null,
    holdDeadlineAt: null,
    finalExpiryDeltaMs: 604_800_000n,
    encryptedPreimage: null,
    keyVersion: null,
  };
  return Object.assign(base, overrides);
}

function deal(overrides: Partial<VaultDealRecord> = {}): VaultDealRecord {
  const base: VaultDealRecord = {
    id: 'deal-id',
    publicId: 'PUBLIC1',
    creatorId: 'creator-id',
    status: 'AWAITING_PAYMENT',
    amountMinor: 500n,
    settlementAsset: 'CKB',
    bondBps: 1_500,
    bondAmountMinor: 75n,
    bondStatus: 'NONE',
    bondFundingDeadlineAt: null,
    deliveryKeyStatus: 'COMMITTED',
    deadlineAt: new Date('2026-12-20T00:00:00Z'),
    reviewWindowHours: 48,
    buyerTokenHash: 'hash',
    buyerTokenExpiresAt: null,
    deliverySubmitted: false,
    delivery: null,
    invoices: [invoice()],
  };
  return Object.assign(base, overrides);
}

function deps(overrides: Partial<HostedPaymentDeps> = {}): HostedPaymentDeps {
  return {
    getDeal: async () => deal(),
    sendPayment: vi.fn(async () => ({
      payment_hash: `0x${'11'.repeat(32)}`,
      status: 'Inflight' as const,
      created_at: 0n,
      last_updated_at: 0n,
      fee: 0n,
    })),
    getInvoiceState: vi.fn(async (): Promise<FiberInvoiceState> => 'RECEIVED'),
    maxUsdCents: 100_000,
    pollAttempts: 1,
    pollIntervalMs: 0,
    sleep: async () => undefined,
    ...overrides,
  };
}

describe('payInvoiceFromWallet', () => {
  it('pays an open invoice and reports the merchant-side state', async () => {
    const overrides = deps();
    const result = await payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' });

    expect(result).toMatchObject({
      publicId: 'PUBLIC1',
      role: 'PAYMENT',
      alreadySettled: true,
      invoiceState: 'RECEIVED',
      paymentStatus: 'Inflight',
    });
    expect(overrides.sendPayment).toHaveBeenCalledWith({ invoice: 'fibt1testinvoice' });
  });

  it('does not send a second payment for an already received invoice', async () => {
    const overrides = deps({
      getDeal: async () => deal({ invoices: [invoice({ state: 'RECEIVED' })] }),
    });

    const result = await payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' });

    expect(result.alreadySettled).toBe(true);
    expect(result.paymentStatus).toBeNull();
    expect(overrides.sendPayment).not.toHaveBeenCalled();
  });

  it('refuses a cancelled invoice', async () => {
    const overrides = deps({
      getDeal: async () => deal({ invoices: [invoice({ state: 'CANCELLED' })] }),
    });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('refuses an amount above the hosted payment cap', async () => {
    const overrides = deps({ getDeal: async () => deal({ amountMinor: 100_001n }) });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('surfaces a failed payment without pretending it settled', async () => {
    const overrides = deps({
      sendPayment: vi.fn(async () => ({
        payment_hash: `0x${'11'.repeat(32)}`,
        status: 'Failed' as const,
        created_at: 0n,
        last_updated_at: 0n,
        fee: 0n,
        failed_error: 'no route',
      })),
    });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' }),
    ).rejects.toMatchObject({ code: 'FIBER_UNAVAILABLE', status: 502 });
  });

  it('refuses a role that has no invoice yet', async () => {
    const overrides = deps();

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'BOND' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('refuses a deal outside the hosted allowlist', async () => {
    const overrides = deps({ allowedPublicIds: new Set(['OTHER_DEAL']) });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(overrides.sendPayment).not.toHaveBeenCalled();
  });

  it('blocks a second attempt while the first is in flight', async () => {
    const overrides = deps({ claimAttempt: () => false });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'PUBLIC1', role: 'PAYMENT' }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', status: 429 });
    expect(overrides.sendPayment).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown deal', async () => {
    const overrides = deps({ getDeal: async () => null });

    await expect(
      payInvoiceFromWallet(overrides, { publicId: 'NOPE', role: 'PAYMENT' }),
    ).rejects.toBeInstanceOf(AppError);
  });
});
