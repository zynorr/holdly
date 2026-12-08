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

const FIBER_RPC_URL: string = env.FIBER_RPC_URL;
const FIBER_TIMEOUT_MS: number = 10_000;

const hash256Schema = z.string().regex(/^0x[0-9a-fA-F]{64}$/);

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

export type FiberHealth = { status: 'ok' | 'down' };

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

export async function getInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
  const result = await fiberRpc('get_invoice', [{ payment_hash: paymentHash }]);
  return getInvoiceResultSchema.parse(result);
}

export async function listChannels(): Promise<FiberChannel[]> {
  const result = await fiberRpc('list_channels', []);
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
export async function findPendingTlcExpiryAt(paymentHash: string): Promise<Date | null> {
  const normalized = paymentHash.toLowerCase();
  let latestExpiry: bigint | null = null;

  for (const channel of await listChannels()) {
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
export async function fiberRpc<T>(method: string, params: readonly unknown[]): Promise<T> {
  if (!Array.isArray(params)) {
    throw new AppError('INTERNAL', `Fiber RPC ${method} params must be an array`, 500);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FIBER_TIMEOUT_MS);

  try {
    const response = await fetch(FIBER_RPC_URL, {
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
