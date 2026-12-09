import { describe, expect, it } from 'vitest';
import { assertTransition, resolveTransition, InvalidTransitionError } from './stateMachine';
import type { DealState } from '../../features/deals/types';

describe('Holdly deal state machine', () => {
  it('allows DRAFT → AWAITING_PAYMENT when required fields are valid', () => {
    const outcome = resolveTransition('DRAFT', 'AWAITING_PAYMENT', { actor: 'CREATOR', requiredFieldsValid: true });
    expect(outcome).toEqual({ allowed: true, transition: 'AWAITING_PAYMENT' });
  });

  it('rejects DRAFT → AWAITING_PAYMENT when required fields are invalid', () => {
    const outcome = resolveTransition('DRAFT', 'AWAITING_PAYMENT', { actor: 'CREATOR', requiredFieldsValid: false });
    expect(outcome.allowed).toBe(false);
  });

  it('allows AWAITING_PAYMENT → FUNDS_LOCKED when the invoice is Received', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED', { actor: 'SYSTEM', invoiceState: 'RECEIVED' });
    expect(outcome).toEqual({ allowed: true, transition: 'FUNDS_LOCKED' });
  });

  it('parks a bonded deal in AWAITING_BOND after the buyer payment is received', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'AWAITING_BOND', {
      actor: 'SYSTEM',
      invoiceState: 'RECEIVED',
      bondRequired: true,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'AWAITING_BOND' });
  });

  it('does not lock funds directly when the payout bond is still required', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED', {
      actor: 'SYSTEM',
      invoiceState: 'RECEIVED',
      bondRequired: true,
    });
    expect(outcome.allowed).toBe(false);
  });

  it('locks a bonded deal once the bond invoice is received', () => {
    const outcome = resolveTransition('AWAITING_BOND', 'FUNDS_LOCKED', {
      actor: 'SYSTEM',
      invoiceState: 'RECEIVED',
      bondInvoiceState: 'RECEIVED',
    });
    expect(outcome).toEqual({ allowed: true, transition: 'FUNDS_LOCKED' });
  });

  it('refunds the buyer if the creator never funds the bond', () => {
    const outcome = resolveTransition('AWAITING_BOND', 'REFUNDED', {
      actor: 'SYSTEM',
      bondFundingDeadlineReached: true,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('lets the buyer claim refund plus bond after a missed delivery deadline', () => {
    const outcome = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'BUYER',
      deliveryDeadlineMissed: true,
      bondFunded: true,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('does not let the buyer claim a bond that was never funded', () => {
    const outcome = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'BUYER',
      deliveryDeadlineMissed: true,
      bondFunded: false,
    });
    expect(outcome.allowed).toBe(false);
  });

  it('accepts either guarded SYSTEM refund path', () => {
    const holdDeadline = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'SYSTEM',
      holdDeadlineReached: true,
      deliveryDeadlineMissed: false,
    });
    expect(holdDeadline).toEqual({ allowed: true, transition: 'REFUNDED' });

    const missedDeadline = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'SYSTEM',
      deliveryDeadlineMissed: true,
      holdDeadlineReached: false,
    });
    expect(missedDeadline).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('rejects AWAITING_PAYMENT → FUNDS_LOCKED when the held TLC is already expired', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED', {
      actor: 'SYSTEM',
      invoiceState: 'RECEIVED',
      tlcExpired: true,
    });
    expect(outcome.allowed).toBe(false);
  });

  it('allows AWAITING_PAYMENT → EXPIRED when the invoice expired', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'EXPIRED', { actor: 'SYSTEM', invoiceState: 'EXPIRED' });
    expect(outcome).toEqual({ allowed: true, transition: 'EXPIRED' });
  });

  it('allows AWAITING_PAYMENT → REFUNDED when the observed hold is too short', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'REFUNDED', {
      actor: 'SYSTEM',
      holdTooShort: true,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('rejects AWAITING_PAYMENT → REFUNDED without evidence that the hold is too short', () => {
    const outcome = resolveTransition('AWAITING_PAYMENT', 'REFUNDED', { actor: 'SYSTEM' });
    expect(outcome.allowed).toBe(false);
  });

  it('rejects FUNDS_LOCKED → REFUNDED when only the TLC expired (admin alert required)', () => {
    const outcome = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'SYSTEM',
      holdDeadlineReached: false,
      tlcExpired: true,
    });
    expect(outcome.allowed).toBe(false);
  });

  it('allows FUNDS_LOCKED → REFUNDED when the hold deadline is reached', () => {
    const outcome = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'SYSTEM',
      holdDeadlineReached: true,
      tlcExpired: false,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('allows DELIVERED → REFUNDED when the hold deadline is reached', () => {
    const outcome = resolveTransition('DELIVERED', 'REFUNDED', {
      actor: 'SYSTEM',
      holdDeadlineReached: true,
    });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('rejects FUNDS_LOCKED → REFUNDED when neither the hold deadline nor the TLC expiry has passed', () => {
    const outcome = resolveTransition('FUNDS_LOCKED', 'REFUNDED', {
      actor: 'SYSTEM',
      holdDeadlineReached: false,
      tlcExpired: false,
    });
    expect(outcome.allowed).toBe(false);
  });

  it('allows DELIVERED → RELEASED for the buyer when approved and invoice is Received', () => {
    const outcome = resolveTransition('DELIVERED', 'RELEASED', {
      actor: 'BUYER',
      buyerApproved: true,
      invoiceState: 'RECEIVED',
    });
    expect(outcome).toEqual({ allowed: true, transition: 'RELEASED' });
  });

  it('allows DELIVERED → DISPUTED for the buyer inside the review window', () => {
    const outcome = resolveTransition('DELIVERED', 'DISPUTED', { actor: 'BUYER', withinReviewWindow: true });
    expect(outcome).toEqual({ allowed: true, transition: 'DISPUTED' });
  });

  it('allows DISPUTED → RELEASED for the admin when evidence supports the creator', () => {
    const outcome = resolveTransition('DISPUTED', 'RELEASED', { actor: 'ADMIN', evidenceSupportsCreator: true });
    expect(outcome).toEqual({ allowed: true, transition: 'RELEASED' });
  });

  it('allows DISPUTED → REFUNDED for the admin when evidence supports the buyer', () => {
    const outcome = resolveTransition('DISPUTED', 'REFUNDED', { actor: 'ADMIN', evidenceSupportsBuyer: true });
    expect(outcome).toEqual({ allowed: true, transition: 'REFUNDED' });
  });

  it('treats RELEASED as terminal (no outgoing transitions)', () => {
    const outcome = resolveTransition('RELEASED', 'DELIVERED', { actor: 'SYSTEM', deliveryExists: true });
    expect(outcome.allowed).toBe(false);
  });

  it('rejects a transition from an unknown actor combination', () => {
    const outcome = resolveTransition('DRAFT', 'AWAITING_PAYMENT', { actor: 'BUYER', requiredFieldsValid: true });
    expect(outcome.allowed).toBe(false);
  });

  it('throws InvalidTransitionError for an illegal transition', () => {
    expect(() => assertTransition('RELEASED', 'FUNDS_LOCKED', { actor: 'SYSTEM', invoiceState: 'RECEIVED' })).toThrow(InvalidTransitionError);
  });

  it('returns the target state for an allowed transition', () => {
    const next: DealState = assertTransition('AWAITING_PAYMENT', 'FUNDS_LOCKED', { actor: 'SYSTEM', invoiceState: 'RECEIVED' });
    expect(next).toBe('FUNDS_LOCKED');
  });
});
