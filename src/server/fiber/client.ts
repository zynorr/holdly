import { z } from 'zod';
import type { FiberInvoiceState } from '../../features/deals/types';
import { AppError } from '../errors';
import { env } from '../env';

export interface FiberRpcErrorBody {
  code: number;
  message: string;
}

export interface FiberRpcResultBody {
  jsonrpc: '2.0';
  id: number;
  result?: unknown;
  error?: FiberRpcErrorBody;
}

const DEFAULT_FIBER_RPC_URL: string = env.FIBER_RPC_URL;
const FIBER_TIMEOUT_MS: number = 10_000;

const hash256Schema = z.string().regex(/^0x[0-9a-fA-F]{64}$/);

const scriptSchema = z
  .object({
    code_hash: hash256Schema,
    hash_type: z.enum(['type', 'data', 'data1', 'data2']),
    args: z.string().regex(/^0x[0-9a-fA-F]*$/),
  })
  .passthrough();

export type FiberScript = z.infer<typeof scriptSchema>;

export function parseFiberScript(value: unknown): FiberScript {
  return scriptSchema.parse(value);
}

const nodeInfoSchema = z
  .object({
    pubkey: z.string().min(1),
    version: z.string().min(1),
  })
  .passthrough();

export type FiberNodeInfo = z.infer<typeof nodeInfoSchema>;

/**
 * Fiber v0.10.1 serializes its invoice status enum as `Open`, `Received`,
 * `Paid`, `Cancelled`, or `Expired`. The app stores the uppercase form.
 */
const FIBER_INVOICE_STATUSES = ['Open', 'Received', 'Paid', 'Cancelled', 'Expired'] as const;
export type FiberInvoiceStatusWire = (typeof FIBER_INVOICE_STATUSES)[number];
const fiberInvoiceStatusSchema = z.enum(FIBER_INVOICE_STATUSES);

const INVOICE_STATE_MAP: Record<FiberInvoiceStatusWire, FiberInvoiceState> = {
  Open: 'OPEN',
  Received: 'RECEIVED',
  Paid: 'PAID',
  Cancelled: 'CANCELLED',
  Expired: 'EXPIRED',
};

export function toAppInvoiceState(status: FiberInvoiceStatusWire): FiberInvoiceState {
  return INVOICE_STATE_MAP[status];
}

const getInvoiceResultSchema = z
  .object({
    invoice_address: z.string().min(1),
    invoice: z.unknown(),
    status: fiberInvoiceStatusSchema,
  })
  .passthrough();

export type FiberInvoiceResult = z.infer<typeof getInvoiceResultSchema>;

/**
 * Fiber v0.10.1 serializes u64/u128 JSON fields as `0x`-prefixed hex strings
 * (`U64Hex` / `U128Hex` in `fiber-json-types`), not as JSON numbers. Accept
 * both shapes for fixture compatibility, and normalize to bigint so u128
 * values above `Number.MAX_SAFE_INTEGER` do not lose precision.
 */
const uintHexSchema = z
  .union([z.string().regex(/^0x[0-9a-fA-F]+$/), z.number().int().nonnegative()])
  .transform((value) => BigInt(value));

const parsedInvoiceSchema = z
  .object({
    currency: z.enum(['Fibb', 'Fibt', 'Fibd']),
    amount: uintHexSchema.nullable().optional(),
    data: z.unknown(),
  })
  .passthrough();

const parseInvoiceResultSchema = z.object({ invoice: parsedInvoiceSchema }).passthrough();
export type FiberParsedInvoice = z.infer<typeof parsedInvoiceSchema>;
export type FiberParseInvoiceResult = z.infer<typeof parseInvoiceResultSchema>;

const newInvoiceResultSchema = z
  .object({
    invoice_address: z.string().min(1),
    invoice: z.unknown(),
  })
  .passthrough();

export type FiberNewInvoiceResult = z.infer<typeof newInvoiceResultSchema>;

const pendingTlcSchema = z
  .object({
    id: uintHexSchema,
    // u128 base units; the app does not use it here.
    amount: uintHexSchema,
    payment_hash: hash256Schema,
    // Unix milliseconds. docs/fiber.md §4.4 observed ~172h remaining for a 7-day hold
    // (168h invoice delta + the minimum 4h random privacy delta).
    expiry: uintHexSchema,
    status: z.unknown().optional(),
  })
  .passthrough();

