import { describe, expect, it } from 'vitest';
import {
  BOND_BPS_PRESETS,
  calculateBondAmountCents,
  calculateVaultTotals,
  DEFAULT_BOND_BPS,
  isValidBondBps,
  MAX_BOND_BPS,
} from './bond';

describe('delivery bond math', () => {
  it('prices the $750 / 15% example exactly', () => {
    const totals = calculateVaultTotals(75_000, DEFAULT_BOND_BPS);

    expect(totals.bondRequired).toBe(true);
    expect(totals.bondBps).toBe(1500);
    expect(totals.bondAmountCents).toBe(11_250);
    expect(totals.bondAmountRusdBaseUnits).toBe('11250000000');
    expect(totals.buyerTotalDueCents).toBe(78_375);
    expect(totals.buyerRefundPlusBondCents).toBe(89_625);
    expect(totals.fees.creatorNetAfterEscrowCents).toBe(72_750);
  });

  it('supports the 10% and 20% presets', () => {
    expect(BOND_BPS_PRESETS).toEqual([1000, 1500, 2000]);
    expect(calculateBondAmountCents(100_000, 1000)).toBe(10_000);
    expect(calculateBondAmountCents(100_000, 2000)).toBe(20_000);
  });

  it('disables the bond when bps is zero', () => {
    const totals = calculateVaultTotals(75_000, 0);

    expect(totals.bondRequired).toBe(false);
    expect(totals.bondAmountCents).toBe(0);
    expect(totals.buyerTotalDueCents).toBe(78_375);
    expect(totals.buyerRefundPlusBondCents).toBe(78_375);
  });

  it('rejects non-integer, negative, and excessive bond rates', () => {
    expect(isValidBondBps(0)).toBe(true);
    expect(isValidBondBps(MAX_BOND_BPS)).toBe(true);
    expect(isValidBondBps(-1)).toBe(false);
    expect(isValidBondBps(12.5)).toBe(false);
    expect(isValidBondBps(MAX_BOND_BPS + 1)).toBe(false);
    expect(() => calculateBondAmountCents(75_000, 9999)).toThrow(RangeError);
  });
});
