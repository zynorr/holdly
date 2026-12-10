import { env } from '../env';
import { getInvoice, sendPayment, toAppInvoiceState } from '../fiber/client';
import {
  payInvoiceFromWallet,
  type HostedPaymentResult,
  type HostedPaymentRole,
} from './hostedPayment';
import { prismaVaultRepository } from './prismaVaultRepository';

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
      },
      input,
    );
}