const channelSchema = z
  .object({
    channel_id: hash256Schema,
    is_public: z.boolean().optional(),
    is_acceptor: z.boolean().optional(),
    is_one_way: z.boolean().optional(),
    pubkey: z.string().min(1).optional(),
    funding_udt_type_script: scriptSchema.nullable().optional(),
    state: z.unknown().optional(),
    local_balance: uintHexSchema.optional(),
    offered_tlc_balance: uintHexSchema.optional(),
    remote_balance: uintHexSchema.optional(),
    received_tlc_balance: uintHexSchema.optional(),
    enabled: z.boolean().optional(),
    tlc_expiry_delta: uintHexSchema.optional(),
    tlc_minimum_value: uintHexSchema.optional(),
    tlc_fee_proportional_millionths: uintHexSchema.optional(),
    max_tlc_value_in_flight: uintHexSchema.optional(),
    max_tlc_number_in_flight: uintHexSchema.optional(),
    pending_tlcs: z.array(pendingTlcSchema).default([]),
  })
  .passthrough();

const listChannelsResultSchema = z
  .object({
    channels: z.array(channelSchema),
  })
  .passthrough();

export type FiberPendingTlc = z.infer<typeof pendingTlcSchema>;
export type FiberChannel = z.infer<typeof channelSchema>;

/**
 * Fiber encodes invoice attributes as externally tagged objects. The UDT
 * attribute is `udt_script`; its value is the serialized molecule script.
 * An absent attribute means native CKB. Unknown is used for old/minimal test
 * fixtures and must not be treated as proof of either asset.
 */
export type FiberInvoiceAssetKind = 'CKB' | 'UDT' | 'UNKNOWN';

