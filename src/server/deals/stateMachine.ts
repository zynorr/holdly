import type { DealState, FiberInvoiceState } from '../../features/deals/types';

export type DealActor = 'CREATOR' | 'BUYER' | 'ADMIN' | 'SYSTEM';

export class InvalidTransitionError extends Error {
  override readonly name = 'InvalidTransitionError';
  readonly from: DealState;
  readonly to: DealState;

  constructor(from: DealState, to: DealState, reason: string) {
    super(`Invalid transition ${from} → ${to}: ${reason}`);
    this.from = from;
    this.to = to;
  }
}

export interface AllowedTransition {
  from: DealState;
  to: DealState;
  actor: DealActor;
  guard: string;
}

export const ALLOWED_TRANSITIONS: readonly AllowedTransition[] = [
  { from: 'DRAFT', to: 'AWAITING_PAYMENT', actor: 'CREATOR', guard: 'required_fields_valid_amount_positive' },
  // The buyer's hold invoice and the creator's bond hold are separate invoices.
  // A bonded deal parks in AWAITING_BOND until the creator funds the bond.
  { from: 'AWAITING_PAYMENT', to: 'AWAITING_BOND', actor: 'SYSTEM', guard: 'invoice_received_bond_required' },
  { from: 'AWAITING_PAYMENT', to: 'FUNDS_LOCKED', actor: 'SYSTEM', guard: 'invoice_received' },
  { from: 'AWAITING_PAYMENT', to: 'EXPIRED', actor: 'SYSTEM', guard: 'invoice_expired' },
  { from: 'AWAITING_PAYMENT', to: 'REFUNDED', actor: 'SYSTEM', guard: 'hold_too_short' },
  { from: 'AWAITING_BOND', to: 'FUNDS_LOCKED', actor: 'SYSTEM', guard: 'bond_invoice_received' },
  { from: 'AWAITING_BOND', to: 'REFUNDED', actor: 'SYSTEM', guard: 'bond_funding_deadline_reached' },
  { from: 'AWAITING_BOND', to: 'REFUNDED', actor: 'CREATOR', guard: 'cancellation_allowed_invoice_not_settled' },
  { from: 'FUNDS_LOCKED', to: 'DELIVERED', actor: 'CREATOR', guard: 'delivery_exists_before_deadline' },
  { from: 'FUNDS_LOCKED', to: 'REFUNDED', actor: 'CREATOR', guard: 'cancellation_allowed_invoice_not_settled' },
  // The buyer can claim the payment refund plus the bond once the creator
  // misses the delivery deadline without delivering (docs/vault.md §4).
  { from: 'FUNDS_LOCKED', to: 'REFUNDED', actor: 'BUYER', guard: 'delivery_deadline_missed_bond_seizable' },
  { from: 'FUNDS_LOCKED', to: 'REFUNDED', actor: 'SYSTEM', guard: 'delivery_deadline_missed' },
  { from: 'DELIVERED', to: 'RELEASED', actor: 'BUYER', guard: 'buyer_approved_invoice_received' },
  { from: 'DELIVERED', to: 'DISPUTED', actor: 'BUYER', guard: 'within_review_window' },
  { from: 'DELIVERED', to: 'RELEASED', actor: 'SYSTEM', guard: 'review_window_elapsed_tlc_settle_buffer' },
  { from: 'DISPUTED', to: 'RELEASED', actor: 'ADMIN', guard: 'evidence_supports_creator' },
  { from: 'DISPUTED', to: 'REFUNDED', actor: 'ADMIN', guard: 'evidence_supports_buyer' },
  // A SYSTEM refund requires the app cancel deadline. An expired TLC alone is
  // not evidence of a refund: reconcile.ts raises ADMIN_ALERT because
  // cancel_invoice can no longer release the payment (docs/fiber.md §5.4).
  { from: 'FUNDS_LOCKED', to: 'REFUNDED', actor: 'SYSTEM', guard: 'hold_deadline_reached' },
  { from: 'DELIVERED', to: 'REFUNDED', actor: 'SYSTEM', guard: 'hold_deadline_reached' },
] as const;

