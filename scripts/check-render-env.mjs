import { readFile } from 'node:fs/promises';

/**
 * Validates the gitignored `.env.render` before it is imported into Render.
 * Prints variable names and classifications only — never values.
 */

const ROOT = new URL('..', import.meta.url);
const PATH = process.argv[2] ? new URL(process.argv[2], ROOT) : new URL('.env.render', ROOT);

const REQUIRED = [
  'NODE_ENV',
  'DATABASE_URL',
  'PREIMAGE_ENCRYPTION_KEY',
  'VAULT_OPERATOR_TOKEN',
  'RECONCILE_TRIGGER_TOKEN',
  'DELIVERY_STORAGE_DRIVER',
  'DELIVERY_S3_ENDPOINT',
  'DELIVERY_S3_BUCKET',
  'DELIVERY_S3_ACCESS_KEY_ID',
  'DELIVERY_S3_SECRET_ACCESS_KEY',
];

const FIXED = {
  NODE_ENV: 'production',
  DELIVERY_STORAGE_DRIVER: 's3',
};

const FIBER_KEYS = ['FIBER_RPC_URL', 'FIBER_BUYER_RPC_URL'];

function parseEnv(text) {
  const entries = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const name = trimmed.slice(0, separator).trim();
    const raw = trimmed.slice(separator + 1).trim();
    const value =
      raw.length >= 2 &&
      ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
        ? raw.slice(1, -1)
        : raw;
    entries.set(name, value);
  }
  return entries;
}

const errors = [];
const warnings = [];

function hostOf(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

function classifyHost(hostname) {
  if (!hostname) return 'invalid';
  if (['localhost', '127.0.0.1', '::1'].includes(hostname)) return 'local';
  if (/^100\./.test(hostname)) return 'tailnet';
  if (/^10\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) {
    return 'private';
  }
  return 'public';
}

function isHttpUrl(value) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

const text = await readFile(PATH, 'utf8').catch(() => null);
if (!text) {
  console.error('[error] .env.render not found. Run `npm run render:env` first.');
  process.exit(1);
}

const env = parseEnv(text);

for (const name of REQUIRED) {
  const value = env.get(name);
  if (!value) {
    errors.push(`${name} is missing`);
    continue;
  }
  if (value.startsWith('<') || value.includes('<')) {
    errors.push(`${name} still contains a placeholder`);
    continue;
  }
  if (FIXED[name] && value !== FIXED[name]) {
    errors.push(`${name} must be "${FIXED[name]}" on Render (found a different value)`);
  }
}

const databaseUrl = env.get('DATABASE_URL') || '';
if (databaseUrl) {
  const host = classifyHost(hostOf(databaseUrl));
  if (host === 'invalid') {
    errors.push('DATABASE_URL is not a valid URL');
  } else if (host !== 'public') {
    errors.push(`DATABASE_URL points at a ${host} host — Render cannot reach it`);
  }
  if (!databaseUrl.includes('sslmode=require')) {
    warnings.push('DATABASE_URL has no sslmode=require; Neon requires TLS');
  }
}

const preimage = env.get('PREIMAGE_ENCRYPTION_KEY') || '';
if (preimage && preimage.length < 32) {
  errors.push('PREIMAGE_ENCRYPTION_KEY is shorter than 32 characters');
}

const reconcile = env.get('RECONCILE_TRIGGER_TOKEN') || '';
if (reconcile && reconcile.length < 32) {
  errors.push('RECONCILE_TRIGGER_TOKEN must be at least 32 characters');
}

const s3Endpoint = env.get('DELIVERY_S3_ENDPOINT') || '';
if (s3Endpoint) {
  if (!isHttpUrl(s3Endpoint)) {
    errors.push('DELIVERY_S3_ENDPOINT must be an http(s) URL');
  } else {
    const host = classifyHost(hostOf(s3Endpoint));
    if (host === 'local' || host === 'private') {
      errors.push(`DELIVERY_S3_ENDPOINT points at a ${host} host`);
    }
  }
}

const s3Bucket = env.get('DELIVERY_S3_BUCKET') || '';
if (s3Bucket && s3Endpoint.replace(/\/+$/, '').endsWith(`/${s3Bucket}`)) {
  // Some R2 consoles copy the endpoint with the bucket already appended; the
  // client appends it again, producing /holdly/holdly/.
  warnings.push('DELIVERY_S3_ENDPOINT ends with the bucket name; the client appends it again');
}

for (const name of FIBER_KEYS) {
  const value = env.get(name);
  if (!value) {
    warnings.push(`${name} is not set; Fiber actions will fail`);
    continue;
  }
  const host = classifyHost(hostOf(value));
  if (host === 'invalid') {
    warnings.push(`${name} is not a valid URL`);
  } else if (host !== 'public') {
    warnings.push(`${name} is ${host}; Render cannot reach it, so Fiber actions will fail`);
  }
}

for (const message of errors) console.log(`[error] ${message}`);
for (const message of warnings) console.log(`[warn ] ${message}`);

if (errors.length === 0) {
  console.log('[ok   ] required Render variables are present and well formed');
}
if (warnings.length > 0) {
  console.log('[note ] warnings do not block the Render build; they block live Fiber actions');
}

console.log('');
console.log('Next: Render → holdly-api → Environment → Add variable → Import from .env');
process.exit(errors.length === 0 ? 0 : 1);
