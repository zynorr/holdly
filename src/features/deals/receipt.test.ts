import { describe, expect, it } from 'vitest';
import type { ApiDeal, VaultProjection } from '../../lib/api';
import { buildLiveReceipt } from './receipt';

const deal: ApiDeal = {
  id: 'deal-id',
  publicId: 'PUBLIC1',
  creatorId: 'creator-id',
  title: 'Brand identity',
  description: 'Logo and guide',
  amountMinor: '10000',
  currency: 'USD',
  settlementAsset: 'CKB',
  buyerEmail: 'buyer@example.test',
  buyerName: 'Buyer',
  deadlineAt: '2026-12-20T00:00:00.000Z',
  reviewWindowHours: 48,
  status: 'RELEASED',
  bondBps: 1500,
  bondAmountMinor: '1500',
  bondStatus: 'RETURNED',
  deliveryKeyStatus: 'REVEALED',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
};

function vault(overrides: Partial<VaultProjection> = {}): VaultProjection {
  return {
    publicId: 'PUBLIC1',
    status: 'RELEASED',
    amountMinor: '10000',
    settlementAsset: 'CKB',
    bondBps: 1500,
    bondAmountMinor: '1500',
    bondStatus: 'RETURNED',
    bondFundingDeadlineAt: null,
    deliveryKeyStatus: 'REVEALED',
    deliveryDeadlineAt: '2026-12-20T00:00:00.000Z',
    paymentInvoice: {
      role: 'PAYMENT',
      paymentHash: `0x${'11'.repeat(32)}`,
      invoiceString: 'fibt1…',
      settlementAsset: 'CKB',
      amountBaseUnits: '104500000',
      state: 'PAID',
      expiresAt: null,
      receivedAt: '2026-12-10T01:00:00.000Z',
      tlcExpiryAt: null,
      holdDeadlineAt: null,
    },
    bondInvoice: {
      role: 'BOND',
      paymentHash: `0x${'22'.repeat(32)}`,
      invoiceString: 'fibt1…',
      settlementAsset: 'CKB',
      amountBaseUnits: '15000000',
      state: 'PAID',
      expiresAt: null,
      receivedAt: '2026-12-10T02:00:00.000Z',
      tlcExpiryAt: null,
      holdDeadlineAt: null,
    },
    delivery: {
      fileName: 'brand.zip',
      mimeType: 'application/zip',
      sizeBytes: 2048,
      ciphertextHash: `0x${'33'.repeat(32)}`,
      plaintextHash: `0x${'44'.repeat(32)}`,
      ciphertextStored: true,
      manifest: null,
    },
    dispute: null,
    ...overrides,
  };
}

describe('buildLiveReceipt', () => {
  it('maps modelled fees and the actual invoice records', () => {
    const receipt = buildLiveReceipt(deal, vault());

    expect(receipt.grossCents).toBe(10_000);
    expect(receipt.buyerFeeCents).toBe(450);
    expect(receipt.buyerTotalCents).toBe(10_450);
    expect(receipt.creatorEscrowFeeCents).toBe(300);
    expect(receipt.creatorNetCents).toBe(9_700);
    expect(receipt.bondCents).toBe(1_500);
    expect(receipt.payment).toMatchObject({ state: 'PAID', amountBaseUnits: '104500000' });
    expect(receipt.bond).toMatchObject({ state: 'PAID', amountBaseUnits: '15000000' });
    expect(receipt.delivery?.fileName).toBe('brand.zip');
  });

  it('handles a deal without invoices or delivery yet', () => {
    const receipt = buildLiveReceipt(
      { ...deal, status: 'DRAFT', bondStatus: 'NONE' },
      vault({ status: 'DRAFT', paymentInvoice: null, bondInvoice: null, delivery: null }),
    );

    expect(receipt.payment).toBeNull();
    expect(receipt.bond).toBeNull();
    expect(receipt.delivery).toBeNull();
    expect(receipt.status).toBe('DRAFT');
  });
});
