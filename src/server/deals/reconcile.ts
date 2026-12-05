import type { DealState, FiberInvoiceState } from '../../features/deals/types';
import { ALLOWED_TRANSITIONS, type AllowedTransition } from './stateMachine';

export type ReconcileAction = 'NOOP' | 'FUNDS_LOCKED' | 'EXPIRED' | 'RELEASED' | 'REFUNDED' | 'ADMIN_ALERT';

export interface ReconcileInput {
  dealState: DealState;
  invoiceState: FiberInvoiceState;
  invoiceExpiresAt: Date | null;
  holdDeadlineAt: Date | null;
  tlcExpiryAt: Date | null;
  requiredHoldAt: Date | null;
  now: Date;
}

export interface ReconcileResult {
  action: ReconcileAction;
  nextState?: DealState;
}

const TERMINAL_STATES: readonly DealState[] = ['RELEASED', 'REFUNDED', 'EXPIRED'];

function isTerminal(state: DealState): boolean {
  return TERMINAL_STATES.includes(state);
}

function allowedSystemTransition(from: DealState, to: DealState): AllowedTransition | undefined {
  return ALLOWED_TRANSITIONS.find(
    (candidate) => candidate.from === from && candidate.to === to && candidate.actor === 'SYSTEM',
  );
}

export function decideReconcileAction(input: ReconcileInput): ReconcileResult {
  if (isTerminal(input.dealState)) {
    // Never downgrade a terminal state (docs §5.3).
    return { action: 'NOOP' };
  }

  switch (input.invoiceState) {
    case 'EXPIRED': {
      if (input.dealState === 'AWAITING_PAYMENT') {
        const rule = allowedSystemTransition('AWAITING_PAYMENT', 'EXPIRED');
        if (rule) {
          return { action: 'EXPIRED', nextState: 'EXPIRED' };
        }
      }
      return { action: 'NOOP' };
    }

    case 'PAID': {
      // Fiber says Paid: app must reach RELEASED. Auto-release is only modeled
      // from DELIVERED (buyer-approved or review-window auto-release).
      if (input.dealState === 'DELIVERED') {
        const rule = allowedSystemTransition('DELIVERED', 'RELEASED');
        if (rule) {
          return { action: 'RELEASED', nextState: 'RELEASED' };
        }
      }
      return { action: 'NOOP' };
    }

    case 'CANCELLED': {
      // Cancel before any payment was received: nothing held to refund.
      if (input.dealState === 'AWAITING_PAYMENT') {
        return { action: 'NOOP' };
      }
      // Only a held payment can be refunded. DRAFT has nothing at stake, and a
      // disputed deal requires an admin resolution rather than a worker refund.
      if (input.dealState !== 'FUNDS_LOCKED' && input.dealState !== 'DELIVERED') {
        return { action: 'NOOP' };
      }
      const refund = allowedSystemTransition(input.dealState, 'REFUNDED');
      if (refund) {
        return { action: 'REFUNDED', nextState: 'REFUNDED' };
      }
      return { action: 'NOOP' };
    }

    case 'OPEN': {
      // Invoice payment window lapsed before payment.
      if (input.dealState === 'AWAITING_PAYMENT' && input.invoiceExpiresAt !== null && input.now >= input.invoiceExpiresAt) {
        const rule = allowedSystemTransition('AWAITING_PAYMENT', 'EXPIRED');
        if (rule) {
          return { action: 'EXPIRED', nextState: 'EXPIRED' };
        }
      }
      // An `Inflight` hold payment is normal and requires no action here.
      return { action: 'NOOP' };
    }

    case 'RECEIVED': {
      const tlcExpired = input.tlcExpiryAt !== null && input.now >= input.tlcExpiryAt;

      if (input.dealState === 'AWAITING_PAYMENT') {
        // The TLC expiry comes from list_channels, not from the invoice expiry.
        // Without it, the app cannot verify that the hold covers the deal.
        if (input.tlcExpiryAt === null || input.requiredHoldAt === null) {
          return { action: 'ADMIN_ALERT' };
        }

        // An already-expired TLC cannot be cancelled; never report a refund.
        if (tlcExpired) {
          return { action: 'ADMIN_ALERT' };
        }

        // docs/fiber.md §5.2: if tlc_expiry_at < required_hold_at, cancel now
        // and mark the deal REFUNDED ("hold too short"). Do not lock funds.
        if (input.tlcExpiryAt.getTime() < input.requiredHoldAt.getTime()) {
          const refund = allowedSystemTransition('AWAITING_PAYMENT', 'REFUNDED');
          if (refund) {
            return { action: 'REFUNDED', nextState: 'REFUNDED' };
          }
          return { action: 'NOOP' };
        }

        const rule = allowedSystemTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED');
        if (rule) {
          return { action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' };
        }
        return { action: 'NOOP' };
      }

      if (input.dealState === 'DISPUTED') {
        // Dispute resolution runs through admin transitions; worker does not auto-refund here.
        return { action: 'NOOP' };
      }

      if (input.dealState !== 'FUNDS_LOCKED' && input.dealState !== 'DELIVERED') {
        return { action: 'NOOP' };
      }

      // An expired TLC takes precedence: cancellation is no longer possible, so
      // report an admin alert rather than claiming REFUNDED.
      if (tlcExpired) {
        return { action: 'ADMIN_ALERT' };
      }

      const holdDeadlineReached = input.holdDeadlineAt !== null && input.now >= input.holdDeadlineAt;
      if (holdDeadlineReached) {
        const refund = allowedSystemTransition(input.dealState, 'REFUNDED');
        if (refund) {
          return { action: 'REFUNDED', nextState: 'REFUNDED' };
        }
        return { action: 'NOOP' };
      }

      return { action: 'NOOP' };
    }
  }
}
