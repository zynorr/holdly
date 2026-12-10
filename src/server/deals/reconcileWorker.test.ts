import { describe, expect, it } from 'vitest';
import { encryptPreimage, sha256PaymentHash } from '../fiber/preimage';
import { reconcileOnce, refreshDealFromFiber } from './reconcileWorker';
import { createVaultService } from './vaultService';
import { FakeFiberGateway, InMemoryVaultRepository, invoiceRecord } from './vaultTestSupport';

const ENCRYPTION = { key: Buffer.alloc(32, 7), keyVersion: 'v1-test' };
const NOW = new Date('2026-12-09T10:00:00Z');
const COMMITMENT = `0x${'11'.repeat(32)}`;
const BOND_KEY = Buffer.alloc(32, 5);
const BOND_HASH = sha256PaymentHash(BOND_KEY);
const RUSD_SCRIPT = {
  code_hash: '0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a',
  hash_type: 'type' as const,
  args: '0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b',
};

function setup() {
  const repo = new InMemoryVaultRepository();
  const gateway = new FakeFiberGateway();
  const service = createVaultService({
    repo,
    gateway,
    encryption: ENCRYPTION,
    now: () => NOW,
    config: { udtTypeScript: RUSD_SCRIPT },
  });
  return { repo, gateway, service };
}

