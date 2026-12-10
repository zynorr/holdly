import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { encryptDeliveryFile } from '../delivery/encryptedDelivery';
import { MAX_DELIVERY_CIPHERTEXT_BYTES, type DeliveryArtifactStore } from '../delivery/artifactStore';
import { decryptPreimage, encryptPreimage, sha256PaymentHash } from '../fiber/preimage';
import { createVaultService } from './vaultService';
import { FakeFiberGateway, InMemoryVaultRepository, invoiceRecord } from './vaultTestSupport';

const ENCRYPTION = { key: Buffer.alloc(32, 7), keyVersion: 'v1-test' };
const KEY = Buffer.alloc(32, 9);
const KEY_HEX = `0x${KEY.toString('hex')}`;
const COMMITMENT = `0x${createHash('sha256').update(KEY).digest('hex')}`;
const BOND_KEY = Buffer.alloc(32, 5);
const BOND_HASH = sha256PaymentHash(BOND_KEY);
const NOW = new Date('2026-12-09T10:00:00Z');
const PAYMENT_TLC = new Date('2026-12-20T10:00:00Z');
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

async function markPaymentReceived(
  repo: InMemoryVaultRepository,
  gateway: FakeFiberGateway,
  publicId: string,
) {
  const deal = await repo.getDealByPublicId(publicId);
  const payment = deal?.invoices.find((invoice) => invoice.role === 'PAYMENT');
  if (!payment) throw new Error('payment invoice missing in fixture');
  gateway.setStatus(payment.paymentHash, 'Received');
  await repo.updateInvoice(payment.paymentHash, {
    state: 'RECEIVED',
    receivedAt: NOW,
    tlcExpiryAt: PAYMENT_TLC,
  });
  return payment;
}

