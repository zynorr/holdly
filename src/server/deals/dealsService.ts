import { randomBytes } from 'node:crypto';
import { prisma } from '../db/client';
import { AppError } from '../errors';
import {
  calculateDealFees,
  parseUsdInputToCents,
  validateNewDealInput,
  type NewDealDraftInput,
} from '../../features/deals/money';
import { REVIEW_WINDOW_HOURS } from '../../features/deals/constants';
import { calculateBondAmountCents } from '../../features/deals/bond';
import { issueBuyerToken } from './buyerToken';

const PUBLIC_ID_LENGTH = 12;
const DEFAULT_BOND_BPS = 1_500;
const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const MS_PER_DAY = 86_400_000;

function toBase62(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) {
    value = value * 256n + BigInt(byte);
  }
  let encoded = '';
  while (value > 0n) {
    encoded = BASE62_ALPHABET[Number(value % 62n)] + encoded;
    value /= 62n;
  }
  return encoded;
}

export function generatePublicId(): string {
  return toBase62(randomBytes(9)).slice(0, PUBLIC_ID_LENGTH).toUpperCase();
}

export async function getDealByPublicId(publicId: string) {
  const deal = await prisma.deal.findUnique({ where: { publicId } });
  return deal;
}

/** Creator workspace list. Never includes the buyer-token hash. */
export async function listDealsForCreator(creatorId: string) {
  return prisma.deal.findMany({
    where: { creatorId },
    orderBy: { updatedAt: 'desc' },
    take: 100,
    select: {
      id: true,
      publicId: true,
      title: true,
      description: true,
      amountMinor: true,
      currency: true,
      settlementAsset: true,
      buyerName: true,
      buyerEmail: true,
      deadlineAt: true,
      reviewWindowHours: true,
      status: true,
      bondBps: true,
      bondAmountMinor: true,
      bondStatus: true,
      deliveryKeyStatus: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function createDealDraft(draft: NewDealDraftInput, actorId: string) {
  const validation = validateNewDealInput(draft);
  if (!validation.valid) {
    const details = Object.values(validation.errors).filter((error): error is string => error !== undefined).join('; ');
    throw new AppError('VALIDATION_ERROR', `Invalid deal draft: ${details}`, 400);
  }

  const amountMinor = parseUsdInputToCents(draft.amountUsd) ?? 0;
  const deadlineAt = new Date(Date.now() + draft.deliveryDays * MS_PER_DAY);
  const fees = calculateDealFees(amountMinor);
  const bondAmountMinor = BigInt(calculateBondAmountCents(amountMinor, DEFAULT_BOND_BPS));
  const buyerToken = issueBuyerToken();

  const deal = await prisma.$transaction(async (tx) => {
    const created = await tx.deal.create({
      data: {
        publicId: generatePublicId(),
        creator: { connect: { id: actorId } },
        title: draft.title.trim(),
        description: draft.description.trim(),
        amountMinor,
        currency: 'USD',
        // CKB is the currently funded and live-proven testnet rail. RUSD remains
        // available only when explicitly selected after its UDT funding gate passes.
        settlementAsset: 'CKB',
        buyerEmail: draft.clientEmail.trim(),
        buyerName: draft.clientName.trim(),
        deadlineAt,
        reviewWindowHours: REVIEW_WINDOW_HOURS,
        bondBps: DEFAULT_BOND_BPS,
        bondAmountMinor,
        buyerTokenHash: buyerToken.tokenHash,
        buyerTokenExpiresAt: buyerToken.expiresAt,
      },
    });

    await tx.dealEvent.create({
      data: {
        dealId: created.id,
        type: 'CREATED',
        actor: actorId,
        data: { publicId: created.publicId, buyerTokenExpiresAt: buyerToken.expiresAt.toISOString() },
      },
    });

    return created;
  });

  return { deal, fees, buyerToken: buyerToken.token, buyerTokenExpiresAt: buyerToken.expiresAt };
}

export async function computeDealDeadline(deliveryDays: number): Promise<Date> {
  return new Date(Date.now() + deliveryDays * MS_PER_DAY);
}

/** Rotates the buyer capability; previously issued links stop working immediately. */
export async function rotateBuyerToken(publicId: string, tokenHash: string, expiresAt: Date) {
  return prisma.deal.update({
    where: { publicId },
    data: { buyerTokenHash: tokenHash, buyerTokenExpiresAt: expiresAt },
  });
}
