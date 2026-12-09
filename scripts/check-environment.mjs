import net from 'node:net';
import process from 'node:process';

const DEFAULT_MERCHANT_RPC = 'http://127.0.0.1:8237';
const DEFAULT_BUYER_RPC = 'http://127.0.0.1:8227';

function parseEnvFile(value) {
  const entries = {};
  for (const line of value.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const name = trimmed.slice(0, separator);
    const rawValue = trimmed.slice(separator + 1).trim();
    entries[name] =
      rawValue.length >= 2 &&
      ((rawValue.startsWith('"') && rawValue.endsWith('"')) ||
        (rawValue.startsWith("'") && rawValue.endsWith("'")))
        ? rawValue.slice(1, -1)
        : rawValue;
  }
  return entries;
}

async function readDotEnv() {
  try {
    const text = await (await import('node:fs/promises')).readFile('.env', 'utf8');
    return parseEnvFile(text);
  } catch {
    return {};
  }
}

function valueFor(name, fileEnv) {
  return process.env[name] ?? fileEnv[name] ?? '';
}

function isSet(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function redactDatabaseUrl(value) {
  if (!isSet(value)) return 'missing';
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.hostname}:${url.port || '5432'}/${url.pathname.slice(1)}`;
  } catch {
    return 'invalid';
  }
}

function parseDatabaseTarget(value) {
  if (!isSet(value)) return null;
  try {
    const url = new URL(value);
    return {
      host: url.hostname,
      port: Number(url.port || 5432),
    };
  } catch {
    return null;
  }
}

function canOpenTcp(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

async function fiberRpc(url, method, params = []) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` };
    const body = await response.json();
    if (body.error) return { ok: false, detail: `${body.error.code}: ${body.error.message}` };
    return { ok: true, result: body.result };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

function channelCount(result) {
  if (Array.isArray(result)) return result.length;
  if (Array.isArray(result?.channels)) return result.channels.length;
  return null;
}

function printCheck(label, state, detail) {
  const marker = state === 'PASS' ? 'PASS' : state === 'WARN' ? 'WARN' : 'FAIL';
  console.log(`${marker.padEnd(4)} ${label}${detail ? ` — ${detail}` : ''}`);
}

const fileEnv = await readDotEnv();
const databaseUrl = valueFor('DATABASE_URL', fileEnv);
const merchantRpc = valueFor('FIBER_RPC_URL', fileEnv) || DEFAULT_MERCHANT_RPC;
const buyerRpc = valueFor('FIBER_BUYER_RPC_URL', fileEnv) || DEFAULT_BUYER_RPC;
let failed = false;

console.log('Holdly environment readiness');
console.log(`Node ${process.version}`);

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 22) printCheck('Node.js', 'PASS', process.version);
else {
  printCheck('Node.js', 'FAIL', 'Node.js 22 or newer is required');
  failed = true;
}

const dbTarget = parseDatabaseTarget(databaseUrl);
if (!dbTarget) {
  printCheck('PostgreSQL configuration', 'FAIL', 'DATABASE_URL is missing or invalid');
  failed = true;
} else if (await canOpenTcp(dbTarget.host, dbTarget.port)) {
  printCheck('PostgreSQL TCP', 'PASS', redactDatabaseUrl(databaseUrl));
} else {
  printCheck('PostgreSQL TCP', 'FAIL', `${dbTarget.host}:${dbTarget.port} is unreachable`);
  failed = true;
}

for (const [label, url] of [['Fiber buyer', buyerRpc], ['Fiber merchant', merchantRpc]]) {
  const nodeInfo = await fiberRpc(url, 'node_info');
  if (!nodeInfo.ok) {
    printCheck(label, 'FAIL', nodeInfo.detail);
    failed = true;
    continue;
  }
  const channels = await fiberRpc(url, 'list_channels', [{}]);
  const count = channelCount(channels.result);
  if (!channels.ok) {
    printCheck(label, 'WARN', `${nodeInfo.result?.version ?? 'reachable'}; list_channels failed: ${channels.detail}`);
  } else if (count === null) {
    printCheck(label, 'WARN', `${nodeInfo.result?.version ?? 'reachable'}; unrecognized list_channels shape`);
  } else if (count > 0) {
    printCheck(label, 'PASS', `${nodeInfo.result?.version ?? 'reachable'}; ${count} channel(s)`);
  } else {
    printCheck(label, 'FAIL', `${nodeInfo.result?.version ?? 'reachable'}; no channels`);
    failed = true;
  }
}

for (const [name, value] of [
  ['PREIMAGE_ENCRYPTION_KEY', valueFor('PREIMAGE_ENCRYPTION_KEY', fileEnv)],
  ['VAULT_OPERATOR_TOKEN', valueFor('VAULT_OPERATOR_TOKEN', fileEnv)],
]) {
  if (isSet(value)) printCheck(name, 'PASS', 'configured');
  else {
    printCheck(name, 'FAIL', 'missing');
    failed = true;
  }
}

console.log(failed ? '\nEnvironment is not ready.' : '\nEnvironment is ready.');
process.exitCode = failed ? 1 : 0;