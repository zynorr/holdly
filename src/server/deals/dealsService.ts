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

const PUBLIC_ID_LENGTH = 12;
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

export async function createDealDraft(draft: NewDealDraftInput, actorId: string) {
  const validation = validateNewDealInput(draft);
  if (!validation.valid) {
    const details = Object.values(validation.errors).filter((error): error is string => error !== undefined).join('; ');
    throw new AppError('VALIDATION_ERROR', `Invalid deal draft: ${details}`, 400);
  }

  const amountMinor = parseUsdInputToCents(draft.amountUsd) ?? 0;
  const deadlineAt = new Date(Date.now() + draft.deliveryDays * MS_PER_DAY);
  const fees = calculateDealFees(amountMinor);

  const deal = await prisma.deal.create({
    data: {
      publicId: generatePublicId(),
      creator: { connect: { id: actorId } },
      title: draft.title.trim(),
      description: draft.description.trim(),
      amountMinor,
      currency: 'USD',
      buyerEmail: draft.clientEmail.trim(),
      buyerName: draft.clientName.trim(),
      deadlineAt,
      reviewWindowHours: REVIEW_WINDOW_HOURS,
    },
  });

  await prisma.dealEvent.create({
    data: {
      dealId: deal.id,
      type: 'CREATED',
      actor: actorId,
      data: { publicId: deal.publicId },
    },
  });

  return { deal, fees };
}

export async function computeDealDeadline(deliveryDays: number): Promise<Date> {
  return new Date(Date.now() + deliveryDays * MS_PER_DAY);
}
