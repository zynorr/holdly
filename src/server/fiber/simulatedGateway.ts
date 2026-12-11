import { createHash } from 'node:crypto';
import type {
  FiberChannel,
  FiberInvoiceResult,
  FiberNewInvoiceResult,
  FiberParseInvoiceResult,
  FiberPaymentResult,
  NewInvoiceParams,
  SendPaymentParams,
} from './client';
import type { FiberGateway } from './holdInvoice';
import { AppError } from '../errors';

/**
 * In-process stand-in for a Fiber node, used only when `FIBER_MODE=simulated`.
 *
 * Why it exists: a reviewer should be able to exercise the whole escrow
 * lifecycle without running `fnn`, funding a wallet, or waiting for a channel.
 * It is not a mock in the UI sense — the vault service, database, preimage
 * encryption, artifact storage, and browser crypto all run for real. Only chain
 * settlement is replaced, and the app reports `fiberMode: simulated` so the UI
 * can say so.
 *
 * What it does NOT pretend to do: move value. `sendPayment` marks the matching
 * invoice `Received`, which is what a real payer would trigger.
 */

const ADDRESS_PREFIX = 'sim:';

interface SimulatedInvoice {
  paymentHash: string;
  amountBaseUnits: bigint;
  status: 'Open' | 'Received' | 'Paid' | 'Cancelled' | 'Expired';
  expiresAt: number;
}

export interface SimulatedFiberGateway extends FiberGateway {
  /** Marks an invoice as paid by a payer, as Fiber would after a real payment. */
  markReceived(paymentHash: string): void;
  /** Number of invoices held, for tests. */
  size(): number;
}

export function createSimulatedFiberGateway(options: {
  now?: () => Date;
  channelCapacity?: bigint;
} = {}): SimulatedFiberGateway {
  const now = options.now ?? (() => new Date());
  const invoices = new Map<string, SimulatedInvoice>();
  const channelCapacity = options.channelCapacity ?? 100_000_000_000_000n;

  function requireInvoice(paymentHash: string): SimulatedInvoice {
    const invoice = invoices.get(paymentHash.toLowerCase());
    if (!invoice) {
      throw new AppError('NOT_FOUND', `no simulated invoice for ${paymentHash}`, 404);
    }
    return invoice;
  }

  function toResult(invoice: SimulatedInvoice): FiberInvoiceResult {
    const status =
      invoice.status === 'Open' && now().getTime() > invoice.expiresAt ? 'Expired' : invoice.status;
    return {
      invoice_address: `${ADDRESS_PREFIX}${invoice.paymentHash}`,
      invoice: `${ADDRESS_PREFIX}${invoice.paymentHash}`,
      status,
    };
  }

  return {
    async newInvoice(params: NewInvoiceParams): Promise<FiberNewInvoiceResult> {
      const paymentHash = params.paymentHash.toLowerCase();
      invoices.set(paymentHash, {
        paymentHash,
        amountBaseUnits: params.amount,
        status: 'Open',
        expiresAt: now().getTime() + params.expirySeconds * 1_000,
      });
      return {
        invoice_address: `${ADDRESS_PREFIX}${paymentHash}`,
        invoice: `${ADDRESS_PREFIX}${paymentHash}`,
      };
    },

    async getInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
      return toResult(requireInvoice(paymentHash));
    },

    async listChannels(): Promise<FiberChannel[]> {
      return [
        {
          channel_id: `0x${'11'.repeat(32)}`,
          is_public: false,
          is_acceptor: false,
          is_one_way: false,
          pubkey: '02' + '22'.repeat(32),
          funding_udt_type_script: null,
          state: { state_name: 'ChannelReady' },
          local_balance: channelCapacity,
          offered_tlc_balance: 0n,
          remote_balance: channelCapacity,
          received_tlc_balance: 0n,
          enabled: true,
          pending_tlcs: [],
        },
      ];
    },

    async settleInvoice(paymentHash: string, paymentPreimage: string): Promise<void> {
      const invoice = requireInvoice(paymentHash);
      // Enforce the commitment-first rule even in simulation: the preimage must
      // hash to the invoice's payment hash.
      const digest = createHash('sha256')
        .update(Buffer.from(paymentPreimage.replace(/^0x/, ''), 'hex'))
        .digest('hex');
      const expected = invoice.paymentHash.replace(/^0x/, '').toLowerCase();
      if (digest !== expected) {
        throw new AppError(
          'INVALID_STATE',
          'settle rejected: the preimage does not match the invoice payment hash',
          409,
        );
      }
      invoice.status = 'Paid';
    },

    async cancelInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
      const invoice = requireInvoice(paymentHash);
      if (invoice.status === 'Paid') {
        throw new AppError('INVALID_STATE', 'cannot cancel a paid invoice', 409);
      }
      invoice.status = 'Cancelled';
      return toResult(invoice);
    },


    async sendPayment(params: SendPaymentParams): Promise<FiberPaymentResult> {
      const address = params.invoice.trim();
      const emptyHash = `0x${'00'.repeat(32)}`;
      if (!address.startsWith(ADDRESS_PREFIX)) {
        return {
          payment_hash: emptyHash,
          status: 'Failed',
          created_at: 0n,
          last_updated_at: 0n,
          fee: 0n,
          failed_error: 'simulated gateway only pays sim: invoices',
        };
      }
      const paymentHash = address.slice(ADDRESS_PREFIX.length).toLowerCase();
      const invoice = invoices.get(paymentHash);
      if (!invoice) {
        return {
          payment_hash: emptyHash,
          status: 'Failed',
          created_at: 0n,
          last_updated_at: 0n,
          fee: 0n,
          failed_error: `no simulated invoice for ${paymentHash}`,
        };
      }
      if (invoice.status === 'Open') invoice.status = 'Received';
      return {
        payment_hash: invoice.paymentHash,
        status: 'Success',
        created_at: 0n,
        last_updated_at: 0n,
        fee: 0n,
      };
    },

    async parseInvoice(invoice: string): Promise<FiberParseInvoiceResult> {
      const address = invoice.trim();
      const paymentHash = address.startsWith(ADDRESS_PREFIX)
        ? address.slice(ADDRESS_PREFIX.length).toLowerCase()
        : '';
      const record = invoices.get(paymentHash);
      return {
        invoice: {
          currency: 'Fibt',
          amount: record ? record.amountBaseUnits : 0n,
          data: address,
        },
      };
    },

    markReceived(paymentHash: string): void {
      const invoice = requireInvoice(paymentHash);
      if (invoice.status === 'Open') invoice.status = 'Received';
    },

    size(): number {
      return invoices.size;
    },
  };
}
