import type { ApiDeal, VaultProjection } from '../../lib/api';
import type { DealState } from './types';
import { calculateDealFees } from './money';

/**
 * Receipt data for a persisted API deal. Fees are the modelled amounts; the
 * invoice lines show what Fiber actually held, which is the authoritative record.
 */
export interface LiveReceiptModel {
  publicId: string;
  title: string;
  status: DealState;
  createdAt: string;
  deadlineAt: string;
  buyerName: string;
  buyerEmail: string;
  grossCents: number;
  buyerFeeCents: number;
  buyerTotalCents: number;
  creatorEscrowFeeCents: number;
  creatorNetCents: number;
  bondCents: number;
  settlementAsset: string;
  bondStatus: string;
  payment: {
    state: string;
    amountBaseUnits: string;
    paymentHash: string | null;
    receivedAt: string | null;
  } | null;
  bond: {
    state: string;
    amountBaseUnits: string;
  } | null;
  delivery: {
    fileName: string | null;
    sizeBytes: number | null;
    plaintextHash: string | null;
    ciphertextHash: string | null;
  } | null;
}

export function buildLiveReceipt(deal: ApiDeal, vault: VaultProjection): LiveReceiptModel {
  const fees = calculateDealFees(Number(deal.amountMinor));
  const payment = vault.paymentInvoice;
  const bond = vault.bondInvoice;

  return {
    publicId: deal.publicId,
    title: deal.title,
    status: vault.status ?? deal.status,
    createdAt: deal.createdAt,
    deadlineAt: vault.deliveryDeadlineAt ?? deal.deadlineAt,
    buyerName: deal.buyerName,
    buyerEmail: deal.buyerEmail,
    grossCents: fees.grossUsdCents,
    buyerFeeCents: fees.buyerFeeCents,
    buyerTotalCents: fees.buyerTotalDueCents,
    creatorEscrowFeeCents: fees.creatorEscrowFeeCents,
    creatorNetCents: fees.creatorNetAfterEscrowCents,
    bondCents: Number(vault.bondAmountMinor ?? deal.bondAmountMinor),
    settlementAsset: vault.settlementAsset ?? deal.settlementAsset,
    bondStatus: vault.bondStatus ?? deal.bondStatus,
    payment: payment
      ? {
          state: payment.state,
          amountBaseUnits: payment.amountBaseUnits,
          paymentHash: payment.paymentHash,
          receivedAt: payment.receivedAt,
        }
      : null,
    bond: bond
      ? {
          state: bond.state,
          amountBaseUnits: bond.amountBaseUnits,
        }
      : null,
    delivery: vault.delivery
      ? {
          fileName: vault.delivery.fileName,
          sizeBytes: vault.delivery.sizeBytes,
          plaintextHash: vault.delivery.plaintextHash,
          ciphertextHash: vault.delivery.ciphertextHash,
        }
      : null,
  };
}
