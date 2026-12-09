import { describe, expect, it } from 'vitest';
import {
  calculateDealFees,
  formatRusdFromBaseUnits,
  formatUsdFromCents,
  parseUsdInputToCents,
  rusdBaseUnitsToUsdCents,
  usdCentsToRusdBaseUnits,
  usdCentsToCkbShannons,
  usdCentsToSettlementBaseUnits,
  validateNewDealInput,
} from './money';
import { computeDashboardSummary, isDealState, MOCK_DEALS } from './mock-data';
import { DEAL_STATES } from './types';

describe('fee engine', () => {
  it('$750 example fee breakdown matches exact acceptance math', () => {
    const fees = calculateDealFees(75_000);

    expect(fees.grossUsdCents).toBe(75_000);
    expect(fees.buyerFeeCents).toBe(3_375);
    expect(fees.buyerTotalDueCents).toBe(78_375);
    expect(fees.creatorEscrowFeeCents).toBe(2_250);
    expect(fees.creatorNetAfterEscrowCents).toBe(72_750);
    expect(fees.creatorCashoutFeeCents).toBe(1_500);
    expect(fees.creatorNetAfterCashoutCents).toBe(71_250);
    expect(fees.totalFeesWithCashoutCents).toBe(7_125);
    expect(fees.totalFeesKeepRusdCents).toBe(5_625);

    expect(formatUsdFromCents(fees.buyerTotalDueCents)).toBe('$783.75');
    expect(formatUsdFromCents(fees.creatorNetAfterEscrowCents)).toBe('$727.50');
    expect(formatUsdFromCents(fees.creatorNetAfterCashoutCents)).toBe('$712.50');
    expect(formatUsdFromCents(fees.totalFeesWithCashoutCents)).toBe('$71.25');
  });

  it('RUSD base unit conversions preserve exact 1 RUSD = 1 USD demo conversion without floats', () => {
    const baseUnits = usdCentsToRusdBaseUnits(72_750);
    expect(baseUnits).toBe('72750000000');
    expect(rusdBaseUnitsToUsdCents(baseUnits)).toBe(72_750);
    expect(formatRusdFromBaseUnits(baseUnits)).toBe('727.50 RUSD');
  });

  it('uses 8 RUSD decimals (20 RUSD = 2,000,000,000 base units)', () => {
    expect(usdCentsToRusdBaseUnits(1)).toBe('1000000');
    expect(usdCentsToRusdBaseUnits(2_000)).toBe('2000000000');
    expect(rusdBaseUnitsToUsdCents('2000000000')).toBe(2_000);
    expect(formatRusdFromBaseUnits('2000000000')).toBe('20.00 RUSD');
  });

  it('keeps CKB shannons separate from RUSD base units', () => {
    expect(usdCentsToCkbShannons(105)).toBe('105000000');
    expect(usdCentsToSettlementBaseUnits(105, 'CKB')).toBe('105000000');
    expect(usdCentsToSettlementBaseUnits(105, 'RUSD')).toBe('105000000');
  });

  it('derives the total fee rates from basis points', () => {
    const fees = calculateDealFees(75_000);
    expect(fees.keepRusdAllInPercent).toBe('7.5%');
    expect(fees.cashoutAllInPercent).toBe('9.5%');
  });

  it('parseUsdInputToCents handles integers and decimals without float drift', () => {
    expect(parseUsdInputToCents('750')).toBe(75_000);
    expect(parseUsdInputToCents('$783.75')).toBe(78_375);
    expect(parseUsdInputToCents('1,000.00')).toBe(100_000);
    expect(parseUsdInputToCents('0')).toBe(0);
    expect(parseUsdInputToCents('-50')).toBeNull();
    expect(parseUsdInputToCents('abc')).toBeNull();
  });
});

describe('deal input validation', () => {
  it('rejects missing fields and zero/negative amounts while allowing amounts outside $300-$1,000', () => {
    const invalid = validateNewDealInput({
      title: 'Hi',
      description: 'short',
      clientName: '',
      clientEmail: 'not-an-email',
      amountUsd: '0',
      deliveryDays: 5,
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.title).toBeTruthy();
    expect(invalid.errors.description).toBeTruthy();
    expect(invalid.errors.clientName).toBeTruthy();
    expect(invalid.errors.clientEmail).toBeTruthy();
    expect(invalid.errors.amountUsd).toBeTruthy();

    const outsideRecommendedRange = validateNewDealInput({
      title: 'Custom illustration pack',
      description: 'Twelve custom botanical icons exported in SVG and PNG.',
      clientName: 'Claire Morales',
      clientEmail: 'claire@example.com',
      amountUsd: '1500',
      deliveryDays: 7,
    });
    expect(outsideRecommendedRange.valid).toBe(true);
    expect(outsideRecommendedRange.parsedAmountCents).toBe(150_000);
  });
});

describe('mock data', () => {
  it('covers every required state exactly once and computes summary totals', () => {
    expect(MOCK_DEALS.length).toBe(DEAL_STATES.length);
    const states = new Set(MOCK_DEALS.map((d) => d.state));
    for (const state of DEAL_STATES) {
      expect(states.has(state), `Missing mock deal for state ${state}`).toBe(true);
      expect(isDealState(state)).toBe(true);
    }
    expect(states.size).toBe(DEAL_STATES.length);
    expect(isDealState('UNKNOWN')).toBe(false);

    const summary = computeDashboardSummary(MOCK_DEALS);
    // Held: AWAITING_BOND ($550) + FUNDS_LOCKED ($450) + DELIVERED ($800) + DISPUTED ($950) = $2,750
    expect(summary.heldNowUsdCents).toBe(275_000);
    expect(summary.heldCount).toBe(4);
    // Released net after 3% escrow on $600 = $582
    expect(summary.releasedUsdCents).toBe(58_200);
    // Awaiting payment: $1,000
    expect(summary.awaitingPaymentUsdCents).toBe(100_000);
  });

  it('gives every fixture a coherent bond and delivery-key snapshot', () => {
    for (const deal of MOCK_DEALS) {
      if (deal.bondState === 'NONE') {
        expect(deal.bondInvoiceState, `${deal.id} bond invoice`).toBeNull();
      }
      if (deal.state === 'DRAFT') {
        expect(deal.deliveryKeyCommitment, `${deal.id} draft commitment`).toBeNull();
      } else {
        expect(deal.deliveryKeyCommitment, `${deal.id} commitment`).toMatch(/^0x[0-9a-f]{64}$/);
      }
      if (deal.delivery) {
        expect(deal.delivery.encrypted).toBe(true);
        expect(deal.delivery.ciphertextHash).toMatch(/^0x[0-9a-f]{64}$/);
        expect(deal.delivery.plaintextHash).toMatch(/^0x[0-9a-f]{64}$/);
      }
    }
  });
});
