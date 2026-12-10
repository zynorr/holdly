import { Prisma } from '@prisma/client';
import { prisma } from '../db/client';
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
import { deliveryManifestSchema } from '../delivery/encryptedDelivery';

const dealInclude = {
  fiberInvoices: { include: { preimage: true } },
  deliveries: { orderBy: { createdAt: 'desc' }, take: 1 },
  dispute: true,
} satisfies Prisma.DealInclude;

type DealWithRelations = Prisma.DealGetPayload<{ include: typeof dealInclude }>;
type InvoiceWithPreimage = DealWithRelations['fiberInvoices'][number];

function mapInvoice(invoice: InvoiceWithPreimage): VaultInvoiceRecord {
  return {
    role: invoice.role,
    paymentHash: invoice.paymentHash,
    invoiceString: invoice.invoiceString,
    settlementAsset: invoice.settlementAsset,
    amountBaseUnits: invoice.amountBaseUnits,
    state: invoice.state,
    expiresAt: invoice.expiresAt,
    receivedAt: invoice.receivedAt,
    tlcExpiryAt: invoice.tlcExpiryAt,
    holdDeadlineAt: invoice.holdDeadlineAt,
    finalExpiryDeltaMs: invoice.finalExpiryDeltaMs,
    encryptedPreimage: invoice.preimage?.ciphertext ?? null,
    keyVersion: invoice.preimage?.keyVersion ?? null,
  };
}

function mapDeal(deal: DealWithRelations): VaultDealRecord {
  const delivery = deal.deliveries[0] ?? null;
  return {
    id: deal.id,
    publicId: deal.publicId,
    creatorId: deal.creatorId,
    status: deal.status,
    amountMinor: deal.amountMinor,
    settlementAsset: deal.settlementAsset,
    bondBps: deal.bondBps,
    bondAmountMinor: deal.bondAmountMinor,
    bondStatus: deal.bondStatus,
    bondFundingDeadlineAt: deal.bondFundingDeadlineAt,
    deliveryKeyStatus: deal.deliveryKeyStatus,
    deadlineAt: deal.deadlineAt,
    reviewWindowHours: deal.reviewWindowHours,
    buyerTokenHash: deal.buyerTokenHash,
    buyerTokenExpiresAt: deal.buyerTokenExpiresAt,
    deliverySubmitted: delivery !== null,
    delivery: delivery
      ? {
          fileName: delivery.fileName,
          mimeType: delivery.mimeType,
          sizeBytes: delivery.fileSize,
          ciphertextHash: delivery.ciphertextHash,
          plaintextHash: delivery.plaintextHash,
          fileKey: delivery.fileKey,
          deliveredAt: delivery.createdAt,
          manifest: deliveryManifestSchema.safeParse(delivery.manifest).data ?? null,
        }
      : null,
    dispute: deal.dispute
      ? {
          dealId: deal.id,
          reason: deal.dispute.reason,
          evidence: deal.dispute.evidence,
          status: deal.dispute.status,
          resolutionNote: deal.dispute.resolutionNote,
          resolvedBy: deal.dispute.resolvedBy,
          resolvedAt: deal.dispute.resolvedAt,
          createdAt: deal.dispute.createdAt,
        }
      : null,
    invoices: deal.fiberInvoices.map(mapInvoice),
  };
}

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

/**
 * Prisma implementation of the vault persistence port. The service layer never
 * imports Prisma directly, so orchestration tests can use an in-memory repo.
 */
