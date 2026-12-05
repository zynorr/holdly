import type { DealState, FiberInvoiceState } from '../../features/deals/types';
import { ALLOWED_TRANSITIONS, type AllowedTransition } from './stateMachine';

export type ReconcileAction = 'NOOP' | 'FUNDS_LOCKED' | 'EXPIRED' | 'RELEASED' | 'REFUNDED' | 'ADMIN_ALERT';

export interface ReconcileInput {
  dealState: DealState;
  invoiceState: FiberInvoiceState;
  invoiceExpiresAt: Date | null;
  holdDeadlineAt: Date | null;
  tlcExpiryAt: Date | null;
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

function allowedTransition(from: DealState, to: DealState): AllowedTransition | undefined {
  return ALLOWED_TRANSITIONS.find((candidate) => candidate.from === from && candidate.to === to);
}

export function decideReconcileAction(input: ReconcileInput): ReconcileResult {
  if (isTerminal(input.dealState)) {
    // Never downgrade a terminal state (docs §5.3).
    return { action: 'NOOP' };
  }

  switch (input.invoiceState) {
    case 'EXPIRED': {
      if (input.dealState === 'AWAITING_PAYMENT') {
        const rule = allowedTransition('AWAITING_PAYMENT', 'EXPIRED');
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
        const rule = allowedTransition('DELIVERED', 'RELEASED');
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
      const refund = allowedTransition('FUNDS_LOCKED', 'REFUNDED') ?? allowedTransition('DELIVERED', 'REFUNDED');
      if (refund) {
        return { action: 'REFUNDED', nextState: 'REFUNDED' };
      }
      return { action: 'NOOP' };
    }

    case 'OPEN': {
      // Invoice payment window lapsed before payment.
      if (input.dealState === 'AWAITING_PAYMENT' && input.invoiceExpiresAt !== null && input.now >= input.invoiceExpiresAt) {
        const rule = allowedTransition('AWAITING_PAYMENT', 'EXPIRED');
        if (rule) {
          return { action: 'EXPIRED', nextState: 'EXPIRED' };
        }
      }
      // An `Inflight` hold payment is normal and requires no action here.
      return { action: 'NOOP' };
    }

    case 'RECEIVED': {
      if (input.dealState === 'AWAITING_PAYMENT') {
        const rule = allowedTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED');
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

      const holdDeadlineReached = input.holdDeadlineAt !== null && input.now >= input.holdDeadlineAt;
      const tlcExpired = input.tlcExpiryAt !== null && input.now >= input.tlcExpiryAt;

      if (holdDeadlineReached) {
        const refund = allowedTransition('FUNDS_LOCKED', 'REFUNDED') ?? allowedTransition('DELIVERED', 'REFUNDED');
        if (refund) {
          return { action: 'REFUNDED', nextState: 'REFUNDED' };
        }
        return { action: 'NOOP' };
      }

      if (tlcExpired) {
        // Held TLC expired without an app cancel: admin warning; do not mark RELEASED.
        return { action: 'ADMIN_ALERT' };
      }

      return { action: 'NOOP' };
    }
  }
}
