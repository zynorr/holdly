import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  // VITE_APP_URL is a Vite build-time variable used by the browser bundle, not
  // by the API. The server must not require frontend-only configuration.
  DATABASE_URL: z.string().min(1).optional(),
  FIBER_RPC_URL: z.string().url().default('http://127.0.0.1:8237'),
  FIBER_BUYER_RUSD_ADDRESS: z.string().min(8).optional(),
  FIBER_MERCHANT_RUSD_ADDRESS: z.string().min(8).optional(),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error']).default('info'),
});

export const env = envSchema.parse(process.env);

export type Env = z.infer<typeof env>;
