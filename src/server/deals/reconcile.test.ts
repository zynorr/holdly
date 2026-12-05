import { describe, expect, it } from 'vitest';
import { decideReconcileAction } from './reconcile';
import type { DealState, FiberInvoiceState } from '../../features/deals/types';

const NOW = new Date('2026-12-10T12:00:00Z');
const REQUIRED_HOLD_AT = new Date('2026-12-12T12:00:00Z');
const TLC_AFTER_REQUIRED_HOLD = new Date('2026-12-20T12:00:00Z');

function input(overrides: {
  dealState: DealState;
  invoiceState: FiberInvoiceState;
  invoiceExpiresAt?: Date | null;
  holdDeadlineAt?: Date | null;
  tlcExpiryAt?: Date | null;
  requiredHoldAt?: Date | null;
}) {
  return {
    dealState: overrides.dealState,
    invoiceState: overrides.invoiceState,
    invoiceExpiresAt: overrides.invoiceExpiresAt ?? null,
    holdDeadlineAt: overrides.holdDeadlineAt ?? null,
    tlcExpiryAt: overrides.tlcExpiryAt ?? null,
    requiredHoldAt: overrides.requiredHoldAt ?? null,
    now: NOW,
  };
}

describe('Holdly reconcile decision', () => {
  it('advances AWAITING_PAYMENT → FUNDS_LOCKED when the observed TLC covers the required hold', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        tlcExpiryAt: TLC_AFTER_REQUIRED_HOLD,
        requiredHoldAt: REQUIRED_HOLD_AT,
      }),
    );
    expect(result).toEqual({ action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' });
  });

  it('accepts a TLC that expires exactly at the required hold boundary', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        tlcExpiryAt: REQUIRED_HOLD_AT,
        requiredHoldAt: REQUIRED_HOLD_AT,
      }),
    );
    expect(result).toEqual({ action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' });
  });

  it('refunds a too-short hold instead of locking funds', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        tlcExpiryAt: new Date('2026-12-11T12:00:00Z'),
        requiredHoldAt: REQUIRED_HOLD_AT,
      }),
    );
    expect(result).toEqual({ action: 'REFUNDED', nextState: 'REFUNDED' });
  });

  it('alerts instead of locking when the held TLC expiry is missing', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        requiredHoldAt: REQUIRED_HOLD_AT,
      }),
    );
    expect(result).toEqual({ action: 'ADMIN_ALERT' });
  });

  it('alerts instead of locking when the required hold cannot be computed', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        tlcExpiryAt: TLC_AFTER_REQUIRED_HOLD,
      }),
    );
    expect(result).toEqual({ action: 'ADMIN_ALERT' });
  });

  it('alerts instead of refunding when the TLC already expired before receipt handling', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'AWAITING_PAYMENT',
        invoiceState: 'RECEIVED',
        tlcExpiryAt: new Date('2026-12-09T12:00:00Z'),
        requiredHoldAt: REQUIRED_HOLD_AT,
      }),
    );
    expect(result).toEqual({ action: 'ADMIN_ALERT' });
  });

  it('marks EXPIRED when an awaiting-payment invoice is past its payment expiry', () => {
    const result = decideReconcileAction(
      input({ dealState: 'AWAITING_PAYMENT', invoiceState: 'OPEN', invoiceExpiresAt: new Date('2026-12-09T12:00:00Z') }),
    );
    expect(result).toEqual({ action: 'EXPIRED', nextState: 'EXPIRED' });
  });

  it('does nothing when an awaiting-payment invoice is still within its payment window', () => {
    const result = decideReconcileAction(
      input({ dealState: 'AWAITING_PAYMENT', invoiceState: 'OPEN', invoiceExpiresAt: new Date('2026-12-11T12:00:00Z') }),
    );
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('refunds via cancel when the hold deadline is reached while funds are locked', () => {
    const result = decideReconcileAction(
      input({ dealState: 'FUNDS_LOCKED', invoiceState: 'RECEIVED', holdDeadlineAt: new Date('2026-12-08T12:00:00Z') }),
    );
    expect(result).toEqual({ action: 'REFUNDED', nextState: 'REFUNDED' });
  });

  it('does nothing while the deal is delivered, hold deadline not reached, and TLC not expired', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'DELIVERED',
        invoiceState: 'RECEIVED',
        holdDeadlineAt: new Date('2026-12-20T12:00:00Z'),
        tlcExpiryAt: TLC_AFTER_REQUIRED_HOLD,
      }),
    );
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('raises an admin alert instead of releasing when the held TLC expired before the app cancel', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'DELIVERED',
        invoiceState: 'RECEIVED',
        holdDeadlineAt: new Date('2026-12-20T12:00:00Z'),
        tlcExpiryAt: new Date('2026-12-09T12:00:00Z'),
      }),
    );
    expect(result).toEqual({ action: 'ADMIN_ALERT' });
  });

  it('prefers the admin alert over a refund when both the hold deadline and TLC expiry passed', () => {
    const result = decideReconcileAction(
      input({
        dealState: 'FUNDS_LOCKED',
        invoiceState: 'RECEIVED',
        holdDeadlineAt: new Date('2026-12-08T12:00:00Z'),
        tlcExpiryAt: new Date('2026-12-09T12:00:00Z'),
      }),
    );
    expect(result).toEqual({ action: 'ADMIN_ALERT' });
  });

  it('never downgrades a terminal state (RELEASED + Received → NOOP)', () => {
    const result = decideReconcileAction(input({ dealState: 'RELEASED', invoiceState: 'RECEIVED' }));
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('releases to RELEASED when Fiber reports Paid after delivery', () => {
    const result = decideReconcileAction(input({ dealState: 'DELIVERED', invoiceState: 'PAID' }));
    expect(result).toEqual({ action: 'RELEASED', nextState: 'RELEASED' });
  });

  it('does not auto-release while a dispute is open', () => {
    const result = decideReconcileAction(
      input({ dealState: 'DISPUTED', invoiceState: 'RECEIVED', holdDeadlineAt: new Date('2026-12-08T12:00:00Z') }),
    );
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('refunds a cancelled hold from FUNDS_LOCKED', () => {
    const result = decideReconcileAction(input({ dealState: 'FUNDS_LOCKED', invoiceState: 'CANCELLED' }));
    expect(result).toEqual({ action: 'REFUNDED', nextState: 'REFUNDED' });
  });

  it('does not refund a DRAFT deal just because a cancellation was reported', () => {
    const result = decideReconcileAction(input({ dealState: 'DRAFT', invoiceState: 'CANCELLED' }));
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('does not auto-refund a disputed deal through the worker', () => {
    const result = decideReconcileAction(input({ dealState: 'DISPUTED', invoiceState: 'CANCELLED' }));
    expect(result).toEqual({ action: 'NOOP' });
  });
});
