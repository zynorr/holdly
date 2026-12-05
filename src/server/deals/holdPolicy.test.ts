import { describe, expect, it } from 'vitest';
import { canAcceptHold, computeHoldPolicy, demoHoldPolicy } from './holdPolicy';

const NOW = new Date('2026-12-10T12:00:00Z');
const FINAL_EXPIRY_DELTA_MS = 604_800_000n;

describe('Holdly demo hold policy', () => {
  it('sets the hold deadline to the end of the review window when the TLC expiry is later', () => {
    const deadline = new Date('2026-12-15T12:00:00Z');
    const tlcExpiry = new Date('2026-12-20T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
      tlcExpiryAt: tlcExpiry,
      now: NOW,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.reviewWindowEndsAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.requiredHoldAt).toEqual(new Date('2026-12-17T13:00:00Z'));
    expect(policy.finalExpiryDeltaMs).toBe(FINAL_EXPIRY_DELTA_MS);
    expect(canAcceptHold(policy, tlcExpiry)).toBe(true);
  });

  it('sets the hold deadline to the TLC expiry minus the buffer when the TLC expires first', () => {
    const deadline = new Date('2026-12-20T12:00:00Z');
    const tlcExpiry = new Date('2026-12-18T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
      tlcExpiryAt: tlcExpiry,
      now: NOW,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-18T11:00:00Z'));
    expect(policy.requiredHoldAt).toEqual(new Date('2026-12-22T13:00:00Z'));
    expect(canAcceptHold(policy, tlcExpiry)).toBe(false);
  });

  it('uses now plus the buffer when that is later than the review window', () => {
    const deadline = new Date('2026-12-01T12:00:00Z');

    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deadline,
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
      tlcExpiryAt: null,
      now: NOW,
    });

    expect(policy.reviewWindowEndsAt).toEqual(new Date('2026-12-03T12:00:00Z'));
    expect(policy.requiredHoldAt).toEqual(new Date('2026-12-10T13:00:00Z'));
    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-03T12:00:00Z'));
  });

  it('does not accept a missing TLC expiry', () => {
    const policy = computeHoldPolicy({
      deliverableDeadlineAt: new Date('2026-12-15T12:00:00Z'),
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
      tlcExpiryAt: null,
      now: NOW,
    });

    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(canAcceptHold(policy, null)).toBe(false);
  });

  it('accepts a TLC that expires exactly at the required hold boundary', () => {
    const policy = computeHoldPolicy({
      deliverableDeadlineAt: new Date('2026-12-15T12:00:00Z'),
      reviewWindowHours: 48,
      bufferHours: 1,
      finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
      tlcExpiryAt: null,
      now: NOW,
    });

    expect(canAcceptHold(policy, policy.requiredHoldAt)).toBe(true);
    expect(canAcceptHold(policy, new Date(policy.requiredHoldAt.getTime() - 1))).toBe(false);
  });

  it('demoHoldPolicy uses the confirmed 7-day final expiry delta and 1-hour buffer', () => {
    const policy = demoHoldPolicy(
      new Date('2026-12-15T12:00:00Z'),
      new Date('2026-12-20T12:00:00Z'),
      NOW,
    );

    expect(policy.finalExpiryDeltaMs).toBe(FINAL_EXPIRY_DELTA_MS);
    expect(policy.holdDeadlineAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.reviewWindowEndsAt).toEqual(new Date('2026-12-17T12:00:00Z'));
    expect(policy.requiredHoldAt).toEqual(new Date('2026-12-17T13:00:00Z'));
  });

  it('rejects a negative buffer instead of silently shortening the hold', () => {
    expect(() =>
      computeHoldPolicy({
        deliverableDeadlineAt: new Date('2026-12-15T12:00:00Z'),
        reviewWindowHours: 48,
        bufferHours: -1,
        finalExpiryDeltaMs: FINAL_EXPIRY_DELTA_MS,
        tlcExpiryAt: null,
        now: NOW,
      }),
    ).toThrow(RangeError);
  });
});
