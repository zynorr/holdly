import { describe, expect, it, vi } from 'vitest';
import type {
  FiberChannel,
  FiberInvoiceResult,
  FiberNewInvoiceResult,
  NewInvoiceParams,
} from './client';
import {
  cancelHoldInvoice,
  createHoldInvoice,
  inspectHoldInvoice,
  settleHoldInvoice,
  type CreateHoldInvoiceInput,
  type FiberGateway,
} from './holdInvoice';
import { decryptPreimage, encryptPreimage, sha256PaymentHash, toHexPrefixed } from './preimage';

const KEY = Buffer.alloc(32, 0x11);
const PREIMAGE = Buffer.alloc(32, 0x22);
const HASH = sha256PaymentHash(PREIMAGE);
const EXPIRY_MS = 1_767_225_600_000;

const RUSD_SCRIPT = {
  code_hash: '0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a',
  hash_type: 'type' as const,
  args: '0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b',
};

const BASE_INPUT: CreateHoldInvoiceInput = {
  amountBaseUnits: 100_000_000n,
  description: 'Holdly RUSD spike',
  paymentWindowSeconds: 600,
  finalExpiryDeltaMs: 604_800_000n,
  udtTypeScript: RUSD_SCRIPT,
  encryptionKey: KEY,
  keyVersion: 'v1',
};

function invoice(status: FiberInvoiceResult['status']): FiberInvoiceResult {
  return { invoice_address: `fibt1${status.toLowerCase()}`, invoice: {}, status };
}

function makeGateway(overrides: Partial<FiberGateway> = {}): FiberGateway {
  return {
    newInvoice: vi.fn(async (_params: NewInvoiceParams): Promise<FiberNewInvoiceResult> => ({
      invoice_address: 'fibt1created',
      invoice: {},
    })),
    getInvoice: vi.fn(async () => invoice('Received')),
    listChannels: vi.fn(async () => []),
    settleInvoice: vi.fn(async () => undefined),
    cancelInvoice: vi.fn(async () => invoice('Cancelled')),
    ...overrides,
  };
}

