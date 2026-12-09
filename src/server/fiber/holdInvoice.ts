import { setTimeout as delay } from 'node:timers/promises';
import { env } from '../env';
import { AppError } from '../errors';
import {
  cancelInvoice,
  findTlcExpiryAt,
  getInvoice,
  listChannels,
  newInvoice,
  parseInvoice,
  sendPayment,
  settleInvoice,
  type FiberChannel,
  type FiberInvoiceResult,
  type FiberNewInvoiceResult,
  type FiberPaymentResult,
  type FiberParseInvoiceResult,
  type FiberScript,
  type NewInvoiceParams,
  type SendPaymentParams,
} from './client';
import {
  FIBER_MAX_FINAL_EXPIRY_DELTA_MS,
  FIBER_MIN_FINAL_EXPIRY_DELTA_MS,
  FIBER_TESTNET_INVOICE_CURRENCY,
} from './constants';
import {
  decryptPreimage,
  encryptPreimage,
  generatePreimage,
  parsePreimageKey,
  sha256PaymentHash,
  toHexPrefixed,
  type EncryptedPreimage,
} from './preimage';

/**
 * Narrow seam around the Fiber RPC client so the lifecycle can be tested
 * without a running node. The default gateway uses the real v0.10.1 client.
 */
export interface FiberGateway {
  newInvoice(params: NewInvoiceParams): Promise<FiberNewInvoiceResult>;
  getInvoice(paymentHash: string): Promise<FiberInvoiceResult>;
  listChannels(): Promise<FiberChannel[]>;
  settleInvoice(paymentHash: string, paymentPreimage: string): Promise<void>;
  cancelInvoice(paymentHash: string): Promise<FiberInvoiceResult>;
  /**
   * Second leg of a bond seizure: pay the buyer from the merchant node. It is
   * optional so read-only and unit-test gateways do not need to implement it.
   */
  sendPayment?(params: SendPaymentParams): Promise<FiberPaymentResult>;
  parseInvoice?(invoice: string): Promise<FiberParseInvoiceResult>;
}

export const defaultFiberGateway: FiberGateway = {
  newInvoice,
  getInvoice,
  listChannels,
  settleInvoice,
  cancelInvoice,
  sendPayment,
  parseInvoice,
};

export interface PreimageEncryptionConfig {
  key: Buffer;
  keyVersion: string;
}

/**
 * Reads the preimage encryption key for the vault routes and reconcile worker.
 * The lifecycle functions take the key explicitly so tests can inject one
 * without touching `process.env`.
 *
 * Generate a key with:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */
export function preimageEncryptionConfigFromEnv(): PreimageEncryptionConfig {
  if (!env.PREIMAGE_ENCRYPTION_KEY) {
    throw new AppError('INTERNAL', 'PREIMAGE_ENCRYPTION_KEY is not configured', 500);
  }
  try {
    return {
      key: parsePreimageKey(env.PREIMAGE_ENCRYPTION_KEY),
      keyVersion: env.PREIMAGE_KEY_VERSION,
    };
  } catch (error) {
    throw new AppError(
      'INTERNAL',
      'PREIMAGE_ENCRYPTION_KEY must be 32 bytes as hex or base64',
      500,
      error,
    );
  }
}

export interface CreateHoldInvoiceInput {
  amountBaseUnits: bigint;
  description?: string;
  paymentWindowSeconds: number;
  finalExpiryDeltaMs: bigint;
  udtTypeScript?: FiberScript;
  encryptionKey: Buffer;
  keyVersion: string;
}

export interface CreatedHoldInvoice {
  paymentHash: string;
  invoiceAddress: string;
  encryptedPreimage: string;
  keyVersion: string;
}

/** Fiber v0.10.1 validates `final_expiry_delta` inclusively between these bounds. */
export function assertFinalExpiryDelta(finalExpiryDeltaMs: bigint): void {
  if (
    finalExpiryDeltaMs < FIBER_MIN_FINAL_EXPIRY_DELTA_MS ||
    finalExpiryDeltaMs > FIBER_MAX_FINAL_EXPIRY_DELTA_MS
  ) {
    throw new AppError(
      'VALIDATION_ERROR',
      `final_expiry_delta must be between ${FIBER_MIN_FINAL_EXPIRY_DELTA_MS.toString()} and ${FIBER_MAX_FINAL_EXPIRY_DELTA_MS.toString()} ms`,
      400,
    );
  }
}

/**
 * Generates the SHA-256 preimage, encrypts it, and asks Fiber for a hold
 * invoice. The raw preimage never leaves this function; only the ciphertext is
 * returned for storage.
 */
export async function createHoldInvoice(
  input: CreateHoldInvoiceInput,
  gateway: FiberGateway = defaultFiberGateway,
): Promise<CreatedHoldInvoice> {
  if (input.amountBaseUnits <= 0n) {
    throw new AppError('VALIDATION_ERROR', 'invoice amount must be positive', 400);
  }
  if (!Number.isSafeInteger(input.paymentWindowSeconds) || input.paymentWindowSeconds <= 0) {
    throw new AppError('VALIDATION_ERROR', 'paymentWindowSeconds must be a positive integer', 400);
  }
  assertFinalExpiryDelta(input.finalExpiryDeltaMs);

  const preimage = generatePreimage();
  const paymentHash = sha256PaymentHash(preimage);

  let encrypted: EncryptedPreimage;
  try {
    encrypted = encryptPreimage(preimage, input.encryptionKey, input.keyVersion);
  } catch (error) {
    throw new AppError('INTERNAL', 'preimage encryption is misconfigured', 500, error);
  }

  const invoice = await gateway.newInvoice({
    amount: input.amountBaseUnits,
    currency: FIBER_TESTNET_INVOICE_CURRENCY,
    description: input.description,
    paymentHash,
    hashAlgorithm: 'sha256',
    expirySeconds: input.paymentWindowSeconds,
    finalExpiryDeltaMs: input.finalExpiryDeltaMs,
    udtTypeScript: input.udtTypeScript,
  });

  return {
    paymentHash,
    invoiceAddress: invoice.invoice_address,
    encryptedPreimage: encrypted.ciphertext,
    keyVersion: encrypted.keyVersion,
  };
}

