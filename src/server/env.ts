import 'dotenv/config';
import { z } from 'zod';

/**
 * `.env.example` uses empty placeholders for optional values. Treat an empty
 * string as "unset" instead of failing `min()` validation when the template is
 * copied verbatim.
 */
const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const optionalAddress = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(8).optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  // VITE_APP_URL is a Vite build-time variable used by the browser bundle, not
  // by the API. The server must not require frontend-only configuration.
  DATABASE_URL: optionalString,
  FIBER_RPC_URL: z.string().url().default('http://127.0.0.1:8237'),
  FIBER_BUYER_RUSD_ADDRESS: optionalAddress,
  FIBER_MERCHANT_RUSD_ADDRESS: optionalAddress,
  // 32-byte AES-256-GCM key (hex or base64) for preimages at rest. Optional
  // for health, read-only, and payment-hold paths; required by delivery,
  // settle/cancel, seizure, and the reconcile worker.
  PREIMAGE_ENCRYPTION_KEY: optionalString,
  PREIMAGE_KEY_VERSION: z.string().min(1).default('v1'),
  // Shared secret for the operator-only vault actions. When unset, release,
  // refund, seizure, and payout routes stay disabled.
  VAULT_OPERATOR_TOKEN: optionalString,
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
});

export const env = envSchema.parse(process.env);

export type Env = z.infer<typeof env>;