export function invoiceAssetKind(invoice: unknown): FiberInvoiceAssetKind {
  if (!invoice || typeof invoice !== 'object') return 'UNKNOWN';
  const data = (invoice as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return 'UNKNOWN';
  const attrs = (data as { attrs?: unknown }).attrs;
  if (!Array.isArray(attrs)) return 'UNKNOWN';
  return attrs.some((attribute) => {
    return Boolean(attribute && typeof attribute === 'object' && 'udt_script' in attribute);
  })
    ? 'UDT'
    : 'CKB';
}

export function invoiceAmountBaseUnits(invoice: unknown): bigint | null {
  const parsed = parsedInvoiceSchema.safeParse(invoice);
  return parsed.success && parsed.data.amount !== undefined && parsed.data.amount !== null
    ? parsed.data.amount
    : null;
}

export function channelAssetKind(channel: FiberChannel): 'CKB' | 'UDT' | 'UNKNOWN' {
  if (!('funding_udt_type_script' in channel)) return 'UNKNOWN';
  return channel.funding_udt_type_script ? 'UDT' : 'CKB';
}

export function channelSupportsAsset(
  channel: FiberChannel,
  expected: 'CKB' | 'UDT',
  expectedUdtTypeScript?: FiberScript,
): boolean {
  const actual = channelAssetKind(channel);
  if (actual !== expected) return false;
  if (expected !== 'UDT' || !expectedUdtTypeScript) return true;
  const observed = channel.funding_udt_type_script;
  return Boolean(
    observed &&
      observed.code_hash.toLowerCase() === expectedUdtTypeScript.code_hash.toLowerCase() &&
      observed.hash_type === expectedUdtTypeScript.hash_type &&
      observed.args.toLowerCase() === expectedUdtTypeScript.args.toLowerCase(),
  );
}

const FIBER_PAYMENT_STATUSES = ['Created', 'Inflight', 'Success', 'Failed'] as const;
export type FiberPaymentStatusWire = (typeof FIBER_PAYMENT_STATUSES)[number];
const fiberPaymentStatusSchema = z.enum(FIBER_PAYMENT_STATUSES);

const paymentResultSchema = z
  .object({
    payment_hash: hash256Schema,
    payment_preimage: hash256Schema.nullable().optional(),
    status: fiberPaymentStatusSchema,
    created_at: uintHexSchema,
    last_updated_at: uintHexSchema,
    failed_error: z.string().nullable().optional(),
    fee: uintHexSchema,
  })
  .passthrough();

export type FiberPaymentResult = z.infer<typeof paymentResultSchema>;

export type FiberHealth = { status: 'ok' | 'down' };

/** Fiber's JSON types serialize u64/u128 quantities as `0x`-prefixed hex. */
export function toHexQuantity(value: bigint): string {
  if (value < 0n) {
    throw new RangeError(`hex quantity must be non-negative, got ${value.toString()}`);
  }
  return `0x${value.toString(16)}`;
}

export async function getNodeInfo(): Promise<FiberNodeInfo> {
  return nodeInfoSchema.parse(await fiberRpc('node_info', []));
}

export async function checkFiberHealth(): Promise<FiberHealth> {
  try {
    await getNodeInfo();
    return { status: 'ok' };
  } catch {
    return { status: 'down' };
  }
}

export async function getInvoice(
  paymentHash: string,
  options: { url?: string } = {},
): Promise<FiberInvoiceResult> {
  const result = await fiberRpc('get_invoice', [{ payment_hash: paymentHash }], options);
  return getInvoiceResultSchema.parse(result);
}

export async function parseInvoice(invoice: string): Promise<FiberParseInvoiceResult> {
  if (invoice.trim().length === 0) {
    throw new AppError('VALIDATION_ERROR', 'invoice must not be empty', 400);
  }
  return parseInvoiceResultSchema.parse(await fiberRpc('parse_invoice', [{ invoice }]));
}

export interface NewInvoiceParams {
  amount: bigint;
  currency: 'Fibt' | 'Fibb' | 'Fibd';
  description?: string;
  paymentHash: string;
  hashAlgorithm: 'sha256' | 'ckb_hash';
  expirySeconds: number;
  finalExpiryDeltaMs: bigint;
  udtTypeScript?: FiberScript;
  allowMpp?: boolean;
  allowTrampolineRouting?: boolean;
}

/**
 * Creates a hold invoice when `paymentHash` is set and no preimage is sent.
 * Fiber v0.10.1 accepts `amount`, `expiry`, and `final_expiry_delta` as
 * `U128Hex`/`U64Hex`, so they must be hex strings on the wire.
 */
export async function newInvoice(params: NewInvoiceParams): Promise<FiberNewInvoiceResult> {
  if (!Number.isSafeInteger(params.expirySeconds) || params.expirySeconds <= 0) {
    throw new AppError('VALIDATION_ERROR', 'expirySeconds must be a positive integer', 400);
  }

  const result = await fiberRpc('new_invoice', [
    {
      amount: toHexQuantity(params.amount),
      currency: params.currency,
      description: params.description,
      payment_hash: params.paymentHash,
      hash_algorithm: params.hashAlgorithm,
      expiry: toHexQuantity(BigInt(params.expirySeconds)),
      final_expiry_delta: toHexQuantity(params.finalExpiryDeltaMs),
      udt_type_script: params.udtTypeScript,
      allow_mpp: params.allowMpp,
      allow_trampoline_routing: params.allowTrampolineRouting,
    },
  ]);
  return newInvoiceResultSchema.parse(result);
}

export interface SendPaymentParams {
  invoice: string;
  amount?: bigint;
  paymentHash?: string;
  finalTlcExpiryDeltaMs?: bigint;
  tlcExpiryLimitMs?: bigint;
  timeoutSeconds?: number;
  maxFeeAmount?: bigint;
  maxFeeRate?: bigint;
  maxParts?: bigint;
  udtTypeScript?: FiberScript;
  keysend?: boolean;
  allowSelfPayment?: boolean;
}

export async function sendPayment(
  params: SendPaymentParams,
  options: { url?: string } = {},
): Promise<FiberPaymentResult> {
  if (params.invoice.trim().length === 0) {
    throw new AppError('VALIDATION_ERROR', 'invoice must not be empty', 400);
  }

  const result = await fiberRpc(
    'send_payment',
    [
      {
        invoice: params.invoice,
        amount: params.amount !== undefined ? toHexQuantity(params.amount) : undefined,
        payment_hash: params.paymentHash,
        final_tlc_expiry_delta:
          params.finalTlcExpiryDeltaMs !== undefined ? toHexQuantity(params.finalTlcExpiryDeltaMs) : undefined,
        tlc_expiry_limit:
          params.tlcExpiryLimitMs !== undefined ? toHexQuantity(params.tlcExpiryLimitMs) : undefined,
        timeout: params.timeoutSeconds !== undefined ? toHexQuantity(BigInt(params.timeoutSeconds)) : undefined,
        max_fee_amount: params.maxFeeAmount !== undefined ? toHexQuantity(params.maxFeeAmount) : undefined,
        max_fee_rate: params.maxFeeRate !== undefined ? toHexQuantity(params.maxFeeRate) : undefined,
        max_parts: params.maxParts !== undefined ? toHexQuantity(params.maxParts) : undefined,
        udt_type_script: params.udtTypeScript,
        keysend: params.keysend,
        allow_self_payment: params.allowSelfPayment,
      },
    ],
    options,
  );
  return paymentResultSchema.parse(result);
}

export async function getPayment(paymentHash: string): Promise<FiberPaymentResult> {
  const result = await fiberRpc('get_payment', [{ payment_hash: paymentHash }]);
  return paymentResultSchema.parse(result);
}

export async function listChannels(): Promise<FiberChannel[]> {
  // Fiber v0.10.1 requires an empty ListChannelsParams object. Unlike
  // node_info, an empty params array is rejected with "No more params".
  const result = await fiberRpc('list_channels', [{}]);
  return listChannelsResultSchema.parse(result).channels;
}

/**
 * Finds the held TLC expiry for an invoice by matching the payment hash across
 * `list_channels.pending_tlcs`. The returned Date is derived from Fiber's Unix
 * millisecond `expiry` field; it is not the invoice's payment `expiry`.
 *
 * If more than one pending TLC shares the hash (for example a retry), the
 * latest expiry is returned. Callers must still check the TLC status before
 * treating the payment as final.
 */
export function findTlcExpiryAt(
  channels: readonly FiberChannel[],
  paymentHash: string,
  expectedAsset?: 'CKB' | 'UDT',
  expectedUdtTypeScript?: FiberScript,
): Date | null {
  const normalized = paymentHash.toLowerCase();
  let latestExpiry: bigint | null = null;

  for (const channel of channels) {
    if (expectedAsset && !channelSupportsAsset(channel, expectedAsset, expectedUdtTypeScript)) continue;
    for (const tlc of channel.pending_tlcs) {
      if (tlc.payment_hash.toLowerCase() !== normalized) {
        continue;
      }
      if (latestExpiry === null || tlc.expiry > latestExpiry) {
        latestExpiry = tlc.expiry;
      }
    }
  }

  if (latestExpiry === null) {
    return null;
  }
  const expiryMs = Number(latestExpiry);
  return Number.isFinite(expiryMs) ? new Date(expiryMs) : null;
}

export async function findPendingTlcExpiryAt(paymentHash: string): Promise<Date | null> {
  return findTlcExpiryAt(await listChannels(), paymentHash);
}

export async function settleInvoice(paymentHash: string, paymentPreimage: string): Promise<void> {
  await fiberRpc('settle_invoice', [
    { payment_hash: paymentHash, payment_preimage: paymentPreimage },
  ]);
}

export async function cancelInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
  const result = await fiberRpc('cancel_invoice', [{ payment_hash: paymentHash }]);
  return getInvoiceResultSchema.parse(result);
}

/**
 * Fiber's JSON-RPC server (jsonrpsee) expects `params` to be an array, even for
 * no-argument methods. `node_info` must use `[]`, not `{}`.
 */
export async function fiberRpc<T>(
  method: string,
  params: readonly unknown[],
  options: { url?: string } = {},
): Promise<T> {
  if (!Array.isArray(params)) {
    throw new AppError('INTERNAL', `Fiber RPC ${method} params must be an array`, 500);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FIBER_TIMEOUT_MS);

  try {
    const response = await fetch(options.url ?? DEFAULT_FIBER_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AppError('FIBER_UNAVAILABLE', `Fiber RPC ${method} responded with status ${response.status}`, 503);
    }

    const body = (await response.json()) as FiberRpcResultBody;
    if (body.error) {
      throw new AppError(
        'FIBER_UNAVAILABLE',
        `Fiber RPC ${method} failed (${body.error.code}): ${body.error.message}`,
        503,
        body.error,
      );
    }

    return body.result as T;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('FIBER_UNAVAILABLE', `Fiber RPC ${method} request failed`, 503, error);
  } finally {
    clearTimeout(timeout);
  }
}
