import type {
  FiberChannel,
  FiberInvoiceResult,
  FiberInvoiceStatusWire,
  FiberNewInvoiceResult,
  FiberPaymentResult,
  FiberPaymentStatusWire,
  NewInvoiceParams,
  SendPaymentParams,
} from '../fiber/client';
import type { FiberGateway } from '../fiber/holdInvoice';
import { AppError } from '../errors';
import type {
  VaultDealPatch,
  VaultDealRecord,
  VaultDeliveryCreate,
  VaultDisputePatch,
  VaultDisputeRecord,
  VaultEventCreate,
  VaultInvoiceCreate,
  VaultInvoicePatch,
  VaultInvoiceRecord,
  VaultLedgerCreate,
  VaultRepository,
  OpenDisputeSummary,
} from './vaultService';

export function invoiceRecord(
  role: 'PAYMENT' | 'BOND',
  paymentHash: string,
  overrides: Partial<VaultInvoiceRecord> = {},
): VaultInvoiceRecord {
  return {
    role,
    paymentHash,
    invoiceString: `fiber:${paymentHash.slice(2, 10)}`,
    settlementAsset: 'RUSD',
    amountBaseUnits: 1n,
    state: 'RECEIVED',
    expiresAt: null,
    receivedAt: new Date('2026-12-09T09:00:00Z'),
    tlcExpiryAt: new Date('2026-12-20T10:00:00Z'),
    holdDeadlineAt: new Date('2026-12-18T10:00:00Z'),
    finalExpiryDeltaMs: 604_800_000n,
    encryptedPreimage: null,
    keyVersion: null,
    ...overrides,
  };
}

export interface SeedDealInput {
  publicId: string;
  status: VaultDealRecord['status'];
  creatorId?: string;
  amountMinor?: bigint;
  settlementAsset?: VaultDealRecord['settlementAsset'];
  bondBps?: number;
  bondAmountMinor?: bigint;
  bondStatus?: VaultDealRecord['bondStatus'];
  bondFundingDeadlineAt?: Date | null;
  deliveryKeyStatus?: VaultDealRecord['deliveryKeyStatus'];
  buyerTokenHash?: string | null;
  buyerTokenExpiresAt?: Date | null;
  deadlineAt?: Date;
  reviewWindowHours?: number;
  invoices?: VaultInvoiceRecord[];
  deliverySubmitted?: boolean;
  delivery?: VaultDealRecord['delivery'];
  dispute?: VaultDealRecord['dispute'];
}

/** Mutable in-memory persistence for orchestration tests. */
export class InMemoryVaultRepository implements VaultRepository {
  readonly deals = new Map<string, VaultDealRecord>();
  readonly events: VaultEventCreate[] = [];
  readonly ledger: VaultLedgerCreate[] = [];
  readonly deliveries: VaultDeliveryCreate[] = [];
  readonly disputes = new Map<string, VaultDisputeRecord>();

  seedDeal(input: SeedDealInput): VaultDealRecord {
    const deal: VaultDealRecord = {
      id: `id-${input.publicId}`,
      publicId: input.publicId,
      creatorId: input.creatorId ?? '00000000-0000-4000-8000-000000000000',
      status: input.status,
      amountMinor: input.amountMinor ?? 75_000n,
      settlementAsset: input.settlementAsset ?? 'RUSD',
      bondBps: input.bondBps ?? 1_500,
      bondAmountMinor: input.bondAmountMinor ?? 11_250n,
      bondStatus: input.bondStatus ?? 'NONE',
      bondFundingDeadlineAt: input.bondFundingDeadlineAt ?? null,
      deliveryKeyStatus: input.deliveryKeyStatus ?? 'PENDING',
      buyerTokenHash: input.buyerTokenHash ?? null,
      buyerTokenExpiresAt: input.buyerTokenExpiresAt ?? null,
      deadlineAt: input.deadlineAt ?? new Date('2026-12-16T10:00:00Z'),
      reviewWindowHours: input.reviewWindowHours ?? 48,
      deliverySubmitted: input.deliverySubmitted ?? input.delivery != null,
      delivery: input.delivery ?? null,
      dispute: input.dispute ?? null,
      invoices: input.invoices ?? [],
    };
    this.deals.set(input.publicId, deal);
    return deal;
  }

