import type { DealState, FiberInvoiceState } from '../../features/deals/types';
import { ALLOWED_TRANSITIONS, type AllowedTransition } from './stateMachine';

export type ReconcileAction =
  | 'NOOP'
  | 'AWAITING_BOND'
  | 'FUNDS_LOCKED'
  | 'EXPIRED'
  | 'RELEASED'
  | 'REFUNDED'
  | 'ADMIN_ALERT';

/**
 * The worker action for the creator's bond invoice. `RETURN` cancels the bond
 * hold so any funds go back to the creator; `SEIZE` settles it to the merchant
 * node and then pays the buyer in a separate Fiber payment.
 */
export type BondAction = 'REQUEST_FUNDING' | 'RETURN' | 'SEIZE' | 'ALERT';

export interface ReconcileInput {
  dealState: DealState;
  invoiceState: FiberInvoiceState;
  invoiceExpiresAt: Date | null;
  holdDeadlineAt: Date | null;
  tlcExpiryAt: Date | null;
  requiredHoldAt: Date | null;
  now: Date;
  // Vault fields are optional so unbonded deals keep the single-invoice model.
  bondRequired?: boolean;
  bondInvoiceState?: FiberInvoiceState | null;
  bondFundingDeadlineAt?: Date | null;
  bondTlcExpiryAt?: Date | null;
  deliveryDeadlineAt?: Date | null;
  deliveryExists?: boolean;
  /** Delivery timestamp plus the deal's review window drive auto-release. */
  deliveredAt?: Date | null;
  reviewWindowHours?: number;
}