export const prismaVaultRepository: VaultRepository = {
  async getDealByPublicId(publicId: string): Promise<VaultDealRecord | null> {
    const deal = await prisma.deal.findUnique({ where: { publicId }, include: dealInclude });
    return deal ? mapDeal(deal) : null;
  },

  async listActiveDeals(limit: number): Promise<VaultDealRecord[]> {
    const deals = await prisma.deal.findMany({
      where: { status: { notIn: ['RELEASED', 'REFUNDED', 'EXPIRED'] } },
      include: dealInclude,
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    return deals.map(mapDeal);
  },

  async createInvoice(dealId: string, input: VaultInvoiceCreate): Promise<void> {
    await prisma.fiberInvoice.create({
      data: {
        dealId,
        role: input.role,
        paymentHash: input.paymentHash,
        invoiceString: input.invoiceString,
        settlementAsset: input.settlementAsset,
        amountBaseUnits: input.amountBaseUnits,
        state: input.state,
        expiresAt: input.expiresAt,
        tlcExpiryAt: input.tlcExpiryAt ?? null,
        holdDeadlineAt: input.holdDeadlineAt,
        finalExpiryDeltaMs: input.finalExpiryDeltaMs,
        preimage:
          input.encryptedPreimage && input.keyVersion
            ? { create: { ciphertext: input.encryptedPreimage, keyVersion: input.keyVersion } }
            : undefined,
      },
    });
  },

  async updateInvoice(paymentHash: string, patch: VaultInvoicePatch): Promise<void> {
    const data: Prisma.FiberInvoiceUpdateInput = {};
    if (patch.state !== undefined) data.state = patch.state;
    if (patch.receivedAt !== undefined) data.receivedAt = patch.receivedAt;
    if (patch.tlcExpiryAt !== undefined) data.tlcExpiryAt = patch.tlcExpiryAt;
    if (patch.settledAt !== undefined) data.settledAt = patch.settledAt;
    if (patch.holdDeadlineAt !== undefined) data.holdDeadlineAt = patch.holdDeadlineAt;
    if (patch.encryptedPreimage && patch.keyVersion) {
      data.preimage = {
        upsert: {
          create: { ciphertext: patch.encryptedPreimage, keyVersion: patch.keyVersion },
          update: { ciphertext: patch.encryptedPreimage, keyVersion: patch.keyVersion },
        },
      };
    }
    await prisma.fiberInvoice.update({ where: { paymentHash }, data });
  },

  async updateDeal(dealId: string, patch: VaultDealPatch): Promise<void> {
    const data: Prisma.DealUpdateInput = {};
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.bondStatus !== undefined) data.bondStatus = patch.bondStatus;
    if (patch.bondFundingDeadlineAt !== undefined) {
      data.bondFundingDeadlineAt = patch.bondFundingDeadlineAt;
    }
    if (patch.deliveryKeyStatus !== undefined) {
      data.deliveryKeyStatus = patch.deliveryKeyStatus;
    }
    await prisma.deal.update({ where: { id: dealId }, data });
  },

  async createDelivery(input: VaultDeliveryCreate): Promise<void> {
    try {
      await prisma.delivery.create({
        data: {
          dealId: input.dealId,
          note: input.note,
          fileName: input.fileName,
          fileSize: input.fileSize,
          mimeType: input.mimeType,
          encrypted: true,
          manifest: json(input.manifest),
          ciphertextHash: input.ciphertextHash,
          plaintextHash: input.plaintextHash,
          fileKey: input.fileKey,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('IDEMPOTENCY_CONFLICT', 'a delivery already exists for this deal', 409);
      }
      throw error;
    }
  },

  async createDispute(input: { dealId: string; reason: string | null; evidence?: string | null }): Promise<void> {
    await prisma.dispute.upsert({
      where: { dealId: input.dealId },
      create: { dealId: input.dealId, reason: input.reason, evidence: input.evidence ?? null, status: 'OPEN' },
      update: {
        reason: input.reason,
        evidence: input.evidence ?? null,
        status: 'OPEN',
        resolutionNote: null,
        resolvedBy: null,
        resolvedAt: null,
      },
    });
  },

  async updateDispute(dealId: string, patch: VaultDisputePatch): Promise<void> {
    await prisma.dispute.update({
      where: { dealId },
      data: {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.resolutionNote !== undefined ? { resolutionNote: patch.resolutionNote } : {}),
        ...(patch.resolvedBy !== undefined ? { resolvedBy: patch.resolvedBy } : {}),
        ...(patch.resolvedAt !== undefined ? { resolvedAt: patch.resolvedAt } : {}),
      },
    });
  },

  async listOpenDisputes(limit: number): Promise<OpenDisputeSummary[]> {
    const rows = await prisma.dispute.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: { deal: { select: { publicId: true, title: true, status: true } } },
    });
    return rows.map((row) => ({
      publicId: row.deal.publicId,
      title: row.deal.title,
      dealStatus: row.deal.status,
      reason: row.reason,
      evidence: row.evidence,
      createdAt: row.createdAt,
    }));
  },

  async getDispute(dealId: string): Promise<VaultDisputeRecord | null> {
    const dispute = await prisma.dispute.findUnique({ where: { dealId } });
    if (!dispute) return null;
    return {
      dealId: dispute.dealId,
      reason: dispute.reason,
      evidence: dispute.evidence,
      status: dispute.status,
      resolutionNote: dispute.resolutionNote,
      resolvedBy: dispute.resolvedBy,
      resolvedAt: dispute.resolvedAt,
      createdAt: dispute.createdAt,
    };
  },

  async appendEvent(input: VaultEventCreate): Promise<void> {
    await prisma.dealEvent.create({
      data: {
        dealId: input.dealId,
        type: input.type,
        actor: input.actor,
        data: input.data === undefined ? undefined : json(input.data),
      },
    });
  },

  async appendLedgerEntry(input: VaultLedgerCreate): Promise<void> {
    await prisma.ledgerEntry.create({
      data: {
        dealId: input.dealId,
        type: input.type,
        amountMinor: input.amountMinor,
        currency: input.currency,
        metadata: input.metadata === undefined ? undefined : json(input.metadata),
      },
    });
  },
};