  async getDealByPublicId(publicId: string): Promise<VaultDealRecord | null> {
    return this.deals.get(publicId) ?? null;
  }

  async listActiveDeals(): Promise<VaultDealRecord[]> {
    return [...this.deals.values()].filter(
      (deal) => !['RELEASED', 'REFUNDED', 'EXPIRED'].includes(deal.status),
    );
  }

  async createInvoice(_dealId: string, input: VaultInvoiceCreate): Promise<void> {
    const deal = [...this.deals.values()].find((candidate) => candidate.id === _dealId);
    if (!deal) throw new Error(`unknown deal ${_dealId}`);
    deal.invoices.push(
      invoiceRecord(input.role, input.paymentHash, {
        invoiceString: input.invoiceString,
        settlementAsset: input.settlementAsset,
        amountBaseUnits: input.amountBaseUnits,
        state: input.state,
        expiresAt: input.expiresAt,
        tlcExpiryAt: input.tlcExpiryAt ?? null,
        holdDeadlineAt: input.holdDeadlineAt,
        finalExpiryDeltaMs: input.finalExpiryDeltaMs,
        encryptedPreimage: input.encryptedPreimage ?? null,
        keyVersion: input.keyVersion ?? null,
      }),
    );
  }

  async updateInvoice(paymentHash: string, patch: VaultInvoicePatch): Promise<void> {
    for (const deal of this.deals.values()) {
      const invoice = deal.invoices.find((candidate) => candidate.paymentHash === paymentHash);
      if (!invoice) continue;
      if (patch.state !== undefined) invoice.state = patch.state;
      if (patch.receivedAt !== undefined) invoice.receivedAt = patch.receivedAt;
      if (patch.tlcExpiryAt !== undefined) invoice.tlcExpiryAt = patch.tlcExpiryAt;
      if (patch.holdDeadlineAt !== undefined) invoice.holdDeadlineAt = patch.holdDeadlineAt;
      if (patch.encryptedPreimage !== undefined) invoice.encryptedPreimage = patch.encryptedPreimage;
      if (patch.keyVersion !== undefined) invoice.keyVersion = patch.keyVersion;
      return;
    }
    throw new Error(`unknown invoice ${paymentHash}`);
  }

  async updateDeal(dealId: string, patch: VaultDealPatch): Promise<void> {
    const deal = [...this.deals.values()].find((candidate) => candidate.id === dealId);
    if (!deal) throw new Error(`unknown deal ${dealId}`);
    Object.assign(deal, patch);
  }

  async createDelivery(input: VaultDeliveryCreate): Promise<void> {
    const deal = [...this.deals.values()].find((candidate) => candidate.id === input.dealId);
    if (!deal) throw new Error(`unknown deal ${input.dealId}`);
    if (deal.deliverySubmitted) {
      throw new AppError('IDEMPOTENCY_CONFLICT', 'a delivery already exists for this deal', 409);
    }
    this.deliveries.push(input);
    deal.deliverySubmitted = true;
    deal.delivery = {
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.fileSize,
      ciphertextHash: input.ciphertextHash,
      plaintextHash: input.plaintextHash,
      fileKey: input.fileKey,
    };
  }

  async appendEvent(input: VaultEventCreate): Promise<void> {
    this.events.push(input);
  }

  async createDispute(input: { dealId: string; reason: string | null; evidence?: string | null }): Promise<void> {
    const deal = [...this.deals.values()].find((candidate) => candidate.id === input.dealId);
    if (!deal) throw new Error(`unknown deal ${input.dealId}`);
    const dispute: VaultDisputeRecord = {
      dealId: input.dealId,
      reason: input.reason,
      evidence: input.evidence ?? null,
      status: 'OPEN',
      resolutionNote: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: new Date(),
    };
    deal.dispute = dispute;
    this.disputes.set(input.dealId, dispute);
  }