describe('vaultService payment and bond holds', () => {
  it('fails closed for an RUSD deal when no UDT type script is configured', async () => {
    const repo = new InMemoryVaultRepository();
    const gateway = new FakeFiberGateway();
    const service = createVaultService({ repo, gateway, encryption: ENCRYPTION, now: () => NOW });
    repo.seedDeal({ publicId: 'RUSD_UNCONFIGURED', status: 'DRAFT' });

    await expect(
      service.issuePaymentHold('RUSD_UNCONFIGURED', { deliveryKeyCommitment: COMMITMENT }),
    ).rejects.toMatchObject({
      code: 'INTERNAL',
      message: expect.stringContaining('FIBER_RUSD_TYPE_SCRIPT'),
    });
    expect(gateway.newInvoices).toHaveLength(0);
  });

  it('issues a commitment-first payment hold at the buyer total', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({ publicId: 'DEAL1', status: 'DRAFT' });

    const vault = await service.issuePaymentHold('DEAL1', {
      deliveryKeyCommitment: COMMITMENT,
    });

    expect(vault.status).toBe('AWAITING_PAYMENT');
    expect(vault.paymentInvoice).toMatchObject({
      role: 'PAYMENT',
      paymentHash: COMMITMENT,
      state: 'OPEN',
      settlementAsset: 'RUSD',
      amountBaseUnits: '78375000000',
    });
    expect(gateway.newInvoices).toHaveLength(1);
    expect(gateway.newInvoices[0]).toMatchObject({
      hashAlgorithm: 'sha256',
      paymentHash: COMMITMENT,
      amount: 78_375_000_000n,
    });
    expect(repo.events.map((event) => event.type)).toContain('PAYMENT_HOLD_ISSUED');
  });

  it('rejects a commitment that is not a 32-byte SHA-256 hash', async () => {
    const { repo, service } = setup();
    repo.seedDeal({ publicId: 'DEAL1', status: 'DRAFT' });

    await expect(
      service.issuePaymentHold('DEAL1', { deliveryKeyCommitment: '0xdeadbeef' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects a second payment hold with a different commitment', async () => {
    const { repo, service } = setup();
    repo.seedDeal({ publicId: 'DEAL1', status: 'DRAFT' });
    await service.issuePaymentHold('DEAL1', { deliveryKeyCommitment: COMMITMENT });

    await expect(
      service.issuePaymentHold('DEAL1', { deliveryKeyCommitment: `0x${'33'.repeat(32)}` }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  });

  it('issues the bond hold only after the payment is received', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({ publicId: 'DEAL1', status: 'DRAFT' });
    await service.issuePaymentHold('DEAL1', { deliveryKeyCommitment: COMMITMENT });

    await expect(service.requestBondHold('DEAL1')).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });

    await markPaymentReceived(repo, gateway, 'DEAL1');
    const vault = await service.requestBondHold('DEAL1');

    expect(vault.status).toBe('AWAITING_BOND');
    expect(vault.bondStatus).toBe('AWAITING_FUNDING');
    expect(vault.bondInvoice).toMatchObject({
      role: 'BOND',
      state: 'OPEN',
      settlementAsset: 'RUSD',
      amountBaseUnits: '11250000000',
    });
    // min(payment received + 24h, hold deadline - 1h)
    expect(vault.bondFundingDeadlineAt).toBe('2026-12-10T10:00:00.000Z');
    expect(gateway.newInvoices).toHaveLength(2);
  });

  it('uses native CKB shannons for a CKB deal and omits the UDT script', async () => {
    const { repo, gateway, service } = setup();
    repo.seedDeal({ publicId: 'CKB_DEAL', status: 'DRAFT', settlementAsset: 'CKB', amountMinor: 100n });

    const vault = await service.issuePaymentHold('CKB_DEAL', {
      deliveryKeyCommitment: COMMITMENT,
    });

    expect(vault.settlementAsset).toBe('CKB');
    expect(vault.paymentInvoice).toMatchObject({
      settlementAsset: 'CKB',
      amountBaseUnits: '105000000',
    });
    expect(gateway.newInvoices[0]).toMatchObject({ amount: 105_000_000n, udtTypeScript: undefined });

    await markPaymentReceived(repo, gateway, 'CKB_DEAL');
    const bondVault = await service.requestBondHold('CKB_DEAL');
    expect(bondVault.bondInvoice).toMatchObject({
      settlementAsset: 'CKB',
      amountBaseUnits: '15000000',
    });
    expect(gateway.newInvoices[1]).toMatchObject({ amount: 15_000_000n, udtTypeScript: undefined });
  });
});

describe('vaultService encrypted delivery', () => {
  function seedLockedDeal(
    status: 'FUNDS_LOCKED' | 'AWAITING_BOND' = 'FUNDS_LOCKED',
    artifactStore?: DeliveryArtifactStore,
  ) {
    const repo = new InMemoryVaultRepository();
    const gateway = new FakeFiberGateway();
    repo.seedDeal({
      publicId: 'LOCKED',
      status,
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' }),
        invoiceRecord('BOND', BOND_HASH, { state: 'RECEIVED' }),
      ],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');
    const service = createVaultService({
      repo,
      gateway,
      encryption: ENCRYPTION,
      now: () => NOW,
      artifactStore,
    });
    return { repo, gateway, service };
  }

  function manifestFor(key: Buffer) {
    return encryptDeliveryFile({
      plaintext: Buffer.from('final deliverable'),
      key,
      paymentHash: `0x${createHash('sha256').update(key).digest('hex')}`,
      fileName: 'deliverable.zip',
      mimeType: 'application/zip',
      iv: Buffer.alloc(12, 3),
    }).manifest;
  }

  it('verifies the key commitment and stores the key encrypted only', async () => {
    const { repo, service } = seedLockedDeal();

    const vault = await service.submitDelivery('LOCKED', {
      deliveryKey: KEY_HEX,
      manifest: manifestFor(KEY),
    });

    expect(vault.status).toBe('DELIVERED');
    expect(vault.deliveryKeyStatus).toBe('COMMITTED');
    expect(vault.delivery).toMatchObject({ fileName: 'deliverable.zip' });

    const deal = await repo.getDealByPublicId('LOCKED');
    const payment = deal?.invoices.find((invoice) => invoice.role === 'PAYMENT');
    expect(payment?.encryptedPreimage).toMatch(/^v1:/);
    expect(payment?.keyVersion).toBe('v1-test');
    expect(decryptPreimage(payment?.encryptedPreimage as string, ENCRYPTION.key)).toEqual(KEY);
  });

  it('rejects a key that does not hash to the committed payment hash', async () => {
    const { service } = seedLockedDeal();

    await expect(
      service.submitDelivery('LOCKED', {
        deliveryKey: KEY_HEX,
        manifest: manifestFor(Buffer.alloc(32, 4)),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('refuses delivery before both holds are funded', async () => {
    const { service } = seedLockedDeal('AWAITING_BOND');

    await expect(
      service.submitDelivery('LOCKED', {
        deliveryKey: KEY_HEX,
        manifest: manifestFor(KEY),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('allows only one of two concurrent deliveries', async () => {
    const { repo, service } = seedLockedDeal();

    const results = await Promise.allSettled([
      service.submitDelivery('LOCKED', { deliveryKey: KEY_HEX, manifest: manifestFor(KEY) }),
      service.submitDelivery('LOCKED', { deliveryKey: KEY_HEX, manifest: manifestFor(KEY) }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(repo.deliveries).toHaveLength(1);
  });

  it('rejects a second delivery for the same deal', async () => {
    const { service } = seedLockedDeal();

    await service.submitDelivery('LOCKED', { deliveryKey: KEY_HEX, manifest: manifestFor(KEY) });

    await expect(
      service.submitDelivery('LOCKED', { deliveryKey: KEY_HEX, manifest: manifestFor(KEY) }),
    ).rejects.toMatchObject({
      code: 'INVALID_STATE',
      message: expect.stringContaining('already exists'),
    });
  });

  it('rejects manifests that exceed the plaintext or ciphertext caps', async () => {
    const { service } = seedLockedDeal();
    const manifest = manifestFor(KEY);

    await expect(
      service.submitDelivery('LOCKED', {
        deliveryKey: KEY_HEX,
        manifest: { ...manifest, sizeBytes: 10 * 1024 * 1024 + 1 },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('plaintext') });

    await expect(
      service.submitDelivery('LOCKED', {
        deliveryKey: KEY_HEX,
        manifest: { ...manifest, ciphertextBytes: MAX_DELIVERY_CIPHERTEXT_BYTES + 1 },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: expect.stringContaining('encrypted deliverable') });
  });

  it('requires ciphertext when artifact storage is configured', async () => {
    const store: DeliveryArtifactStore = {
      async put() {
        return 'unused.bin';
      },
      async get() {
        return Buffer.alloc(0);
      },
    };
    const { service } = seedLockedDeal('FUNDS_LOCKED', store);

    await expect(
      service.submitDelivery('LOCKED', { deliveryKey: KEY_HEX, manifest: manifestFor(KEY) }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.stringContaining('ciphertextBase64 is required'),
    });
  });

  it('leaves the deal locked when artifact storage rejects the ciphertext', async () => {
    const store: DeliveryArtifactStore = {
      async put() {
        throw new Error('storage rejected the object');
      },
      async get() {
        return Buffer.alloc(0);
      },
    };
    const { repo, service } = seedLockedDeal('FUNDS_LOCKED', store);

    await expect(
      service.submitDelivery('LOCKED', {
        deliveryKey: KEY_HEX,
        manifest: { ...manifestFor(KEY), ciphertextBytes: 3 },
        ciphertextBase64: 'AAAA',
      }),
    ).rejects.toThrow('storage rejected the object');

    const deal = await repo.getDealByPublicId('LOCKED');
    expect(deal?.status).toBe('FUNDS_LOCKED');
    expect(deal?.deliverySubmitted).toBe(false);
  });
});

describe('vaultService release and refund', () => {
  function seedDelivered() {
    const repo = new InMemoryVaultRepository();
    const gateway = new FakeFiberGateway();
    const paymentPreimage = encryptPreimage(KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
    const bondPreimage = encryptPreimage(BOND_KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
    repo.seedDeal({
      publicId: 'DONE',
      status: 'DELIVERED',
      deliverySubmitted: true,
      delivery: {
        fileName: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: 10,
        ciphertextHash: `0x${'44'.repeat(32)}`,
        plaintextHash: `0x${'55'.repeat(32)}`,
      },
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, {
          state: 'RECEIVED',
          encryptedPreimage: paymentPreimage.ciphertext,
          keyVersion: paymentPreimage.keyVersion,
        }),
        invoiceRecord('BOND', BOND_HASH, {
          state: 'RECEIVED',
          encryptedPreimage: bondPreimage.ciphertext,
          keyVersion: bondPreimage.keyVersion,
        }),
      ],
      bondStatus: 'FUNDED',
      deliveryKeyStatus: 'COMMITTED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');
    const service = createVaultService({ repo, gateway, encryption: ENCRYPTION, now: () => NOW, config: { udtTypeScript: RUSD_SCRIPT } });
    return { repo, gateway, service };
  }

  it('settles the payment, returns the bond, and reveals the key', async () => {
    const { repo, gateway, service } = seedDelivered();

    const vault = await service.release('DONE');

    expect(vault.status).toBe('RELEASED');
    expect(vault.bondStatus).toBe('RETURNED');
    expect(vault.deliveryKeyStatus).toBe('REVEALED');
    expect(gateway.invoices.get(COMMITMENT)).toBe('Paid');
    expect(gateway.invoices.get(BOND_HASH)).toBe('Cancelled');
    expect(repo.ledger.map((entry) => entry.type)).toEqual(['CREATOR_PAYABLE', 'BOND_RETURN']);
  });

  it('reveals the delivery key only after settlement', async () => {
    const { service } = seedDelivered();

    await expect(service.revealDeliveryKey('DONE')).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });

    await service.release('DONE');
    const revealed = await service.revealDeliveryKey('DONE');
    expect(revealed.deliveryKey).toBe(KEY_HEX);
  });

  it('refuses release before delivery', async () => {
    const { repo, service } = setup();
    repo.seedDeal({ publicId: 'EARLY', status: 'FUNDS_LOCKED' });

    await expect(service.release('EARLY')).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('refunds the payment and returns a funded bond', async () => {
    const { repo, gateway, service } = seedDelivered();

    const vault = await service.refund('DONE');

    expect(vault.status).toBe('REFUNDED');
    expect(vault.bondStatus).toBe('RETURNED');
    expect(gateway.invoices.get(COMMITMENT)).toBe('Cancelled');
    expect(gateway.invoices.get(BOND_HASH)).toBe('Cancelled');
    expect(repo.ledger.find((entry) => entry.type === 'REFUND')?.amountMinor).toBe(78_375n);
  });

  it('is idempotent when the deal is already refunded', async () => {
    const { repo, service } = seedDelivered();
    await service.refund('DONE');

    const again = await service.refund('DONE');

    expect(again.status).toBe('REFUNDED');
    expect(repo.ledger.filter((entry) => entry.type === 'REFUND')).toHaveLength(1);
  });

  it('refuses to refund an already-paid payment hold', async () => {
    const { gateway, service } = seedDelivered();
    await gateway.settleInvoice(COMMITMENT);

    await expect(service.refund('DONE')).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });
});

describe('vaultService bond seizure and projection', () => {
  function seedOverdue() {
    const repo = new InMemoryVaultRepository();
    const gateway = new FakeFiberGateway();
    const bondPreimage = encryptPreimage(BOND_KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
    repo.seedDeal({
      publicId: 'LATE',
      status: 'FUNDS_LOCKED',
      deadlineAt: new Date('2026-12-01T10:00:00Z'),
      deliverySubmitted: false,
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, { state: 'RECEIVED' }),
        invoiceRecord('BOND', BOND_HASH, {
          state: 'RECEIVED',
          encryptedPreimage: bondPreimage.ciphertext,
          keyVersion: bondPreimage.keyVersion,
        }),
      ],
      bondStatus: 'FUNDED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');
    const service = createVaultService({ repo, gateway, encryption: ENCRYPTION, now: () => NOW, config: { udtTypeScript: RUSD_SCRIPT } });
    return { repo, gateway, service };
  }

  it('seizes the bond after the missed deadline and pays the buyer separately', async () => {
    const { repo, gateway, service } = seedOverdue();

    const seized = await service.seizeBond('LATE');
    expect(seized.bondStatus).toBe('SEIZED');
    expect(gateway.invoices.get(BOND_HASH)).toBe('Paid');
    expect(repo.ledger.map((entry) => entry.type)).toEqual(['BOND_SEIZURE']);

    const paid = await service.payBondToBuyer('LATE', 'fiber:buyer-invoice');
    expect(paid.bondStatus).toBe('SEIZURE_PAID');
    expect(gateway.payouts).toEqual([
      { invoice: 'fiber:buyer-invoice', udtTypeScript: RUSD_SCRIPT },
    ]);
    expect(repo.ledger.map((entry) => entry.type)).toEqual(['BOND_SEIZURE', 'BOND_PAYOUT']);
  });

  it('keeps the bond SEIZED when the buyer payout is not yet successful', async () => {
    const { repo, gateway, service } = seedOverdue();
    await service.seizeBond('LATE');
    gateway.payoutStatus = 'Inflight';

    await expect(
      service.payBondToBuyer('LATE', 'fiber:buyer-invoice'),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_PENDING' });

    const deal = await repo.getDealByPublicId('LATE');
    expect(deal?.bondStatus).toBe('SEIZED');
  });

  it('is idempotent when the bond is already seized', async () => {
    const { repo, service } = seedOverdue();
    await service.seizeBond('LATE');

    const again = await service.seizeBond('LATE');

    expect(again.bondStatus).toBe('SEIZED');
    expect(repo.ledger.filter((entry) => entry.type === 'BOND_SEIZURE')).toHaveLength(1);
  });

  it('hides preimages from the read projection', async () => {
    const { repo, service } = seedOverdue();
    repo.seedDeal({
      publicId: 'READ',
      status: 'DELIVERED',
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, {
          state: 'RECEIVED',
          encryptedPreimage: encryptPreimage(KEY, ENCRYPTION.key, ENCRYPTION.keyVersion).ciphertext,
        }),
      ],
    });

    const vault = await service.getVault('READ');
    expect(JSON.stringify(vault)).not.toContain('v1:');
    expect(vault.paymentInvoice).toMatchObject({ state: 'RECEIVED' });
  });
});



describe('vaultService disputes', () => {
  function seedDisputable() {
    const repo = new InMemoryVaultRepository();
    const gateway = new FakeFiberGateway();
    const paymentPreimage = encryptPreimage(KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
    const bondPreimage = encryptPreimage(BOND_KEY, ENCRYPTION.key, ENCRYPTION.keyVersion);
    repo.seedDeal({
      publicId: 'DISPUTE',
      status: 'DELIVERED',
      deliverySubmitted: true,
      delivery: {
        fileName: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: 10,
        ciphertextHash: `0x${'44'.repeat(32)}`,
        plaintextHash: `0x${'55'.repeat(32)}`,
      },
      invoices: [
        invoiceRecord('PAYMENT', COMMITMENT, {
          state: 'RECEIVED',
          encryptedPreimage: paymentPreimage.ciphertext,
          keyVersion: paymentPreimage.keyVersion,
        }),
        invoiceRecord('BOND', BOND_HASH, {
          state: 'RECEIVED',
          encryptedPreimage: bondPreimage.ciphertext,
          keyVersion: bondPreimage.keyVersion,
        }),
      ],
      bondStatus: 'FUNDED',
      deliveryKeyStatus: 'COMMITTED',
    });
    gateway.setStatus(COMMITMENT, 'Received');
    gateway.setStatus(BOND_HASH, 'Received');
    const service = createVaultService({
      repo,
      gateway,
      encryption: ENCRYPTION,
      now: () => NOW,
      config: { udtTypeScript: RUSD_SCRIPT },
    });
    return { repo, gateway, service };
  }

  it('opens one dispute for delivered work and keeps funds locked', async () => {
    const { repo, service } = seedDisputable();

    const vault = await service.openDispute('DISPUTE', { reason: 'The logo files are missing.' });

    expect(vault.status).toBe('DISPUTED');
    expect(vault.dispute).toMatchObject({ reason: 'The logo files are missing.', status: 'OPEN' });
    expect(await repo.getDispute('id-DISPUTE')).toMatchObject({ status: 'OPEN' });

    const again = await service.openDispute('DISPUTE', { reason: 'Ignored duplicate reason.' });
    expect(again.status).toBe('DISPUTED');
    expect(repo.events.filter((event) => event.type === 'DISPUTE_OPENED')).toHaveLength(1);
  });

  it('stores buyer evidence with the dispute and exposes it in the projection', async () => {
    const { repo, service } = seedDisputable();
    const evidence = 'https://example.test/evidence/brief-v2.pdf';

    const vault = await service.openDispute('DISPUTE', {
      reason: 'Delivered files do not match the agreed brief.',
      evidence,
    });

    expect(vault.dispute).toMatchObject({ evidence });
    expect(await repo.getDispute('id-DISPUTE')).toMatchObject({ evidence });
  });

  it('refuses disputes before delivery and for short reasons', async () => {
    const { repo, service } = seedDisputable();
    repo.seedDeal({ publicId: 'EARLY', status: 'AWAITING_PAYMENT', creatorId: 'creator-1' });

    await expect(service.openDispute('EARLY', { reason: 'not delivered' })).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });
    await expect(service.openDispute('DISPUTE', { reason: 'short' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('resolves a dispute by release and records the outcome', async () => {
    const { repo, service } = seedDisputable();
    await service.openDispute('DISPUTE', { reason: 'The logo files are missing.' });

    const vault = await service.resolveDispute('DISPUTE', {
      resolution: 'release',
      note: 'Creator supplied the missing files.',
      operator: 'operator-1',
    });

    expect(vault.status).toBe('RELEASED');
    expect(await repo.getDispute('id-DISPUTE')).toMatchObject({
      status: 'RESOLVED_RELEASE',
      resolvedBy: 'operator-1',
    });
    expect(repo.events.map((event) => event.type)).toContain('DISPUTE_RESOLVED');
  });

  it('resolves a dispute by refund and refuses a second resolution', async () => {
    const { repo, service } = seedDisputable();
    await service.openDispute('DISPUTE', { reason: 'The logo files are missing.' });

    const vault = await service.resolveDispute('DISPUTE', { resolution: 'refund', operator: 'operator-1' });
    expect(vault.status).toBe('REFUNDED');
    expect(await repo.getDispute('id-DISPUTE')).toMatchObject({ status: 'RESOLVED_REFUND' });

    await expect(
      service.resolveDispute('DISPUTE', { resolution: 'release', operator: 'operator-1' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
  });
});


