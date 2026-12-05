export interface HoldPolicyInput {
  deliverableDeadlineAt: Date;
  reviewWindowHours: number;
  bufferHours: number;
  finalExpiryDeltaMs: bigint;
  tlcExpiryAt: Date | null;
}

export interface HoldPolicy {
  finalExpiryDeltaMs: bigint;
  holdDeadlineAt: Date;
  reviewWindowEndsAt: Date;
}

const HOUR_MS = 3_600_000;

/**
 * Demo hold policy (docs/fiber.md §5.2): 5-day deliverable deadline, 48-hour
 * buyer review window, 7-day hold (`final_expiry_delta_ms`), 1-hour safety buffer.
 *
 * `holdDeadlineAt` is the app cancel/settle deadline: the earlier of the end of
 * the buyer review window and the held TLC expiry minus the buffer. The worker
 * calls `cancel_invoice` at this moment; the app never relies on invoice expiry
 * after `Received`.
 */
export function computeHoldPolicy(input: HoldPolicyInput): HoldPolicy {
  const reviewWindowEndsAt = new Date(input.deliverableDeadlineAt.getTime() + input.reviewWindowHours * HOUR_MS);

  const tlcExpiryMinusBuffer =
    input.tlcExpiryAt !== null ? new Date(input.tlcExpiryAt.getTime() - input.bufferHours * HOUR_MS) : null;

  const holdDeadlineAt =
    tlcExpiryMinusBuffer !== null && tlcExpiryMinusBuffer.getTime() < reviewWindowEndsAt.getTime()
      ? tlcExpiryMinusBuffer
      : reviewWindowEndsAt;

  return {
    finalExpiryDeltaMs: input.finalExpiryDeltaMs,
    holdDeadlineAt,
    reviewWindowEndsAt,
  };
}

/**
 * Convenience factory for the demo hold values confirmed in the Fiber spike
 * (docs/fiber.md §5.2): 7-day final expiry delta, 48-hour review window,
 * 1-hour buffer. The deliverable deadline is supplied by the deal.
 */
export function demoHoldPolicy(deliverableDeadlineAt: Date, tlcExpiryAt: Date | null): HoldPolicy {
  return computeHoldPolicy({
    deliverableDeadlineAt,
    reviewWindowHours: 48,
    bufferHours: 1,
    finalExpiryDeltaMs: 604_800_000n,
    tlcExpiryAt,
  });
}
