import {
  calculateBondAmountCents,
  isValidBondBps,
} from '../../features/deals/bond';
import { usdCentsToRusdBaseUnits } from '../../features/deals/money';
import { computeHoldPolicy, type HoldPolicy } from './holdPolicy';

/** The creator must fund the bond within this window after the buyer pays. */
export const BOND_FUNDING_WINDOW_HOURS = 24;
const HOUR_MS = 3_600_000;

export interface BondPolicyInput {
  grossUsdCents: number;
  bondBps: number;
  paymentReceivedAt: Date;
  deliverableDeadlineAt: Date;
  reviewWindowHours: number;
  finalExpiryDeltaMs: bigint;
  paymentTlcExpiryAt: Date | null;
  now: Date;
}

export interface BondPolicy {
  bondRequired: boolean;
  bondBps: number;
  bondAmountCents: number;
  bondAmountRusdBaseUnits: string;
  /** Null when the deal has no bond. */
  fundingDeadlineAt: Date | null;
  /** The deal-level hold deadline shared by the payment and bond holds. */
  holdPolicy: HoldPolicy;
}

/**
 * A delivery bond is a second hold invoice funded by the creator. It must be
 * funded after the buyer's payment is held, and it must remain held until the
 * deal's hold deadline. The funding window is capped before the deal deadline
 * so the worker always has time to cancel/refund if the bond never arrives.
 */
export function computeBondPolicy(input: BondPolicyInput): BondPolicy {
  if (!isValidBondBps(input.bondBps)) {
    throw new RangeError(`Invalid bondBps: ${String(input.bondBps)}`);
  }

  const holdPolicy = computeHoldPolicy({
    deliverableDeadlineAt: input.deliverableDeadlineAt,
    reviewWindowHours: input.reviewWindowHours,
    bufferHours: 1,
    finalExpiryDeltaMs: input.finalExpiryDeltaMs,
    tlcExpiryAt: input.paymentTlcExpiryAt,
    now: input.now,
  });

  const bondAmountCents = calculateBondAmountCents(input.grossUsdCents, input.bondBps);
  if (bondAmountCents === 0) {
    return {
      bondRequired: false,
      bondBps: 0,
      bondAmountCents: 0,
      bondAmountRusdBaseUnits: usdCentsToRusdBaseUnits(0),
      fundingDeadlineAt: null,
      holdPolicy,
    };
  }

  const uncappedFundingDeadline = new Date(
    input.paymentReceivedAt.getTime() + BOND_FUNDING_WINDOW_HOURS * HOUR_MS,
  );
  const latestFundingDeadline = new Date(holdPolicy.holdDeadlineAt.getTime() - HOUR_MS);
  const fundingDeadlineAt = new Date(
    Math.min(uncappedFundingDeadline.getTime(), latestFundingDeadline.getTime()),
  );

  if (fundingDeadlineAt.getTime() <= input.paymentReceivedAt.getTime()) {
    throw new RangeError(
      'bond funding window is shorter than the safety buffer; cancel the payment instead of requesting a bond',
    );
  }

  return {
    bondRequired: true,
    bondBps: input.bondBps,
    bondAmountCents,
    bondAmountRusdBaseUnits: usdCentsToRusdBaseUnits(bondAmountCents),
    fundingDeadlineAt,
    holdPolicy,
  };
}
