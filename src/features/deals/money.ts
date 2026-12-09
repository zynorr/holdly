import {
  BUYER_FEE_BPS,
  CKB_SHANNONS_PER_USD_CENT,
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
  RUSD_BASE_UNITS_PER_CENT,
  RUSD_DECIMALS,
  TOTAL_CASHOUT_BPS,
  TOTAL_KEEP_RUSD_BPS,
} from './constants';
import type { FeeBreakdownValues } from './types';

export type SettlementAsset = 'CKB' | 'RUSD';

function assertSafeIntegerCents(cents: number): number {
  if (!Number.isFinite(cents) || !Number.isInteger(cents) || cents < 0) {
    throw new RangeError(`Expected non-negative integer USD cents, got ${String(cents)}`);
  }
  return cents;
}

export function applyBpsToCents(cents: number, bps: number): number {
  const safeCents = assertSafeIntegerCents(cents);
  return Math.round((safeCents * bps) / 10_000);
}

export function usdCentsToRusdBaseUnits(cents: number): string {
  const safeCents = assertSafeIntegerCents(cents);
  return (BigInt(safeCents) * RUSD_BASE_UNITS_PER_CENT).toString();
}

export function usdCentsToCkbShannons(cents: number): string {
  const safeCents = assertSafeIntegerCents(cents);
  return (BigInt(safeCents) * CKB_SHANNONS_PER_USD_CENT).toString();
}

export function usdCentsToSettlementBaseUnits(cents: number, asset: SettlementAsset): string {
  return asset === 'CKB' ? usdCentsToCkbShannons(cents) : usdCentsToRusdBaseUnits(cents);
}

export function rusdBaseUnitsToUsdCents(baseUnits: string): number {
  const trimmed = baseUnits.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new RangeError(`Invalid RUSD base units string: "${baseUnits}"`);
  }
  const value = BigInt(trimmed);
  return Number(value / RUSD_BASE_UNITS_PER_CENT);
}

export function formatUsdFromCents(cents: number): string {
  const safeCents = assertSafeIntegerCents(cents);
  const wholeDollars = Math.floor(safeCents / 100);
  const remainderCents = safeCents % 100;
  const formattedWhole = wholeDollars.toLocaleString('en-US');
  return `$${formattedWhole}.${String(remainderCents).padStart(2, '0')}`;
}

export function formatRusdFromBaseUnits(baseUnits: string): string {
  const trimmed = baseUnits.trim();
  if (!/^\d+$/.test(trimmed)) {
    return '0.00 RUSD';
  }
  const value = BigInt(trimmed);
  const scale = 10n ** BigInt(RUSD_DECIMALS);
  const hundredthsScale = 10n ** BigInt(RUSD_DECIMALS - 2);
  const whole = value / scale;
  const fracTwoDecimals = (value % scale) / hundredthsScale;
  return `${whole.toLocaleString('en-US')}.${String(fracTwoDecimals).padStart(2, '0')} RUSD`;
}

/**
 * Formats basis points without floating-point arithmetic.
 * 450 → "4.5%", 300 → "3.0%", 750 → "7.5%", 950 → "9.5%".
 */
export function formatBpsPercent(bps: number): string {
  if (!Number.isFinite(bps) || !Number.isInteger(bps)) {
    throw new RangeError(`Expected integer basis points, got ${String(bps)}`);
  }
  const sign = bps < 0 ? '-' : '';
  const absolute = Math.abs(bps);
  const whole = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  const fraction = String(remainder).padStart(2, '0').replace(/0$/, '');
  return `${sign}${whole}.${fraction}%`;
}

export function calculateDealFees(grossUsdCents: number): FeeBreakdownValues {
  const safeGross = assertSafeIntegerCents(grossUsdCents);
  const buyerFeeCents = applyBpsToCents(safeGross, BUYER_FEE_BPS);
  const buyerTotalDueCents = safeGross + buyerFeeCents;
  const creatorEscrowFeeCents = applyBpsToCents(safeGross, CREATOR_ESCROW_FEE_BPS);
  const creatorNetAfterEscrowCents = safeGross - creatorEscrowFeeCents;
  const creatorCashoutFeeCents = applyBpsToCents(safeGross, CREATOR_CASHOUT_FEE_BPS);
  const creatorNetAfterCashoutCents = creatorNetAfterEscrowCents - creatorCashoutFeeCents;
  const totalFeesKeepRusdCents = buyerFeeCents + creatorEscrowFeeCents;
  const totalFeesWithCashoutCents = totalFeesKeepRusdCents + creatorCashoutFeeCents;

  return {
    grossUsdCents: safeGross,
    grossRusdBaseUnits: usdCentsToRusdBaseUnits(safeGross),
    buyerFeeCents,
    buyerTotalDueCents,
    buyerTotalDueRusdBaseUnits: usdCentsToRusdBaseUnits(buyerTotalDueCents),
    creatorEscrowFeeCents,
    creatorNetAfterEscrowCents,
    creatorNetAfterEscrowRusdBaseUnits: usdCentsToRusdBaseUnits(creatorNetAfterEscrowCents),
    creatorCashoutFeeCents,
    creatorNetAfterCashoutCents,
    totalFeesKeepRusdCents,
    totalFeesWithCashoutCents,
    keepRusdAllInPercent: formatBpsPercent(TOTAL_KEEP_RUSD_BPS),
    cashoutAllInPercent: formatBpsPercent(TOTAL_CASHOUT_BPS),
  };
}

/**
 * Parses a decimal USD string (e.g. "750" or "750.25") into integer cents
 * without floating-point arithmetic.
 */
export function parseUsdInputToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const parts = cleaned.split('.');
  const dollarsPart = parts[0] ?? '0';
  const centsPart = (parts[1] ?? '').padEnd(2, '0');
  const cents = Number(dollarsPart) * 100 + Number(centsPart);
  if (!Number.isSafeInteger(cents)) {
    return null;
  }
  return cents;
}

export interface NewDealDraftInput {
  title: string;
  description: string;
  clientName: string;
  clientEmail: string;
  amountUsd: string;
  deliveryDays: number;
}

export interface NewDealValidationErrors {
  title?: string;
  description?: string;
  clientName?: string;
  clientEmail?: string;
  amountUsd?: string;
  deliveryDays?: string;
}

export function validateNewDealInput(input: NewDealDraftInput): {
  valid: boolean;
  parsedAmountCents: number | null;
  errors: NewDealValidationErrors;
} {
  const errors: NewDealValidationErrors = {};

  if (input.title.trim().length < 3) {
    errors.title = 'Enter a short project title (at least 3 characters).';
  }
  if (input.description.trim().length < 10) {
    errors.description = 'Describe the deliverables so your client knows what approval covers.';
  }
  if (input.clientName.trim().length < 2) {
    errors.clientName = 'Enter the client or company name.';
  }
  const email = input.clientEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.clientEmail = 'Enter a valid client email address.';
  }

  const parsedAmountCents = parseUsdInputToCents(input.amountUsd);
  if (parsedAmountCents === null || parsedAmountCents <= 0) {
    errors.amountUsd = 'Enter a project amount greater than $0.00.';
  }

  if (!Number.isInteger(input.deliveryDays) || input.deliveryDays < 1 || input.deliveryDays > 60) {
    errors.deliveryDays = 'Delivery deadline must be between 1 and 60 days.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    parsedAmountCents,
    errors,
  };
}
