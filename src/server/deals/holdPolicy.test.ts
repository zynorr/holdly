import { describe, expect, it } from 'vitest';
import { computeHoldPolicy, demoHoldPolicy } from './holdPolicy';

describe('Holdly demo hold policy', () => {
  it('sets the hold deadline to the end of the review window when the TLC expiry is later', () => {
    const deadline = new Date('2026-12-15T12:00:00Z');
    const tlcExpiry = new Date('2026-12-20T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: 604_800_000n,
      tlcExpiryAt: tlcExpiry,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.finalExpiryDeltaMs).toBe(604_800_000n);
    expect(policy.reviewWindowEndsAt).toEqual(new Date('2026-12-17T12:00:00Z'));
  });

  it('sets the hold deadline to the TLC expiry minus the buffer when the TLC expires first', () => {
    const deadline = new Date('2026-12-20T12:00:00Z');
    const tlcExpiry = new Date('2026-12-18T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: 604_800_000n,
      tlcExpiryAt: tlcExpiry,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-18T11:00:00Z'));
  });

  it('uses the end of the review window when no TLC expiry is known', () => {
    const deadline = new Date('2026-12-15T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: 604_800_000n,
      tlcExpiryAt: null,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
  });

  it('demoHoldPolicy uses the confirmed 7-day final expiry delta and 1-hour buffer', () => {
    const policy = demoHoldPolicy(new Date('2026-12-15T12:00:00Z'), new Date('2026-12-20T12:00:00Z'));
    expect(policy.finalExpiryDeltaMs).toBe(604_800_000n);
    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.reviewWindowEndsAt).toEqual(new Date('2026-12-17T12:00:00Z'));
  });
});
