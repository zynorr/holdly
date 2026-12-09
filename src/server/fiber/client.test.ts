import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../errors';
import {
  cancelInvoice,
  checkFiberHealth,
  fiberRpc,
  findPendingTlcExpiryAt,
  getInvoice,
  getNodeInfo,
  getPayment,
  invoiceAssetKind,
  parseInvoice,
  newInvoice,
  sendPayment,
  settleInvoice,
  toAppInvoiceState,
} from './client';

const HASH = `0x${'ab'.repeat(32)}`;
const PREIMAGE = `0x${'cd'.repeat(32)}`;
const RUSD_SCRIPT = {
  code_hash: '0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a',
  hash_type: 'type' as const,
  args: '0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b',
};

function jsonResponse(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  };
}

function rpcResult(result: unknown) {
  return { jsonrpc: '2.0', id: 1, result };
}

function rpcError(code: number, message: string) {
  return { jsonrpc: '2.0', id: 1, error: { code, message } };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Fiber JSON-RPC client', () => {
  it('sends an empty array for no-argument methods and validates node_info', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(rpcResult({ pubkey: '0x02', version: '0.10.1', node_name: 'merchant' })));
    vi.stubGlobal('fetch', fetchMock);

    const info = await getNodeInfo();
    expect(info.version).toBe('0.10.1');

    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('node_info');
    expect(body.params).toEqual([]);
  });

  it('wraps typed method parameters in a single-element array', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(rpcResult({ invoice_address: 'fibd1...', invoice: {}, status: 'Received' })),
      );
    vi.stubGlobal('fetch', fetchMock);

    const invoice = await getInvoice(HASH);
    expect(invoice.status).toBe('Received');
    expect(toAppInvoiceState(invoice.status)).toBe('RECEIVED');

    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('get_invoice');
    expect(body.params).toEqual([{ payment_hash: HASH }]);
  });

  it('rejects a non-array params value at runtime', async () => {
    await expect(fiberRpc('node_info', {} as unknown as readonly unknown[])).rejects.toMatchObject({
      code: 'INTERNAL',
    });
  });

  it('maps JSON-RPC errors to FIBER_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(rpcError(-32601, 'Method not found'))));

    await expect(fiberRpc('list_invoices', [])).rejects.toBeInstanceOf(AppError);
    await expect(fiberRpc('list_invoices', [])).rejects.toMatchObject({
      code: 'FIBER_UNAVAILABLE',
      status: 503,
    });
  });

  it('reports Fiber down when node_info fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connection refused')));
    await expect(checkFiberHealth()).resolves.toEqual({ status: 'down' });
  });

  it('parses hex-encoded pending_tlcs fields from Fiber v0.10.1', async () => {
    const expiryMs = 1_767_225_600_000;
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        rpcResult({
          channels: [
            { channel_id: `0x${'01'.repeat(32)}`, funding_udt_type_script: null, pending_tlcs: [] },
            {
              channel_id: `0x${'02'.repeat(32)}`,
              funding_udt_type_script: null,
              pending_tlcs: [
                {
                  // U64Hex / U128Hex serialize as 0x-prefixed strings.
                  id: '0x1',
                  amount: '0x5f5e100',
                  payment_hash: HASH,
                  expiry: `0x${expiryMs.toString(16)}`,
                  status: 'Committed',
                },
              ],
            },
          ],
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(findPendingTlcExpiryAt(HASH.toUpperCase().replace('0X', '0x'))).resolves.toEqual(
      new Date(expiryMs),
    );
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('list_channels');
    expect(body.params).toEqual([{}]);
  });

  it('accepts numeric TLC fields from older fixtures', async () => {
    const expiryMs = 1_767_225_600_000;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          rpcResult({
            channels: [
              {
                channel_id: `0x${'04'.repeat(32)}`,
                funding_udt_type_script: null,
                pending_tlcs: [
                  {
                    id: 1,
                    amount: 100_000_000,
                    payment_hash: HASH,
                    expiry: expiryMs,
                  },
                ],
              },
            ],
          }),
        ),
      ),
    );

    await expect(findPendingTlcExpiryAt(HASH)).resolves.toEqual(new Date(expiryMs));
  });

  it('rejects a malformed hex TLC field', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          rpcResult({
            channels: [
              {
                channel_id: `0x${'05'.repeat(32)}`,
                funding_udt_type_script: null,
                pending_tlcs: [
                  {
                    id: '0x1',
                    amount: '0x5f5e100',
                    payment_hash: HASH,
                    expiry: '0xzz',
                  },
                ],
              },
            ],
          }),
        ),
      ),
    );

    await expect(findPendingTlcExpiryAt(HASH)).rejects.toBeTruthy();
  });

  it('returns null when no pending TLC matches the payment hash', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          rpcResult({
            channels: [{ channel_id: `0x${'03'.repeat(32)}`, funding_udt_type_script: null, pending_tlcs: [] }],
          }),
        ),
      ),
    );

    await expect(findPendingTlcExpiryAt(HASH)).resolves.toBeNull();
  });

  it('sends settle and cancel parameters with the documented field names', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(rpcResult(null)))
      .mockResolvedValueOnce(
        jsonResponse(rpcResult({ invoice_address: 'fibd1...', invoice: {}, status: 'Cancelled' })),
      );
    vi.stubGlobal('fetch', fetchMock);

    await settleInvoice(HASH, PREIMAGE);
    const settleBody = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(settleBody.method).toBe('settle_invoice');
    expect(settleBody.params).toEqual([{ payment_hash: HASH, payment_preimage: PREIMAGE }]);

    const cancelled = await cancelInvoice(HASH);
    expect(cancelled.status).toBe('Cancelled');
    const cancelBody = JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string);
    expect(cancelBody.method).toBe('cancel_invoice');
    expect(cancelBody.params).toEqual([{ payment_hash: HASH }]);
  });

  it('maps every Fiber wire status to the app enum', () => {
    expect(toAppInvoiceState('Open')).toBe('OPEN');
    expect(toAppInvoiceState('Received')).toBe('RECEIVED');
    expect(toAppInvoiceState('Paid')).toBe('PAID');
    expect(toAppInvoiceState('Cancelled')).toBe('CANCELLED');
    expect(toAppInvoiceState('Expired')).toBe('EXPIRED');
  });

  it('creates a hold invoice with hex quantities and the RUSD type script', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(rpcResult({ invoice_address: 'fibt1...', invoice: {} })));
    vi.stubGlobal('fetch', fetchMock);

    const result = await newInvoice({
      amount: 100_000_000n,
      currency: 'Fibt',
      description: 'Holdly RUSD spike',
      paymentHash: HASH,
      hashAlgorithm: 'sha256',
      expirySeconds: 600,
      finalExpiryDeltaMs: 604_800_000n,
      udtTypeScript: RUSD_SCRIPT,
    });

    expect(result.invoice_address).toBe('fibt1...');
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('new_invoice');
    expect(body.params).toEqual([
      {
        amount: '0x5f5e100',
        currency: 'Fibt',
        description: 'Holdly RUSD spike',
        payment_hash: HASH,
        hash_algorithm: 'sha256',
        expiry: '0x258',
        final_expiry_delta: '0x240c8400',
        udt_type_script: RUSD_SCRIPT,
      },
    ]);
  });

  it('parses an invoice and identifies its documented UDT asset attribute', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        rpcResult({
          invoice: {
            currency: 'Fibt',
            amount: '0x5f5e100',
            data: {
              timestamp: '0x1',
              payment_hash: HASH,
              attrs: [{ udt_script: '0xdeadbeef' }],
            },
          },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await parseInvoice('fibt1rusd');

    expect(result.invoice.amount).toBe(100_000_000n);
    expect(invoiceAssetKind(result.invoice)).toBe('UDT');
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('parse_invoice');
    expect(body.params).toEqual([{ invoice: 'fibt1rusd' }]);
  });

  it('serializes documented asset-aware payment controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        rpcResult({
          payment_hash: HASH,
          payment_preimage: null,
          status: 'Created',
          created_at: '0x1',
          last_updated_at: '0x1',
          failed_error: null,
          fee: '0x0',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await sendPayment({
      invoice: 'fibt1rusd',
      amount: 100_000_000n,
      paymentHash: HASH,
      finalTlcExpiryDeltaMs: 604_800_000n,
      tlcExpiryLimitMs: 691_200_000n,
      timeoutSeconds: 60,
      maxFeeAmount: 500n,
      maxFeeRate: 5n,
      maxParts: 3n,
      udtTypeScript: RUSD_SCRIPT,
    });

    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.params[0]).toMatchObject({
      amount: '0x5f5e100',
      payment_hash: HASH,
      final_tlc_expiry_delta: '0x240c8400',
      tlc_expiry_limit: '0x2932e000',
      timeout: '0x3c',
      max_fee_amount: '0x1f4',
      max_fee_rate: '0x5',
      max_parts: '0x3',
      udt_type_script: RUSD_SCRIPT,
    });
  });

  it('sends a payment with a hex tlc_expiry_limit and parses Inflight', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        rpcResult({
          payment_hash: HASH,
          payment_preimage: null,
          status: 'Inflight',
          created_at: '0x1',
          last_updated_at: '0x2',
          failed_error: null,
          fee: '0x0',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await sendPayment({ invoice: 'fibt1...', tlcExpiryLimitMs: 691_200_000n });

    expect(result.status).toBe('Inflight');
    expect(result.fee).toBe(0n);
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('send_payment');
    expect(body.params).toEqual([{ invoice: 'fibt1...', tlc_expiry_limit: '0x2932e000' }]);
  });

  it('gets a payment by hash and parses the Success result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        rpcResult({
          payment_hash: HASH,
          payment_preimage: PREIMAGE,
          status: 'Success',
          created_at: '0x1',
          last_updated_at: '0x2',
          failed_error: null,
          fee: '0x5f5e100',
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await getPayment(HASH);

    expect(result.status).toBe('Success');
    expect(result.payment_preimage).toBe(PREIMAGE);
    expect(result.fee).toBe(100_000_000n);
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.method).toBe('get_payment');
    expect(body.params).toEqual([{ payment_hash: HASH }]);
  });
});
