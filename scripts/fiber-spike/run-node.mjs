#!/usr/bin/env node
/**
 * Runs one local Fiber testnet node in the foreground (macOS, Linux, Windows).
 *
 *   node scripts/fiber-spike/run-node.mjs buyer
 *   node scripts/fiber-spike/run-node.mjs merchant
 *
 * Ctrl+C stops it. Use scripts/install-autostart.ps1 (Windows) for an
 * always-on background copy.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const node = process.argv[2];
if (node !== 'buyer' && node !== 'merchant') {
  console.error('usage: node scripts/fiber-spike/run-node.mjs <buyer|merchant>');
  process.exit(1);
}

const SPIKE_DIR = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(SPIKE_DIR, '.env.local');
if (!existsSync(envPath)) {
  console.error('error: missing scripts/fiber-spike/.env.local — run setup-nodes.mjs first');
  process.exit(1);
}

const passwordVar = `${node.toUpperCase()}_FIBER_PASSWORD`;
const line = readFileSync(envPath, 'utf8')
  .split(/\r?\n/)
  .find((entry) => entry.startsWith(`${passwordVar}=`));
if (!line) {
  console.error(`error: ${passwordVar} is not set in ${envPath}`);
  process.exit(1);
}

const nodeDir = path.join(SPIKE_DIR, `node-${node}`);
const binary = path.join(nodeDir, process.platform === 'win32' ? 'fnn.exe' : 'fnn');
if (!existsSync(binary)) {
  console.error(`error: missing ${binary} — run setup-nodes.mjs first`);
  process.exit(1);
}

console.log(`starting Fiber ${node} from ${nodeDir}`);
const child = spawn(binary, ['-c', 'config.yml', '-d', '.'], {
  cwd: nodeDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    FIBER_SECRET_KEY_PASSWORD: line.slice(passwordVar.length + 1),
    RUST_LOG: 'info',
  },
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('exit', (code) => process.exit(code ?? 0));
