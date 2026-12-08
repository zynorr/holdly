/**
 * Fiber v0.10.1 protocol bounds from
 * `crates/fiber-lib/src/fiber/config.rs`:
 *   MIN_TLC_EXPIRY_DELTA = 9,600,000 ms (160 minutes)
 *   MAX_PAYMENT_TLC_EXPIRY_LIMIT = 14 days
 *
 * `new_invoice` defaults `final_expiry_delta` to the minimum and rejects values
 * outside this inclusive range.
 */
export const FIBER_MIN_FINAL_EXPIRY_DELTA_MS = 9_600_000n;
export const FIBER_MAX_FINAL_EXPIRY_DELTA_MS = 14n * 24n * 60n * 60n * 1_000n;

/** Testnet invoice currency. RUSD is identified by `udt_type_script`, not here. */
export const FIBER_TESTNET_INVOICE_CURRENCY = 'Fibt' as const;
