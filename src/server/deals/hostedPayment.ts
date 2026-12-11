import type { FiberInvoiceState } from '../../features/deals/types';
import { AppError } from '../errors';
import type { FiberPaymentResult } from '../fiber/client';
import type { VaultDealRecord } from './vaultService';

export type HostedPaymentRole = 'PAYMENT' | 'BOND';

export interface HostedPaymentDeps {
  getDeal(publicId: string): Promise<VaultDealRecord | null>;
  /** Submits the payment from the demo payer node, not the merchant node. */
  sendPayment(input: { invoice: string }): Promise<FiberPaymentResult>;
  /** Reads the merchant-side invoice state. */
  getInvoiceState(paymentHash: string): Promise<FiberInvoiceState>;
  maxUsdCents: number;
  /** When set, only these deal public IDs may use the hosted payer. */
  allowedPublicIds?: ReadonlySet<string>;
  /** Returns false when an attempt for this invoice is already in flight. */
  claimAttempt?: (paymentHash: string) => boolean;
  pollAttempts?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface HostedPaymentResult {
  publicId: string;
  role: HostedPaymentRole;
  amountBaseUnits: string;
  alreadySettled: boolean;
  invoiceState: FiberInvoiceState;
  paymentStatus: FiberPaymentResult['status'] | null;
}

const SETTLED: readonly FiberInvoiceState[] = ['RECEIVED', 'PAID'];

/**
 * Pays an open hold invoice from the shared testnet payer node.
 *
 * Guardrails: the invoice must exist and be OPEN, the deal amount must be under
 * the configured cap, and an already-received/paid invoice is a no-op so a
 * repeated click cannot move money twice.
 */
export async function payInvoiceFromWallet(
  deps: HostedPaymentDeps,
  input: { publicId: string; role: HostedPaymentRole },
): Promise<HostedPaymentResult> {
  const deal = await deps.getDeal(input.publicId);
  if (!deal) {
    throw new AppError('NOT_FOUND', `No deal found for public id ${input.publicId}`, 404);
  }

  const invoice = deal.invoices.find((entry) => entry.role === input.role) ?? null;
  if (!invoice) {
    throw new AppError(
      'INVALID_STATE',
      `no ${input.role.toLowerCase()} invoice exists for this deal yet`,
      409,
    );
  }

  if (
    deps.allowedPublicIds &&
    deps.allowedPublicIds.size > 0 &&
    !deps.allowedPublicIds.has(deal.publicId)
  ) {
    throw new AppError('FORBIDDEN', 'this deal is not enabled for hosted payments', 403);
  }

  const amountUsdCents = input.role === 'PAYMENT' ? deal.amountMinor : deal.bondAmountMinor;
  if (amountUsdCents > BigInt(deps.maxUsdCents)) {
    throw new AppError(
      'FORBIDDEN',
      `invoice amount exceeds the hosted payment cap (${deps.maxUsdCents} USD cents)`,
      403,
    );
  }

  const base = {
    publicId: input.publicId,
    role: input.role,
    amountBaseUnits: invoice.amountBaseUnits.toString(),
  } as const;

  if (SETTLED.includes(invoice.state)) {
    return { ...base, alreadySettled: true, invoiceState: invoice.state, paymentStatus: null };
  }

  if (invoice.state !== 'OPEN') {
    throw new AppError(
      'INVALID_STATE',
      `invoice is ${invoice.state.toLowerCase()}, not open`,
      409,
    );
  }
  if (!invoice.invoiceString) {
    throw new AppError('INVALID_STATE', 'invoice string is not available yet', 409);
  }

  if (deps.claimAttempt && !deps.claimAttempt(invoice.paymentHash)) {
    throw new AppError(
      'RATE_LIMITED',
      'a payment attempt for this invoice is already in progress; wait two minutes',
      429,
    );
  }

  const payment = await deps.sendPayment({ invoice: invoice.invoiceString });
  if (payment.status === 'Failed') {
    throw new AppError(
      'FIBER_UNAVAILABLE',
      `hosted payment failed: ${payment.failed_error ?? 'unknown error'}`,
      502,
    );
  }

  const attempts = deps.pollAttempts ?? 20;
  const intervalMs = deps.pollIntervalMs ?? 500;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let state = await deps.getInvoiceState(invoice.paymentHash);
  for (let attempt = 0; attempt < attempts && !SETTLED.includes(state); attempt += 1) {
    await sleep(intervalMs);
    state = await deps.getInvoiceState(invoice.paymentHash);
  }

  return {
    ...base,
    alreadySettled: SETTLED.includes(state),
    invoiceState: state,
    paymentStatus: payment.status,
  };
}
