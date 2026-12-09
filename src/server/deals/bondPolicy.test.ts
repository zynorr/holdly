import { describe, expect, it } from 'vitest';
import { computeBondPolicy, BOND_FUNDING_WINDOW_HOURS } from './bondPolicy';

const DEADLINE = new Date('2026-12-14T17:00:00Z');
const RECEIVED = new Date('2026-12-09T12:00:00Z');
const TLC = new Date('2026-12-20T17:00:00Z');

function input(overrides: Partial<Parameters<typeof computeBondPolicy>[0]> = {}) {
  return {
    grossUsdCents: 75_000,
    bondBps: 1500,
    paymentReceivedAt: RECEIVED,
    deliverableDeadlineAt: DEADLINE,
    reviewWindowHours: 48,
    finalExpiryDeltaMs: 604_800_000n,
    paymentTlcExpiryAt: TLC,
    now: RECEIVED,
    ...overrides,
  };
}

describe('delivery bond policy', () => {
  it('computes the bond amount and a 24-hour funding window', () => {
    const policy = computeBondPolicy(input());

    expect(policy.bondRequired).toBe(true);
    expect(policy.bondAmountCents).toBe(11_250);
    expect(policy.bondAmountRusdBaseUnits).toBe('11250000000');
    expect(policy.fundingDeadlineAt?.toISOString()).toBe('2026-12-10T12:00:00.000Z');
    expect(policy.holdPolicy.holdDeadlineAt.toISOString()).toBe('2026-12-16T17:00:00.000Z');
  });

  it('caps the funding window before the deal hold deadline', () => {
    const policy = computeBondPolicy(
      input({
        paymentReceivedAt: new Date('2026-12-16T12:00:00Z'),
        now: new Date('2026-12-16T12:00:00Z'),
      }),
    );

    expect(policy.fundingDeadlineAt?.toISOString()).toBe('2026-12-16T16:00:00.000Z');
    expect(policy.fundingDeadlineAt!.getTime()).toBeLessThan(
      policy.holdPolicy.holdDeadlineAt.getTime(),
    );
  });

  it('rejects a bond request when the funding window is already unsafe', () => {
    expect(() =>
      computeBondPolicy(
        input({
          paymentReceivedAt: new Date('2026-12-16T16:30:00Z'),
          now: new Date('2026-12-16T16:30:00Z'),
        }),
      ),
    ).toThrow(/safety buffer/);
  });

  it('returns no bond requirements when the rate is zero', () => {
    const policy = computeBondPolicy(input({ bondBps: 0 }));

    expect(policy.bondRequired).toBe(false);
    expect(policy.bondAmountCents).toBe(0);
    expect(policy.fundingDeadlineAt).toBeNull();
  });

  it('rejects an invalid bond rate', () => {
    expect(() => computeBondPolicy(input({ bondBps: 9999 }))).toThrow(RangeError);
  });

  it('documents the funding window constant used by the worker', () => {
    expect(BOND_FUNDING_WINDOW_HOURS).toBe(24);
  });
});
