import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('..', import.meta.url);
const ENV_PATH = new URL('.env', ROOT);
const OUT_PATH = new URL('.env.render', ROOT);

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

function requireValue(entries, name) {
  const value = entries.get(name);
  if (!value) {
    throw new Error(`Missing ${name} in .env. Add it locally first.`);
  }
  return value;
}

function classifyFiberUrl(value) {
  try {
    const host = new URL(value).hostname;
    if (['localhost', '127.0.0.1', '::1'].includes(host)) {
      return 'LOCAL — Render cannot reach this. Replace it with a public HTTPS/HTTP endpoint.';
    }
    if (/^100\./.test(host)) {
      return 'TAILSCALE — Render cannot reach this. Replace it with a public endpoint or keep the API on a tailnet host.';
    }
    return 'public-looking — verify Render can reach it and that it is protected.';
  } catch {
    return 'invalid URL';
  }
}

const text = await readFile(ENV_PATH, 'utf8').catch(() => {
  throw new Error('No .env found. Copy .env.example to .env and fill it first.');
});
const env = parseEnv(text);
const previousText = await readFile(OUT_PATH, 'utf8').catch(() => null);
const previous = previousText ? parseEnv(previousText) : new Map();
const usable = (value) => typeof value === 'string' && value.trim() !== '' && !value.trim().startsWith('<');
const prefer = (key, fallback) => (usable(previous.get(key)) ? previous.get(key) : fallback);

const databaseUrl = requireValue(env, 'DATABASE_URL');
const fiberRpc = prefer('FIBER_RPC_URL', requireValue(env, 'FIBER_RPC_URL'));
const fiberBuyerRpc = prefer('FIBER_BUYER_RPC_URL', env.get('FIBER_BUYER_RPC_URL') || 'http://127.0.0.1:8227');
const preimageKey = requireValue(env, 'PREIMAGE_ENCRYPTION_KEY');
const operatorToken = requireValue(env, 'VAULT_OPERATOR_TOKEN');
const reconcileToken = prefer('RECONCILE_TRIGGER_TOKEN', env.get('RECONCILE_TRIGGER_TOKEN') || randomBytes(32).toString('hex'));
const creatorToken = env.get('CREATOR_API_TOKEN') || '';
const creatorUserId = env.get('CREATOR_API_USER_ID') || '';
const s3Endpoint = prefer('DELIVERY_S3_ENDPOINT', '<https://ACCOUNT_ID.r2.cloudflarestorage.com>');
const s3Bucket = prefer('DELIVERY_S3_BUCKET', '<private-bucket-name>');
const s3AccessKey = prefer('DELIVERY_S3_ACCESS_KEY_ID', '<access-key-id>');
const s3SecretKey = prefer('DELIVERY_S3_SECRET_ACCESS_KEY', '<secret-access-key>');

const lines = [
  '# Render environment — generated from .env. NEVER COMMIT THIS FILE.',
  '# Copy each value into Render → holdly-api → Environment.',
  '# NODE_ENV=production requires DELIVERY_STORAGE_DRIVER=s3 and HTTPS.',
  '',
  'NODE_ENV=production',
  'NODE_VERSION=22.12.0',
  `DATABASE_URL=${databaseUrl}`,
  '',
  '# Fiber RPC. Render must be able to reach these over the public internet.',
  `# FIBER_RPC_URL classification: ${classifyFiberUrl(fiberRpc)}`,
  `FIBER_RPC_URL=${fiberRpc}`,
  `# FIBER_BUYER_RPC_URL classification: ${classifyFiberUrl(fiberBuyerRpc)}`,
  `FIBER_BUYER_RPC_URL=${fiberBuyerRpc}`,
  '',
  `PREIMAGE_ENCRYPTION_KEY=${preimageKey}`,
  'PREIMAGE_KEY_VERSION=v1',
  `VAULT_OPERATOR_TOKEN=${operatorToken}`,
  `RECONCILE_TRIGGER_TOKEN=${reconcileToken}`,
  'SESSION_TTL_HOURS=168',
  '',
  ...(creatorToken && creatorUserId
    ? [`CREATOR_API_TOKEN=${creatorToken}`, `CREATOR_API_USER_ID=${creatorUserId}`, '']
    : ['# Optional bearer fallback: CREATOR_API_TOKEN / CREATOR_API_USER_ID', '']),
  '# Fill these from Cloudflare R2 (or another S3-compatible provider).',
  '# The API refuses to start in production without them.',
  'DELIVERY_STORAGE_DRIVER=s3',
  `DELIVERY_S3_ENDPOINT=${s3Endpoint}`,
  'DELIVERY_S3_REGION=auto',
  `DELIVERY_S3_BUCKET=${s3Bucket}`,
  `DELIVERY_S3_ACCESS_KEY_ID=${s3AccessKey}`,
  `DELIVERY_S3_SECRET_ACCESS_KEY=${s3SecretKey}`,
  'DELIVERY_S3_FORCE_PATH_STYLE=true',
  'LOG_LEVEL=info',
  '',
];

await writeFile(OUT_PATH, lines.join('\n'), { mode: 0o600 });

console.log('Wrote .env.render (gitignored, mode 600). Values were not printed.');
console.log(`DATABASE_URL: ${env.has('DATABASE_URL') ? 'copied (direct connection)' : 'missing'}`);
console.log(`FIBER_RPC_URL: ${classifyFiberUrl(fiberRpc)}`);
console.log(`FIBER_BUYER_RPC_URL: ${classifyFiberUrl(fiberBuyerRpc)}`);
console.log(`RECONCILE_TRIGGER_TOKEN: ${env.has('RECONCILE_TRIGGER_TOKEN') ? 'copied' : 'generated fresh'}`);
console.log('S3: placeholders — fill from Cloudflare R2 before deploying.');
console.log('Next: open .env.render and copy each value into Render Environment.');