describe('Fiber hold-invoice lifecycle', () => {
  it('creates a SHA-256 Fibt invoice and stores only the encrypted preimage', async () => {
    const newInvoice = vi.fn(async (_params: NewInvoiceParams): Promise<FiberNewInvoiceResult> => ({
      invoice_address: 'fibt1created',
      invoice: {},
    }));
    const gateway = makeGateway({ newInvoice });

    const created = await createHoldInvoice(BASE_INPUT, gateway);

    expect(created.paymentHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(created.invoiceAddress).toBe('fibt1created');
    expect(created.keyVersion).toBe('v1');
    expect(created.encryptedPreimage).not.toContain(PREIMAGE.toString('hex'));

    const params = newInvoice.mock.calls[0]?.[0];
    expect(params).toMatchObject({
      amount: 100_000_000n,
      currency: 'Fibt',
      description: 'Holdly RUSD spike',
      hashAlgorithm: 'sha256',
      expirySeconds: 600,
      finalExpiryDeltaMs: 604_800_000n,
      udtTypeScript: RUSD_SCRIPT,
    });
    expect(params?.paymentHash).toBe(created.paymentHash);

    const preimage = decryptPreimage(created.encryptedPreimage, KEY);
    expect(sha256PaymentHash(preimage)).toBe(created.paymentHash);
  });

  it('rejects final deltas outside the Fiber v0.10.1 inclusive bounds', async () => {
    const gateway = makeGateway();

    await expect(
      createHoldInvoice({ ...BASE_INPUT, finalExpiryDeltaMs: 9_599_999n }, gateway),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(
      createHoldInvoice({ ...BASE_INPUT, finalExpiryDeltaMs: 1_209_600_001n }, gateway),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(gateway.newInvoice).not.toHaveBeenCalled();
  });

  it('accepts the exact minimum and maximum final deltas', async () => {
    const gateway = makeGateway();

    await expect(
      createHoldInvoice({ ...BASE_INPUT, finalExpiryDeltaMs: 9_600_000n }, gateway),
    ).resolves.toBeTruthy();
    await expect(
      createHoldInvoice({ ...BASE_INPUT, finalExpiryDeltaMs: 1_209_600_000n }, gateway),
    ).resolves.toBeTruthy();
  });

  it('rejects a non-positive amount or payment window', async () => {
    const gateway = makeGateway();

    await expect(
      createHoldInvoice({ ...BASE_INPUT, amountBaseUnits: 0n }, gateway),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(
      createHoldInvoice({ ...BASE_INPUT, paymentWindowSeconds: 0 }, gateway),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(gateway.newInvoice).not.toHaveBeenCalled();
  });

  it('settles a Received invoice with the decrypted preimage and confirms Paid', async () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    const getInvoice = vi
      .fn()
      .mockResolvedValueOnce(invoice('Received'))
      .mockResolvedValueOnce(invoice('Paid'));
    const settleInvoice = vi.fn(async () => undefined);
    const gateway = makeGateway({ getInvoice, settleInvoice });

    const result = await settleHoldInvoice({
      paymentHash: HASH,
      encryptedPreimage: encrypted.ciphertext,
      encryptionKey: KEY,
      gateway,
    });

    expect(result.status).toBe('Paid');
    expect(settleInvoice).toHaveBeenCalledWith(HASH, toHexPrefixed(PREIMAGE));
  });

  it('refuses to settle an invoice that is not Received', async () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    const settleInvoice = vi.fn(async () => undefined);
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Open')),
      settleInvoice,
    });

    await expect(
      settleHoldInvoice({
        paymentHash: HASH,
        encryptedPreimage: encrypted.ciphertext,
        encryptionKey: KEY,
        gateway,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(settleInvoice).not.toHaveBeenCalled();
  });

  it('does not call settle when the stored preimage cannot be decrypted', async () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    const settleInvoice = vi.fn(async () => undefined);
    const gateway = makeGateway({ settleInvoice });

    await expect(
      settleHoldInvoice({
        paymentHash: HASH,
        encryptedPreimage: encrypted.ciphertext,
        encryptionKey: Buffer.alloc(32, 0x33),
        gateway,
      }),
    ).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(settleInvoice).not.toHaveBeenCalled();
  });

  it('reports SETTLEMENT_PENDING when Fiber stays Received after settlement', async () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    const getInvoice = vi.fn(async () => invoice('Received'));
    const gateway = makeGateway({ getInvoice });

    await expect(
      settleHoldInvoice({
        paymentHash: HASH,
        encryptedPreimage: encrypted.ciphertext,
        encryptionKey: KEY,
        gateway,
        sleep: async () => {},
        maxAttempts: 3,
      }),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_PENDING' });
    expect(getInvoice).toHaveBeenCalledTimes(4);
  });

  it('treats an already-Paid invoice as an idempotent settlement success', async () => {
    const settleInvoice = vi.fn(async () => undefined);
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Paid')),
      settleInvoice,
    });

    const result = await settleHoldInvoice({
      paymentHash: HASH,
      encryptedPreimage: 'unused',
      encryptionKey: KEY,
      gateway,
    });

    expect(result.status).toBe('Paid');
    expect(settleInvoice).not.toHaveBeenCalled();
  });

  it('rejects a decrypted preimage that does not match the payment hash', async () => {
    const otherPreimage = Buffer.alloc(32, 0x44);
    const encrypted = encryptPreimage(otherPreimage, KEY, 'v1');
    const settleInvoice = vi.fn(async () => undefined);
    const gateway = makeGateway({ settleInvoice });

    await expect(
      settleHoldInvoice({
        paymentHash: HASH,
        encryptedPreimage: encrypted.ciphertext,
        encryptionKey: KEY,
        gateway,
      }),
    ).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(settleInvoice).not.toHaveBeenCalled();
  });

  it('cancels a Received invoice and confirms Cancelled', async () => {
    const cancelInvoice = vi.fn(async () => invoice('Cancelled'));
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Received')),
      cancelInvoice,
    });

    const result = await cancelHoldInvoice({ paymentHash: HASH, gateway });

    expect(result.status).toBe('Cancelled');
    expect(cancelInvoice).toHaveBeenCalledWith(HASH);
  });

  it('refuses to cancel a Paid invoice', async () => {
    const cancelInvoice = vi.fn(async () => invoice('Cancelled'));
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Paid')),
      cancelInvoice,
    });

    await expect(cancelHoldInvoice({ paymentHash: HASH, gateway })).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });
    expect(cancelInvoice).not.toHaveBeenCalled();
  });

  it('treats an already-Cancelled invoice as an idempotent refund confirmation', async () => {
    const cancelInvoice = vi.fn(async () => invoice('Cancelled'));
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Cancelled')),
      cancelInvoice,
    });

    const result = await cancelHoldInvoice({ paymentHash: HASH, gateway });

    expect(result.status).toBe('Cancelled');
    expect(cancelInvoice).not.toHaveBeenCalled();
  });

  it('reads the pending TLC expiry for the invoice', async () => {
    const channel: FiberChannel = {
      channel_id: `0x${'01'.repeat(32)}`,
      funding_udt_type_script: null,
      pending_tlcs: [
        {
          id: 1n,
          amount: 100_000_000n,
          payment_hash: HASH,
          expiry: BigInt(EXPIRY_MS),
        },
      ],
    };
    const gateway = makeGateway({
      getInvoice: vi.fn(async () => invoice('Received')),
      listChannels: vi.fn(async () => [channel]),
    });

    const result = await inspectHoldInvoice({ paymentHash: HASH, gateway });

    expect(result.invoice.status).toBe('Received');
    expect(result.tlcExpiryAt).toEqual(new Date(EXPIRY_MS));
  });
});