function bondPreimage() {
  return encryptPreimage(BOND_KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
}

describe('reconcile worker', () => {
  it('refreshes remote invoice and TLC state before requesting the bond', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'LIVE_REFRESH',
      status: 'AWAITING_PAYMENT',
      invoices: [invoiceRecord('PAYMENT', COMMITMENT, { state: 'OPEN', tlcExpiryAt: null, receivedAt: null })],
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.channels = [
      {
        channel_id: `0x${'aa'.repeat(32)}`,
        funding_udt_type_script: RUSD_SCRIPT,
        pending_tlcs: [
          {
            id: 1n,
            amount: 105_000_000n,
            payment_hash: COMMITMENT,
            expiry: BigInt(NOW.getTime() + 10 * 24 * 60 * 60 * 1_000),
            status: 'Committed',
          },
        ],
      },
    ];

    const [outcome] = await reconcileOnce({
      repo,
      service,
      fiberGateway: gateway,
      rusdTypeScript: RUSD_SCRIPT,
      now: () => NOW,
    });

    expect(outcome?.decision).toMatchObject({ action: 'AWAITING_BOND', bondAction: 'REQUEST_FUNDING' });
    const deal = await repo.getDealByPublicId('LIVE_REFRESH');
    const payment = deal?.invoices.find((invoice) => invoice.role === 'PAYMENT');
    expect(payment?.state).toBe('RECEIVED');
    expect(payment?.receivedAt).toEqual(NOW);
    expect(payment?.tlcExpiryAt).toEqual(new Date(NOW.getTime() + 10 * 24 * 60 * 60 * 1_000));
    expect(deal?.status).toBe('AWAITING_BOND');
  });

  it('can refresh a deal snapshot without executing a decision', async () => {
    const { repo, gateway } = setup();
    const seeded = repo.seedDeal({
      publicId: 'REFRESH_ONLY',
      status: 'AWAITING_PAYMENT',
      invoices: [invoiceRecord('PAYMENT', COMMITMENT, { state: 'OPEN' })],
    });
    gateway.setStatus(COMMITMENT, 'Cancelled');

    const refreshed = await refreshDealFromFiber(seeded, repo, gateway, NOW, [], RUSD_SCRIPT);

    expect(refreshed.invoices[0]?.state).toBe('CANCELLED');
    expect((await repo.getDealByPublicId('REFRESH_ONLY'))?.invoices[0]?.state).toBe('CANCELLED');
  });

  it('issues the bond hold when the payment is received on a bonded deal', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'BOND1',
      status: 'AWAITING_PAYMENT',
      invoices: [invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' })],
    });
    gateway.setStatus(COMMITMENT, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision).toMatchObject({
      action: 'AWAITING_BOND',
      bondAction: 'REQUEST_FUNDING',
    });
    expect(outcome?.executed).toBe(true);
    const deal = await repo.getDealByPublicId('BOND1');
    expect(deal?.status).toBe('AWAITING_BOND');
    expect(deal?.bondStatus).toBe('AWAITING_FUNDING');
    expect(deal?.invoices.some((invoice) => invoice.role === 'BOND')).toBe(true);
  });

  it('locks funds when both holds are received', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'BOTH',
      status: 'AWAITING_BOND',
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' }),
        invoiceRecord('BOND', BOND_HASH, { state: 'RECEIVED' }),
      ],
      bondStatus: 'AWAITING_FUNDING',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision.action).toBe('FUNDS_LOCKED');
    const deal = await repo.getDealByPublicId('BOTH');
    expect(deal?.status).toBe('FUNDS_LOCKED');
    expect(deal?.bondStatus).toBe('FUNDED');
    expect(repo.events.map((event) => event.type)).toContain('BOTH_HOLDS_LOCKED');
  });

  it('refunds and seizes a funded bond after a missed delivery deadline', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'MISSED',
      status: 'FUNDS_LOCKED',
      deadlineAt: new Date('2026-12-01T10:00:00Z'),
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' }),
        invoiceRecord('BOND', BOND_HASH, {
          state: 'RECEIVED',
          encryptedPreimage: bondPreimage().ciphertext,
          keyVersion: 'v1-test',
        }),
      ],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision).toMatchObject({ action: 'REFUNDED', bondAction: 'SEIZE' });
    const deal = await repo.getDealByPublicId('MISSED');
    expect(deal?.status).toBe('REFUNDED');
    expect(deal?.bondStatus).toBe('SEIZED');
    const payment = deal?.invoices.find((invoice) => invoice.role === 'PAYMENT');
    const bond = deal?.invoices.find((invoice) => invoice.role === 'BOND');
    expect(payment?.state).toBe('CANCELLED');
    expect(bond?.state).toBe('PAID');
    expect(repo.ledger.map((entry) => entry.type)).toEqual(['BOND_SEIZURE', 'REFUND']);
  });

  it('releases a delivered deal after the payment settles', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'PAID',
      status: 'DELIVERED',
      deliverySubmitted: true,
      delivery: {
        fileName: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: 1,
        ciphertextHash: `0x${'44'.repeat(32)}`,
        plaintextHash: `0x${'55'.repeat(32)}`,
      },
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'PAID' }),
        invoiceRecord('BOND', BOND_HASH, { state: 'RECEIVED' }),
      ],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Paid');
    gateway.setStatus(BOND_HASH, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision).toMatchObject({ action: 'RELEASED', bondAction: 'RETURN' });
    const deal = await repo.getDealByPublicId('PAID');
    expect(deal?.status).toBe('RELEASED');
    expect(deal?.bondStatus).toBe('RETURNED');
    expect(gateway.invoices.get(BOND_HASH)).toBe('Cancelled');
  });

  it('auto-releases a delivered deal once the review window has elapsed', async () => {
    const { repo, gateway, service } = setup();
    const reviewKey = Buffer.alloc(32, 9);
    const reviewHash = sha256PaymentHash(reviewKey);
    const reviewPreimage = encryptPreimage(reviewKey, ENCRYPTION.key, ENCRYPTION.keyVersion);
    repo.seedDeal({
      publicId: 'REVIEW_WINDOW',
      status: 'DELIVERED',
      reviewWindowHours: 48,
      bondBps: 0,
      bondAmountMinor: 0n,
      deliverySubmitted: true,
      delivery: {
        fileName: 'handoff.zip',
        mimeType: 'application/zip',
        sizeBytes: 10,
        ciphertextHash: `0x${'44'.repeat(32)}`,
        plaintextHash: `0x${'55'.repeat(32)}`,
        deliveredAt: new Date(NOW.getTime() - 49 * 60 * 60 * 1_000),
      },
      invoices: [
        invoiceRecord('PAYMENT', reviewHash, {
          state: 'RECEIVED',
          receivedAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000),
          tlcExpiryAt: new Date(NOW.getTime() + 2 * 60 * 60 * 1_000),
          encryptedPreimage: reviewPreimage.ciphertext,
          keyVersion: reviewPreimage.keyVersion,
        }),
      ],
    });
    gateway.setStatus(reviewHash, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision).toMatchObject({ action: 'RELEASED' });
    const deal = await repo.getDealByPublicId('REVIEW_WINDOW');
    expect(deal?.status).toBe('RELEASED');
    expect(deal?.invoices[0]?.state).toBe('PAID');
  });


  it('alerts instead of refunding when a required bond disappeared', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'NOBOND',
      status: 'FUNDS_LOCKED',
      invoices: [invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' })],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Received');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision).toMatchObject({ action: 'ADMIN_ALERT', bondAction: 'ALERT' });
    expect(outcome?.executed).toBe(false);
    const deal = await repo.getDealByPublicId('NOBOND');
    expect(deal?.status).toBe('FUNDS_LOCKED');
    expect(repo.events.map((event) => event.type)).toContain('ADMIN_ALERT');
  });

  it('alerts when the bond settles before the payment decision', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({
      publicId: 'EARLYBOND',
      status: 'AWAITING_BOND',
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' }),
        invoiceRecord('BOND', BOND_HASH, { state: 'PAID' }),
      ],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Paid');

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision.action).toBe('ADMIN_ALERT');
    expect(outcome?.executed).toBe(false);
    expect(repo.events.map((event) => event.type)).toContain('ADMIN_ALERT');
  });

  it('reports NOOP for a deal without a payment invoice', async () => {
    const { repo, service } = setup();
    repo.seedDeal({ publicId: 'DRAFT1', status: 'DRAFT' });

    const [outcome] = await reconcileOnce({ repo, service, now: () => NOW });

    expect(outcome?.decision.action).toBe('NOOP');
    expect(outcome?.note).toBe('no payment invoice yet');
  });

});
