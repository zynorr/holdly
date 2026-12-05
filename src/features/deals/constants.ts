export const HOLDLY_NAME = 'Holdly';
export const HOLDLY_TAGLINE = 'Held until delivered.';
export const HOLDLY_DESCRIPTOR = 'Escrow links for cross-border creative work.';

export const TESTNET_DISCLAIMER =
  'Holdly is a UI demo with mock deals; no real money moves. Fiber holds are proven on CKB testnet; the RUSD leg is pending. Card, KYC, M-Pesa, and dispute flows are simulated. Demand is unvalidated.';

/**
 * Demo conversion rate: 1 RUSD = 1 USD.
 * This is a fixed UI preview assumption; do not build an FX engine before Gate 0.
 */
export const DEMO_RUSD_PER_USD = 1 as const;
export const DEMO_CONVERSION_LABEL = '1 RUSD = 1 USD (demo conversion)';

/**
 * 1 RUSD = 1,000,000 base units (6 decimals), so 1 USD cent = 10,000 base units.
 */
export const RUSD_DECIMALS = 6;
export const RUSD_BASE_UNITS_PER_CENT = 10_000n;

export const BUYER_FEE_BPS = 450; // 4.5%
export const CREATOR_ESCROW_FEE_BPS = 300; // 3.0%
export const CREATOR_CASHOUT_FEE_BPS = 200; // 2.0%
export const TOTAL_KEEP_RUSD_BPS = BUYER_FEE_BPS + CREATOR_ESCROW_FEE_BPS; // 750 (7.5%)
export const TOTAL_CASHOUT_BPS = TOTAL_KEEP_RUSD_BPS + CREATOR_CASHOUT_FEE_BPS; // 950 (9.5%)

export const DEFAULT_DELIVERY_DAYS = 5;
export const REVIEW_WINDOW_HOURS = 48;

export const RECOMMENDED_MIN_USD_CENTS = 30_000; // $300.00
export const RECOMMENDED_MAX_USD_CENTS = 100_000; // $1,000.00

export function getDemoAppUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_APP_URL === 'string'
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_APP_URL
      : undefined;
  return envUrl && envUrl.length > 0 ? envUrl.replace(/\/$/, '') : 'https://demo.holdly.test';
}