export interface ReconcileResult {
  action: ReconcileAction;
  nextState?: DealState;
  bondAction?: BondAction;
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

function bondIsFunded(input: ReconcileInput): boolean {
  return input.bondInvoiceState === 'RECEIVED';
}

/**
 * A missed deadline only counts when no delivery exists. A delivery submitted
 * before the deadline moves the deal to DELIVERED, so this branch no longer
 * applies to it.
 */
function deliveryDeadlineMissed(input: ReconcileInput): boolean {
  return (
    input.deliveryExists !== true &&
    input.deliveryDeadlineAt !== null &&
    input.deliveryDeadlineAt !== undefined &&
    input.now >= input.deliveryDeadlineAt
  );
}

function bondTlcExpired(input: ReconcileInput): boolean {
  return (
    bondIsFunded(input) &&
    input.bondTlcExpiryAt !== null &&
    input.bondTlcExpiryAt !== undefined &&
    input.now >= input.bondTlcExpiryAt
  );
}

/** Leave enough TLC life to settle; otherwise an operator must act. */
const SETTLE_BUFFER_MS = 60 * 60 * 1_000;

function reviewWindowElapsed(input: ReconcileInput): boolean {
  if (!input.deliveredAt || input.reviewWindowHours === undefined) return false;
  const endsAt = input.deliveredAt.getTime() + input.reviewWindowHours * 60 * 60 * 1_000;
  return input.now.getTime() >= endsAt;
}

function tlcSettleBufferAvailable(input: ReconcileInput): boolean {
  if (!input.tlcExpiryAt) return false;
  return input.tlcExpiryAt.getTime() - input.now.getTime() >= SETTLE_BUFFER_MS;
}

function refundBondAction(input: ReconcileInput): BondAction | undefined {
  if (input.bondRequired !== true) {
    return undefined;
  }
  if (!bondIsFunded(input)) {
    return 'ALERT';
  }
  return deliveryDeadlineMissed(input) ? 'SEIZE' : 'RETURN';
}

function releaseBondAction(input: ReconcileInput): BondAction | undefined {
  if (input.bondRequired !== true) {
    return undefined;
  }
  return bondIsFunded(input) ? 'RETURN' : 'ALERT';
}

export function decideReconcileAction(input: ReconcileInput): ReconcileResult {
  if (isTerminal(input.dealState)) {
    // Never downgrade a terminal state (docs §5.3).
    return { action: 'NOOP' };
  }

  // The bond hold must never settle before the payment decision. If it does,
  // the escrow has produced money from the creator's bond without a release or
  // refund, so stop and page an operator instead of guessing.
  if (input.bondInvoiceState === 'PAID') {
    return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
  }

  switch (input.invoiceState) {
    case 'EXPIRED': {
      if (input.dealState === 'AWAITING_PAYMENT') {
        const rule = allowedSystemTransition('AWAITING_PAYMENT', 'EXPIRED');
        if (rule) {
          return { action: 'EXPIRED', nextState: 'EXPIRED' };
        }
      }
      if (input.dealState === 'AWAITING_BOND') {
        // The payment invoice was already received; an EXPIRED reading here is
        // an inconsistent observation, not a clean payment-window expiry.
        return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
      }
      return { action: 'NOOP' };
    }

    case 'PAID': {
      // Fiber says Paid: the app must reach RELEASED. This branch is reached
      // after a buyer approval (or an operator release), not by a timer.
      if (input.dealState === 'DELIVERED') {
        const rule = allowedSystemTransition('DELIVERED', 'RELEASED');
        if (rule) {
          return {
            action: 'RELEASED',
            nextState: 'RELEASED',
            bondAction: releaseBondAction(input),
          };
        }
      }
      if (input.dealState === 'AWAITING_BOND') {
        // Payment settled before the bond was funded: the delivery guarantee
        // was never in place.
        return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
      }
      return { action: 'NOOP' };
    }

    case 'CANCELLED': {
      // Cancel before any payment was received: nothing held to refund.
      if (input.dealState === 'AWAITING_PAYMENT') {
        return { action: 'NOOP' };
      }
      if (input.dealState === 'AWAITING_BOND') {
        const refund = allowedSystemTransition('AWAITING_BOND', 'REFUNDED');
        if (refund) {
          return {
            action: 'REFUNDED',
            nextState: 'REFUNDED',
            bondAction: 'RETURN',
          };
        }
        return { action: 'NOOP' };
      }
      // Only a held payment can be refunded. DRAFT has nothing at stake, and a
      // disputed deal requires an admin resolution rather than a worker refund.
      if (input.dealState !== 'FUNDS_LOCKED' && input.dealState !== 'DELIVERED') {
        return { action: 'NOOP' };
      }
      const refund = allowedSystemTransition(input.dealState, 'REFUNDED');
      if (refund) {
        return {
          action: 'REFUNDED',
          nextState: 'REFUNDED',
          bondAction: refundBondAction(input),
        };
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

        if (input.bondRequired === true) {
          const bondRule = allowedSystemTransition('AWAITING_PAYMENT', 'AWAITING_BOND');
          if (bondRule) {
            return {
              action: 'AWAITING_BOND',
              nextState: 'AWAITING_BOND',
              bondAction: 'REQUEST_FUNDING',
            };
          }
          return { action: 'NOOP' };
        }

        const rule = allowedSystemTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED');
        if (rule) {
          return { action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' };
        }
        return { action: 'NOOP' };
      }

      if (input.dealState === 'AWAITING_BOND') {
        if (bondTlcExpired(input)) {
          // The creator's bond TLC expired before the payment decision. The
          // bond is no longer enforceable, so an operator must reconcile it.
          return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
        }

        if (bondIsFunded(input)) {
          const rule = allowedSystemTransition('AWAITING_BOND', 'FUNDS_LOCKED');
          if (rule) {
            return { action: 'FUNDS_LOCKED', nextState: 'FUNDS_LOCKED' };
          }
          return { action: 'NOOP' };
        }

        // The bond invoice was cancelled or expired without a payment, or the
        // funding window ran out. The buyer's hold is released.
        const bondDead =
          input.bondInvoiceState === 'CANCELLED' ||
          input.bondInvoiceState === 'EXPIRED' ||
          (input.bondFundingDeadlineAt !== null &&
            input.bondFundingDeadlineAt !== undefined &&
            input.now >= input.bondFundingDeadlineAt);

        if (bondDead) {
          const refund = allowedSystemTransition('AWAITING_BOND', 'REFUNDED');
          if (refund) {
            return {
              action: 'REFUNDED',
              nextState: 'REFUNDED',
              bondAction: 'RETURN',
            };
          }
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

      // A required bond that is missing while funds are locked means the
      // delivery guarantee silently disappeared.
      if (input.bondRequired === true && !bondIsFunded(input)) {
        return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
      }
      if (bondTlcExpired(input)) {
        return { action: 'ADMIN_ALERT', bondAction: 'ALERT' };
      }

      // The buyer had the full review window and did not act. Release the held
      // payment to the creator once the window has elapsed, provided the TLC
      // still has enough life to settle.
      if (input.dealState === 'DELIVERED' && reviewWindowElapsed(input)) {
        if (!tlcSettleBufferAvailable(input)) {
          return { action: 'ADMIN_ALERT' };
        }
        const rule = allowedSystemTransition('DELIVERED', 'RELEASED');
        if (rule) {
          return {
            action: 'RELEASED',
            nextState: 'RELEASED',
            bondAction: releaseBondAction(input),
          };
        }
      }

      // A creator who never delivers loses the bond at the delivery deadline;
      // the buyer receives the payment refund plus the seized bond.
      if (input.dealState === 'FUNDS_LOCKED' && deliveryDeadlineMissed(input)) {
        const refund = allowedSystemTransition('FUNDS_LOCKED', 'REFUNDED');
        if (refund) {
          return {
            action: 'REFUNDED',
            nextState: 'REFUNDED',
            bondAction: input.bondRequired === true ? 'SEIZE' : undefined,
          };
        }
      }

      const holdDeadlineReached = input.holdDeadlineAt !== null && input.now >= input.holdDeadlineAt;
      if (holdDeadlineReached) {
        const refund = allowedSystemTransition(input.dealState, 'REFUNDED');
        if (refund) {
          return {
            action: 'REFUNDED',
            nextState: 'REFUNDED',
            bondAction: refundBondAction(input),
          };
        }
        return { action: 'NOOP' };
      }

      return { action: 'NOOP' };
    }
  }
}
