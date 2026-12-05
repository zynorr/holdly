import { describe, expect, it } from 'vitest';
import { decideReconcileAction } from './reconcile';
import type { DealState, FiberInvoiceState } from '../../features/deals/types';

const NOW = new Date('2026-12-10T12:00:00Z');

function input(overrides: {
  dealState: DealState;
  invoiceState: FiberInvoiceState;
  invoiceExpiresAt?: Date | null;
  holdDeadlineAt?: Date | null;
  tlcExpiryAt?: Date | null;
}) {
  return {
    dealState: overrides.dealState,
    invoiceState: overrides.invoiceState,
    invoiceExpiresAt: overrides.invoiceExpiresAt ?? null,
    holdDeadlineAt: overrides.holdDeadlineAt ?? null,
    tlcExpiryAt: overrides.tlcExpiryAt ?? null,
    now: NOW,
  };
}

describe('Holdly reconcile decision', () => {
  it('advances AWAITING_PAYMENT → FUNDS_LOCKED when the invoice is Received', () => {
    const result = decideReconcileAction(input({ dealState: 'AWAITING_PAYMENT', invoiceState: 'RECEIVED' }));
    expect(result).toEqual({ action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' });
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
      input({ dealState: 'DELIVERED', invoiceState: 'RECEIVED', holdDeadlineAt: new Date('2026-12-20T12:00:00Z') }),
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

  it('never downgrades a terminal state (RELEASED + Received → NOOP)', () => {
    const result = decideReconcileAction(input({ dealState: 'RELEASED', invoiceState: 'RECEIVED' }));
    expect(result).toEqual({ action: 'NOOP' });
  });

  it('releases to RELEASED when Fiber reports Paid after delivery', () => {
    const result = decideReconcileAction(input({ dealState: 'DELIVERED', invoiceState: 'PAID' }));
    expect(result).toEqual({ action: 'RELEASED', nextState: 'RELEASED' });
  });

  it('does not auto-release while a dispute is open', () => {
    const result = decideReconcileAction(input({ dealState: 'DISPUTED', invoiceState: 'RECEIVED', holdDeadlineAt: new Date('2026-12-08T12:00:00Z') }));
    expect(result).toEqual({ action: 'NOOP' });
  });
});
