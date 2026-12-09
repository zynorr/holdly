import { applyBpsToCents, calculateDealFees, usdCentsToRusdBaseUnits } from './money';
import type { FeeBreakdownValues } from './types';

/**
 * Delivery-bond presets shown in the UI. The bond is funded by the creator and
 * held in a second Fiber hold invoice; it is not part of the buyer's checkout
 * total (docs/vault.md §3).
 */
export const BOND_BPS_PRESETS = [1000, 1500, 2000] as const;
export const DEFAULT_BOND_BPS = 1500;
export const MAX_BOND_BPS = 2500;

export function isValidBondBps(bondBps: number): boolean {
  return Number.isInteger(bondBps) && bondBps >= 0 && bondBps <= MAX_BOND_BPS;
}

export function assertBondBps(bondBps: number): void {
  if (!isValidBondBps(bondBps)) {
    throw new RangeError(
      `bondBps must be an integer between 0 and ${MAX_BOND_BPS}, got ${String(bondBps)}`,
    );
  }
}

/**
 * Rounds the same way as every other basis-point fee in the app. A 15% bond on
 * $750.00 is $112.50 (11,250 cents).
 */
export function calculateBondAmountCents(grossUsdCents: number, bondBps: number): number {
  assertBondBps(bondBps);
  return bondBps === 0 ? 0 : applyBpsToCents(grossUsdCents, bondBps);
}

export interface VaultTotals {
  fees: FeeBreakdownValues;
  bondRequired: boolean;
  bondBps: number;
  bondAmountCents: number;
  bondAmountRusdBaseUnits: string;
  /** The buyer pays the normal checkout total; the bond is funded separately. */
  buyerTotalDueCents: number;
  /** Refund plus seized bond if the creator misses the hold deadline. */
  buyerRefundPlusBondCents: number;
}

export function calculateVaultTotals(grossUsdCents: number, bondBps: number): VaultTotals {
  const fees = calculateDealFees(grossUsdCents);
  const bondAmountCents = calculateBondAmountCents(grossUsdCents, bondBps);

  return {
    fees,
    bondRequired: bondAmountCents > 0,
    bondBps,
    bondAmountCents,
    bondAmountRusdBaseUnits: usdCentsToRusdBaseUnits(bondAmountCents),
    buyerTotalDueCents: fees.buyerTotalDueCents,
    buyerRefundPlusBondCents: fees.buyerTotalDueCents + bondAmountCents,
  };
}