export interface SettleHoldInvoiceInput {
  paymentHash: string;
  encryptedPreimage: string;
  encryptionKey: Buffer;
  gateway?: FiberGateway;
  /** Test seam; defaults to a real timer. */
  sleep?: (milliseconds: number) => Promise<void>;
  maxAttempts?: number;
  pollIntervalMs?: number;
}

const DEFAULT_SETTLE_ATTEMPTS = 20;
const DEFAULT_SETTLE_POLL_INTERVAL_MS = 250;

/**
 * Settles only a `Received` invoice and waits for Fiber to report `Paid`.
 *
 * `settle_invoice` returns after storing the preimage and queuing
 * `SettleReceivedHoldTlcSet`; the channel actor marks the invoice `Paid` later
 * when it processes the TLC removal (`channel.rs`). Polling is therefore
 * required; an immediate status check can still read `Received`.
 *
 * An already-`Paid` invoice is treated as an idempotent success. If the status
 * does not become `Paid` within the polling window, the caller gets
 * `SETTLEMENT_PENDING` and must not record the release as confirmed.
 */
export async function settleHoldInvoice(input: SettleHoldInvoiceInput): Promise<FiberInvoiceResult> {
  const gateway = input.gateway ?? defaultFiberGateway;
  const current = await gateway.getInvoice(input.paymentHash);
  if (current.status === 'Paid') {
    return current;
  }
  if (current.status !== 'Received') {
    throw new AppError(
      'INVALID_STATE',
      `invoice ${input.paymentHash} is ${current.status}, not Received`,
      409,
    );
  }

  let preimage: Buffer;
  try {
    preimage = decryptPreimage(input.encryptedPreimage, input.encryptionKey);
  } catch (error) {
    throw new AppError('INTERNAL', 'stored preimage could not be decrypted', 500, error);
  }

  if (sha256PaymentHash(preimage).toLowerCase() !== input.paymentHash.toLowerCase()) {
    throw new AppError(
      'INTERNAL',
      `stored preimage does not match payment hash ${input.paymentHash}`,
      500,
    );
  }

  await gateway.settleInvoice(input.paymentHash, toHexPrefixed(preimage));

  const sleep = input.sleep ?? delay;
  const maxAttempts = input.maxAttempts ?? DEFAULT_SETTLE_ATTEMPTS;
  const pollIntervalMs = input.pollIntervalMs ?? DEFAULT_SETTLE_POLL_INTERVAL_MS;

  let settled = await gateway.getInvoice(input.paymentHash);
  for (let attempt = 1; attempt < maxAttempts && settled.status !== 'Paid'; attempt += 1) {
    await sleep(pollIntervalMs);
    settled = await gateway.getInvoice(input.paymentHash);
  }

  if (settled.status !== 'Paid') {
    throw new AppError(
      'SETTLEMENT_PENDING',
      `invoice ${input.paymentHash} settlement submitted but not confirmed Paid (status ${settled.status})`,
      409,
    );
  }
  return settled;
}

export interface CancelHoldInvoiceInput {
  paymentHash: string;
  gateway?: FiberGateway;
}

/**
 * Cancels a held or unpaid invoice. A `Paid` invoice cannot be cancelled; the
 * caller must never record a refund without the `Cancelled` confirmation.
 * An already-`Cancelled` invoice is an idempotent success. Fiber updates the
 * status to `Cancelled` synchronously inside `cancel_invoice`
 * (`network.rs::cancel_invoice`), so the returned status is authoritative.
 */
export async function cancelHoldInvoice(input: CancelHoldInvoiceInput): Promise<FiberInvoiceResult> {
  const gateway = input.gateway ?? defaultFiberGateway;
  const current = await gateway.getInvoice(input.paymentHash);
  if (current.status === 'Cancelled') {
    return current;
  }
  if (current.status === 'Paid') {
    throw new AppError('INVALID_STATE', `invoice ${input.paymentHash} is already Paid`, 409);
  }

  const cancelled = await gateway.cancelInvoice(input.paymentHash);
  if (cancelled.status !== 'Cancelled') {
    throw new AppError(
      'FIBER_UNAVAILABLE',
      `invoice ${input.paymentHash} did not reach Cancelled (status ${cancelled.status})`,
      502,
    );
  }
  return cancelled;
}

export interface InspectHoldInvoiceInput {
  paymentHash: string;
  gateway?: FiberGateway;
}

export async function inspectHoldInvoice(
  input: InspectHoldInvoiceInput,
): Promise<{ invoice: FiberInvoiceResult; tlcExpiryAt: Date | null }> {
  const gateway = input.gateway ?? defaultFiberGateway;
  const [invoice, channels] = await Promise.all([
    gateway.getInvoice(input.paymentHash),
    gateway.listChannels(),
  ]);
  return { invoice, tlcExpiryAt: findTlcExpiryAt(channels, input.paymentHash) };
}
