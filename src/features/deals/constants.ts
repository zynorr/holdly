export const HOLDLY_NAME = 'Holdly';
export const HOLDLY_TAGLINE = 'Held until delivered. Bonded until it is. Encrypted until paid.';
export const HOLDLY_DESCRIPTOR = 'Bonded delivery vaults for cross-border creative work.';

export const TESTNET_DISCLAIMER =
  'Testnet preview only. Local deal previews plus API-backed drafts, creator sessions, buyer capability links, vault state, encrypted delivery, buyer approval, and disputes. Card checkout, fiat or mobile-money payout, and mainnet settlement are not connected. No real-money transaction is executed.';
export const TESTNET_DISCLAIMER_SHORT = 'Testnet preview only · No mainnet or real-money transactions.';

/**
 * Demo conversion rate: 1 RUSD = 1 USD.
 * This is a fixed UI preview assumption; do not build an FX engine before Gate 0.
 */
export const DEMO_RUSD_PER_USD = 1 as const;
export const DEMO_CONVERSION_LABEL = 'USD fee model · CKB testnet settlement';

/**
 * Testnet RUSD is an 8-decimal UDT (docs/fiber.md §6):
 * 1 RUSD = 100,000,000 base units.
 */
export const RUSD_DECIMALS = 8;
export const RUSD_BASE_UNITS_PER_RUSD = 10n ** BigInt(RUSD_DECIMALS);

/**
 * The demo assumes 1 RUSD = 1 USD, so 1 USD cent = 1,000,000 RUSD base units.
 * Derive this from the decimal scale instead of repeating the magic number.
 */
export const RUSD_BASE_UNITS_PER_CENT = RUSD_BASE_UNITS_PER_RUSD / 100n;

/**
 * CKB native amounts are expressed in shannons (1 CKB = 100,000,000 shannons).
 * The live demo uses a fixed $0.01 -> 1,000,000 shannons display conversion;
 * this is demo semantics, not a market exchange-rate feed.
 */
export const CKB_DECIMALS = 8;
export const CKB_SHANNONS_PER_CKB = 10n ** BigInt(CKB_DECIMALS);
export const CKB_SHANNONS_PER_USD_CENT = 1_000_000n;

export const BUYER_FEE_BPS = 450; // 4.5%
export const CREATOR_ESCROW_FEE_BPS = 300; // 3.0%
export const CREATOR_CASHOUT_FEE_BPS = 200; // 2.0% — post-hackathon model only
export const TOTAL_KEEP_RUSD_BPS = BUYER_FEE_BPS + CREATOR_ESCROW_FEE_BPS; // 750 (7.5%)
export const TOTAL_CASHOUT_BPS = TOTAL_KEEP_RUSD_BPS + CREATOR_CASHOUT_FEE_BPS; // 950 (9.5%)

export const DEFAULT_DELIVERY_DAYS = 5;
export const REVIEW_WINDOW_HOURS = 48;

export const RECOMMENDED_MIN_USD_CENTS = 30_000; // $300.00
export const RECOMMENDED_MAX_USD_CENTS = 100_000; // $1,000.00

/** Resolves the public app URL: explicit env wins, then the live browser origin. */
export function resolveAppUrl(envUrl: string | undefined, origin: string | undefined): string {
  if (envUrl && envUrl.length > 0) return envUrl.replace(/\/+$/, '');
  if (origin) return origin.replace(/\/+$/, '');
  return 'http://localhost:3000';
}

export function getDemoAppUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_APP_URL === 'string'
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_APP_URL
      : undefined;
  const origin = typeof window !== 'undefined' ? window.location?.origin : undefined;
  // Never invent a host: a copied buyer link must point at the deployment the
  // creator is actually using.
  return resolveAppUrl(envUrl, origin);
}
