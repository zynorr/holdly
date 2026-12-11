import { env } from '../env';
import { getInvoice, sendPayment, toAppInvoiceState } from '../fiber/client';
import {
  payInvoiceFromWallet,
  type HostedPaymentResult,
  type HostedPaymentRole,
} from './hostedPayment';
import { prismaVaultRepository } from './prismaVaultRepository';

const ATTEMPT_TTL_MS = 2 * 60 * 1_000;
const attempts = new Map<string, number>();

/** Blocks a second click while the first payment attempt is still in flight. */
function claimAttempt(paymentHash: string): boolean {
  const now = Date.now();
  for (const [hash, at] of attempts) {
    if (now - at > ATTEMPT_TTL_MS) attempts.delete(hash);
  }
  if (attempts.has(paymentHash)) return false;
  attempts.set(paymentHash, now);
  return true;
}

const allowedPublicIds = env.HOSTED_PAY_ALLOWED_DEAL_IDS
  ? new Set(
      env.HOSTED_PAY_ALLOWED_DEAL_IDS.split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    )
  : undefined;

/**
 * Production wiring for the hosted payer: the payment is submitted to the buyer
 * node while the invoice state is read from the merchant node that issued it.
 */
export function createRuntimeHostedPayment() {
  return (input: { publicId: string; role: HostedPaymentRole }): Promise<HostedPaymentResult> =>
    payInvoiceFromWallet(
      {
        getDeal: (publicId) => prismaVaultRepository.getDealByPublicId(publicId),
        sendPayment: ({ invoice }) => sendPayment({ invoice }, { url: env.FIBER_BUYER_RPC_URL }),
        getInvoiceState: async (paymentHash) =>
          toAppInvoiceState((await getInvoice(paymentHash)).status),
        maxUsdCents: env.HOSTED_PAY_MAX_USD_CENTS,
        allowedPublicIds,
        claimAttempt,
      },
      input,
    );
}
