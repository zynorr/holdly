import 'dotenv/config';
import { z } from 'zod';
import { formatEnvError } from './envError';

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

const optionalSecret = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(32).optional(),
);

const optionalUuid = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().uuid().optional(),
);

/** Env booleans arrive as strings; `Boolean('false')` is true, so parse explicitly. */
function booleanFlag(fallback: boolean) {
  return z.preprocess((value) => {
    if (value === undefined || value === '') return fallback;
    if (typeof value === 'boolean') return value;
    return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
  }, z.boolean());
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  // VITE_APP_URL is a Vite build-time variable used by the browser bundle, not
  // by the API. The server must not require frontend-only configuration.
  DATABASE_URL: optionalString,
  FIBER_RPC_URL: z.string().url().default('http://127.0.0.1:8237'),
  /**
   * `fiber` talks to a real Fiber node. `simulated` swaps in an in-process
   * gateway so a reviewer can run the full lifecycle with no node, no faucet,
   * and no channel. It never moves value, and `/api/health` reports the mode.
   */
  FIBER_MODE: z.enum(['fiber', 'simulated']).default('fiber'),
  // The demo payer node. Only used by the hosted pay action; the merchant node
  // above still issues and settles invoices.
  FIBER_BUYER_RPC_URL: z.string().url().default('http://127.0.0.1:8227'),
  // JSON-encoded Fiber Script for the configured RUSD UDT. Required before
  // issuing any RUSD invoice; never fall back to a CKB invoice implicitly.
  FIBER_RUSD_TYPE_SCRIPT: optionalString,
  FIBER_BUYER_RUSD_ADDRESS: optionalAddress,
  FIBER_MERCHANT_RUSD_ADDRESS: optionalAddress,
  // 32-byte AES-256-GCM key (hex or base64) for preimages at rest. Optional
  // for health, read-only, and payment-hold paths; required by delivery,
  // settle/cancel, seizure, and the reconcile worker.
  PREIMAGE_ENCRYPTION_KEY: optionalString,
  PREIMAGE_KEY_VERSION: z.string().min(1).default('v1'),
  // Local/testnet uses the filesystem; production must use private object storage.
  DELIVERY_STORAGE_DRIVER: z.enum(['filesystem', 's3']).default('filesystem'),
  DELIVERY_STORAGE_DIR: optionalString.default('./.holdly-deliveries'),
  DELIVERY_S3_ENDPOINT: optionalAddress,
  DELIVERY_S3_REGION: z.string().min(1).default('us-east-1'),
  DELIVERY_S3_BUCKET: optionalString,
  DELIVERY_S3_ACCESS_KEY_ID: optionalString,
  DELIVERY_S3_SECRET_ACCESS_KEY: optionalString,
  DELIVERY_S3_FORCE_PATH_STYLE: z.preprocess((value) => value === undefined || value === '' ? true : value, z.coerce.boolean()),
  // Shared secret for the operator-only vault actions. When unset, release,
  // refund, seizure, and payout routes stay disabled.
  VAULT_OPERATOR_TOKEN: optionalString,
  // Token for the HTTP reconcile trigger used by Render + GitHub Actions when
  // no background worker is running. When unset, the trigger route is disabled.
  RECONCILE_TRIGGER_TOKEN: optionalSecret,
  // Testnet creator API credentials. The token maps to one configured creator
  // until a full user/session authentication system is implemented.
  CREATOR_API_TOKEN: optionalSecret,
  CREATOR_API_USER_ID: optionalUuid,
  // Hosted testnet payment: the API pays an open invoice from the buyer node so
  // a tester does not need a local Fiber CLI. Disabled unless explicitly enabled.
  HOSTED_PAY_ENABLED: booleanFlag(false),
  HOSTED_PAY_MAX_USD_CENTS: z.coerce.number().int().min(1).max(10_000_000).default(100_000),
  // Optional comma-separated allowlist; when set, only these public IDs can pay.
  HOSTED_PAY_ALLOWED_DEAL_IDS: optionalString,
  HOSTED_PAY_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(120).default(5),
  // Browser creator-session lifetime. Sessions are stored hashed in PostgreSQL
  // and delivered through an httpOnly cookie.
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 90).default(168),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && value.DELIVERY_STORAGE_DRIVER !== 's3') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DELIVERY_STORAGE_DRIVER'],
      message: 'production requires DELIVERY_STORAGE_DRIVER=s3',
    });
  }
  if (value.DELIVERY_STORAGE_DRIVER === 's3') {
    for (const field of ['DELIVERY_S3_ENDPOINT', 'DELIVERY_S3_BUCKET', 'DELIVERY_S3_ACCESS_KEY_ID', 'DELIVERY_S3_SECRET_ACCESS_KEY'] as const) {
      if (!value[field]) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${field} is required when DELIVERY_STORAGE_DRIVER=s3`,
        });
      }
    }
  }
});

const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  console.error(formatEnvError(parsedEnv.error));
  process.exit(1);
}

export const env = parsedEnv.data;

export type Env = z.infer<typeof envSchema>;
