export interface HoldPolicyInput {
  deliverableDeadlineAt: Date;
  reviewWindowHours: number;
  bufferHours: number;
  finalExpiryDeltaMs: bigint;
  tlcExpiryAt: Date | null;
  now: Date;
}

export interface HoldPolicy {
  finalExpiryDeltaMs: bigint;
  requiredHoldAt: Date;
  holdDeadlineAt: Date;
  reviewWindowEndsAt: Date;
}

const HOUR_MS = 3_600_000;

function assertNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative finite number, got ${String(value)}`);
  }
}

/**
 * Demo hold policy (docs/fiber.md §5.2): 5-day deliverable deadline, 48-hour
 * buyer review window, 7-day hold (`final_expiry_delta_ms`), 1-hour safety buffer.
 *
 * `requiredHoldAt` is the minimum TLC expiry the app may accept:
 *
 *   max(now + buffer, deadline + review window + buffer)
 *
 * `holdDeadlineAt` is the app cancel/settle deadline: the earlier of the end of
 * the buyer review window and the held TLC expiry minus the buffer. The worker
 * calls `cancel_invoice` at this moment; the app never relies on invoice expiry
 * after `Received`.
 */
export function computeHoldPolicy(input: HoldPolicyInput): HoldPolicy {
  assertNonNegative(input.reviewWindowHours, 'reviewWindowHours');
  assertNonNegative(input.bufferHours, 'bufferHours');
  if (input.finalExpiryDeltaMs < 0n) {
    throw new RangeError(`finalExpiryDeltaMs must be non-negative, got ${input.finalExpiryDeltaMs.toString()}`);
  }

  const reviewWindowEndsAt = new Date(input.deliverableDeadlineAt.getTime() + input.reviewWindowHours * HOUR_MS);
  const bufferMs = input.bufferHours * HOUR_MS;

  const requiredHoldAt = new Date(
    Math.max(input.now.getTime() + bufferMs, reviewWindowEndsAt.getTime() + bufferMs),
  );

  const tlcExpiryMinusBuffer =
    input.tlcExpiryAt !== null ? new Date(input.tlcExpiryAt.getTime() - bufferMs) : null;

  const holdDeadlineAt =
    tlcExpiryMinusBuffer !== null && tlcExpiryMinusBuffer.getTime() < reviewWindowEndsAt.getTime()
      ? tlcExpiryMinusBuffer
      : reviewWindowEndsAt;

  return {
    finalExpiryDeltaMs: input.finalExpiryDeltaMs,
    requiredHoldAt,
    holdDeadlineAt,
    reviewWindowEndsAt,
  };
}

/**
 * Returns true only when the observed held-TLC expiry covers the required hold.
 * A missing TLC expiry is not acceptable: the app must not show "Payment
 * secured" without evidence from `list_channels`.
 */
export function canAcceptHold(policy: HoldPolicy, tlcExpiryAt: Date | null): boolean {
  return tlcExpiryAt !== null && tlcExpiryAt.getTime() >= policy.requiredHoldAt.getTime();
}

/**
 * Convenience factory for the demo hold values confirmed in the Fiber spike
 * (docs/fiber.md §5.2): 7-day final expiry delta, 48-hour review window,
 * 1-hour buffer. The deliverable deadline is supplied by the deal.
 */
export function demoHoldPolicy(
  deliverableDeadlineAt: Date,
  tlcExpiryAt: Date | null,
  now: Date = new Date(),
): HoldPolicy {
  return computeHoldPolicy({
    deliverableDeadlineAt,
    reviewWindowHours: 48,
    bufferHours: 1,
    finalExpiryDeltaMs: 604_800_000n,
    tlcExpiryAt,
    now,
  });
}