export interface TransitionContext {
  actor: DealActor;
  requiredFieldsValid?: boolean;
  invoiceState?: FiberInvoiceState;
  deliveryExists?: boolean;
  deliveryBeforeDeadline?: boolean;
  buyerApproved?: boolean;
  withinReviewWindow?: boolean;
  reviewWindowElapsed?: boolean;
  tlcSettleBufferAvailable?: boolean;
  evidenceSupportsCreator?: boolean;
  evidenceSupportsBuyer?: boolean;
  holdDeadlineReached?: boolean;
  holdTooShort?: boolean;
  tlcExpired?: boolean;
  bondRequired?: boolean;
  bondInvoiceState?: FiberInvoiceState;
  bondFundingDeadlineReached?: boolean;
  bondFunded?: boolean;
  deliveryDeadlineMissed?: boolean;
}

export type TransitionOutcome =
  | { allowed: true; transition: DealState }
  | { allowed: false; reason: string };

export function resolveTransition(
  from: DealState,
  to: DealState,
  context: TransitionContext,
): TransitionOutcome {
  const rules = ALLOWED_TRANSITIONS.filter(
    (candidate) => candidate.from === from && candidate.to === to && candidate.actor === context.actor,
  );

  if (rules.length === 0) {
    return { allowed: false, reason: `No allowed transition from ${from} to ${to} for actor ${context.actor}` };
  }

  // Some destinations have several guarded paths (for example a SYSTEM refund
  // can follow either a missed delivery deadline or the hold deadline). The
  // transition is allowed when any matching rule's guard is satisfied.
  const satisfied = rules.find((rule) => guardSatisfied(rule.guard, context));
  if (!satisfied) {
    return {
      allowed: false,
      reason: `Guard failed for ${from} → ${to}: ${rules.map((rule) => rule.guard).join(' | ')}`,
    };
  }

  return { allowed: true, transition: to };
}

function guardSatisfied(guard: string, context: TransitionContext): boolean {
  switch (guard) {
    case 'required_fields_valid_amount_positive':
      return context.requiredFieldsValid === true;
    case 'invoice_received':
      return (
        context.invoiceState === 'RECEIVED' &&
        context.tlcExpired !== true &&
        context.bondRequired !== true
      );
    case 'invoice_received_bond_required':
      return (
        context.invoiceState === 'RECEIVED' &&
        context.tlcExpired !== true &&
        context.bondRequired === true
      );
    case 'bond_invoice_received':
      return (
        context.invoiceState === 'RECEIVED' &&
        context.bondInvoiceState === 'RECEIVED' &&
        context.tlcExpired !== true
      );
    case 'invoice_expired':
      return context.invoiceState === 'EXPIRED';
    case 'delivery_exists_before_deadline':
      return context.deliveryExists === true && context.deliveryBeforeDeadline !== false;
    case 'cancellation_allowed_invoice_not_settled':
      return context.invoiceState !== 'PAID';
    case 'buyer_approved_invoice_received':
      return context.buyerApproved === true && context.invoiceState === 'RECEIVED';
    case 'within_review_window':
      return context.withinReviewWindow === true;
    case 'review_window_elapsed_tlc_settle_buffer':
      return context.reviewWindowElapsed === true && context.tlcSettleBufferAvailable === true;
    case 'evidence_supports_creator':
      return context.evidenceSupportsCreator === true;
    case 'evidence_supports_buyer':
      return context.evidenceSupportsBuyer === true;
    case 'hold_too_short':
      return context.holdTooShort === true;
    case 'hold_deadline_reached':
      return context.holdDeadlineReached === true;
    case 'bond_funding_deadline_reached':
      return context.bondFundingDeadlineReached === true;
    case 'delivery_deadline_missed_bond_seizable':
      return context.deliveryDeadlineMissed === true && context.bondFunded === true;
    case 'delivery_deadline_missed':
      return context.deliveryDeadlineMissed === true;
    default:
      return false;
  }
}

export function assertTransition(from: DealState, to: DealState, context: TransitionContext): DealState {
  const outcome = resolveTransition(from, to, context);
  if (!outcome.allowed) {
    throw new InvalidTransitionError(from, to, outcome.reason);
  }
  return outcome.transition;
}