  async updateDispute(dealId: string, patch: VaultDisputePatch): Promise<void> {
    const dispute = this.disputes.get(dealId);
    if (!dispute) throw new Error(`unknown dispute ${dealId}`);
    Object.assign(dispute, patch);
    const deal = [...this.deals.values()].find((candidate) => candidate.id === dealId);
    if (deal) deal.dispute = dispute;
  }

  async getDispute(dealId: string): Promise<VaultDisputeRecord | null> {
    return this.disputes.get(dealId) ?? null;
  }

  async listOpenDisputes(limit: number): Promise<OpenDisputeSummary[]> {
    const dealsById = new Map([...this.deals.values()].map((deal) => [deal.id, deal]));
    return [...this.disputes.values()]
      .filter((dispute) => dispute.status === 'OPEN')
      .slice(0, limit)
      .map((dispute) => {
        const deal = dealsById.get(dispute.dealId);
        return {
          publicId: deal?.publicId ?? 'unknown',
          title: deal?.publicId ?? 'unknown',
          dealStatus: deal?.status ?? 'DISPUTED',
          reason: dispute.reason,
          evidence: dispute.evidence,
          createdAt: dispute.createdAt,
        };
      });
  }

  async appendLedgerEntry(input: VaultLedgerCreate): Promise<void> {
    this.ledger.push(input);
  }
}

/** Fake Fiber node that tracks invoice states and payout calls. */
export class FakeFiberGateway implements FiberGateway {
  readonly invoices = new Map<string, FiberInvoiceStatusWire>();
  readonly invoiceAddresses = new Map<string, string>();
  readonly newInvoices: NewInvoiceParams[] = [];
  readonly payouts: SendPaymentParams[] = [];
  channels: FiberChannel[] = [];
  payoutStatus: FiberPaymentStatusWire = 'Success';

  setStatus(paymentHash: string, status: FiberInvoiceStatusWire): void {
    this.invoices.set(paymentHash, status);
  }

  async newInvoice(params: NewInvoiceParams): Promise<FiberNewInvoiceResult> {
    this.newInvoices.push(params);
    const address = `fiber:${params.paymentHash.slice(2, 10)}`;
    this.invoices.set(params.paymentHash, 'Open');
    this.invoiceAddresses.set(params.paymentHash, address);
    return { invoice_address: address, invoice: {} };
  }

  async getInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
    const status = this.invoices.get(paymentHash);
    if (!status) throw new Error(`unknown invoice ${paymentHash}`);
    return {
      invoice_address:
        this.invoiceAddresses.get(paymentHash) ?? `fiber:${paymentHash.slice(2, 10)}`,
      invoice: {},
      status,
    };
  }

  async listChannels(): Promise<FiberChannel[]> {
    return this.channels;
  }

  async settleInvoice(paymentHash: string): Promise<void> {
    const status = this.invoices.get(paymentHash);
    if (!status) throw new Error(`unknown invoice ${paymentHash}`);
    if (status !== 'Received') throw new Error(`cannot settle ${status} invoice`);
    this.invoices.set(paymentHash, 'Paid');
  }

  async cancelInvoice(paymentHash: string): Promise<FiberInvoiceResult> {
    const status = this.invoices.get(paymentHash);
    if (!status) throw new Error(`unknown invoice ${paymentHash}`);
    if (status === 'Paid') throw new Error('cannot cancel a Paid invoice');
    this.invoices.set(paymentHash, 'Cancelled');
    return this.getInvoice(paymentHash);
  }

  async sendPayment(params: SendPaymentParams): Promise<FiberPaymentResult> {
    this.payouts.push(params);
    return {
      payment_hash: `0x${'11'.repeat(32)}`,
      payment_preimage: null,
      status: this.payoutStatus,
      created_at: 0n,
      last_updated_at: 0n,
      failed_error: null,
      fee: 0n,
    };
  }
}

