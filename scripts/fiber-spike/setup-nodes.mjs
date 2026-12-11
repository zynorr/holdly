#!/usr/bin/env node
/**
 * Holdly Fiber spike — cross-platform two-node setup (testnet only).
 *
 * Replaces the Windows-only setup-nodes.ps1 for macOS and Linux reviewers.
 * Creates node-buyer/ and node-merchant/ with:
 *   - the pinned fnn v0.10.1 release binary for this platform
 *   - the bundled testnet config, with local ports and node names
 *   - a fresh secp256k1 key in ckb/key (never commit this)
 *   - a local .env.local with throwaway testnet key passwords (never commit this)
 *
 * It does NOT fund the nodes. Funding is a manual faucet step:
 *   CKB: https://faucet.nervos.org
 *
 * Usage:
 *   node scripts/fiber-spike/setup-nodes.mjs
 *   node scripts/fiber-spike/setup-nodes.mjs --force-config   # keep keys
 *   node scripts/fiber-spike/setup-nodes.mjs --skip-address   # no ckb-cli download
 */
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const FNN_VERSION = 'v0.10.1';
const CKB_CLI_VERSION = 'v2.0.0';
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SPIKE_DIR = path.join(REPO_ROOT, 'scripts', 'fiber-spike');
const DIST_DIR = path.join(SPIKE_DIR, 'dist');

const args = new Set(process.argv.slice(2));
const forceConfig = args.has('--force-config');
const skipAddress = args.has('--skip-address');

const platform = process.platform;
const arch = process.arch;

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

/** Maps this machine to the Fiber release asset name. */
function fnnAsset() {
  if (platform === 'win32' && arch === 'x64') return `fnn_${FNN_VERSION}-x86_64-windows.tar.gz`;
  if (platform === 'linux' && arch === 'x64') return `fnn_${FNN_VERSION}-x86_64-linux-portable.tar.gz`;
  if (platform === 'linux' && arch === 'arm64') return `fnn_${FNN_VERSION}-aarch64-linux-portable.tar.gz`;
  if (platform === 'darwin' && arch === 'x64') return `fnn_${FNN_VERSION}-x86_64-darwin-portable.tar.gz`;
  if (platform === 'darwin' && arch === 'arm64') return `fnn_${FNN_VERSION}-aarch64-darwin-portable.tar.gz`;
  fail(`no Fiber release asset for ${platform}/${arch}`);
}

/** Maps this machine to the ckb-cli release asset name. */
function ckbCliAsset() {
  if (platform === 'win32' && arch === 'x64') return `ckb-cli_${CKB_CLI_VERSION}_x86_64-pc-windows-msvc.zip`;
  if (platform === 'linux' && arch === 'x64') return `ckb-cli_${CKB_CLI_VERSION}_x86_64-unknown-linux-gnu.tar.gz`;
  if (platform === 'linux' && arch === 'arm64') return `ckb-cli_${CKB_CLI_VERSION}_aarch64-unknown-linux-gnu.tar.gz`;
  if (platform === 'darwin' && arch === 'x64') return `ckb-cli_${CKB_CLI_VERSION}_x86_64-apple-darwin.zip`;
  if (platform === 'darwin' && arch === 'arm64') return `ckb-cli_${CKB_CLI_VERSION}_aarch64-apple-darwin.zip`;
  fail(`no ckb-cli release asset for ${platform}/${arch}`);
}

function randomHex(bytes) {
  return randomBytes(bytes).toString('hex');
}

async function download(url, destination) {
  if (existsSync(destination) && readFileSync(destination).length > 1024) return destination;
  mkdirSync(path.dirname(destination), { recursive: true });
  console.log(`  downloading ${path.basename(destination)}`);
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) fail(`download failed (${response.status}) for ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  writeFileSync(destination, buffer);
  return destination;
}

/** Minimal ustar reader: enough for the release archives (files + directories). */
function extractTarGz(archivePath, destination) {
  const tar = gunzipSync(readFileSync(archivePath));
  let offset = 0;
  let extracted = 0;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;

    const nameField = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const sizeField = header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const typeFlag = String.fromCharCode(header[156]);
    const size = parseInt(sizeField || '0', 8);
    const name = prefix ? `${prefix}/${nameField}` : nameField;
    const dataStart = offset + 512;

    if (name && (typeFlag === '0' || typeFlag === '\0' || typeFlag === '7')) {
      const target = path.join(destination, name);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, tar.subarray(dataStart, dataStart + size));
      if (target.endsWith('.exe') || !path.extname(target)) {
        try {
          chmodSync(target, 0o755);
        } catch {
          // Windows has no executable bit; harmless.
        }
      }
      extracted += 1;
    }
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  if (extracted === 0) fail(`no files extracted from ${path.basename(archivePath)}`);
}

function extractZip(archivePath, destination) {
  const result =
    platform === 'win32'
      ? spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archivePath}' -DestinationPath '${destination}' -Force`], { stdio: 'inherit' })
      : spawnSync('unzip', ['-oq', archivePath, '-d', destination], { stdio: 'inherit' });
  if (result.status !== 0) {
    fail(`could not extract ${path.basename(archivePath)}; install unzip or extract it into ${destination}`);
  }
}

/** Applies the same config edits as setup-nodes.ps1, verified on v0.10.1. */
function buildConfig(template, { nodeName, rpcPort, p2pPort, merchant }) {
  const replace = (content, from, to, label) => {
    if (!content.includes(from)) {
      fail(`config template is missing the expected value for ${label}: ${from}`);
    }
    return content.replace(from, to);
  };

  let config = template;
  config = replace(config, 'listening_addr: "/ip4/0.0.0.0/tcp/8228"', `listening_addr: "/ip4/127.0.0.1/tcp/${p2pPort}"`, 'fiber.listening_addr');
  config = replace(config, 'announce_listening_addr: true', 'announce_listening_addr: false', 'fiber.announce_listening_addr');
  config = replace(config, 'listening_addr: "127.0.0.1:8227"', `listening_addr: "127.0.0.1:${rpcPort}"`, 'rpc.listening_addr');
  config = replace(config, 'auto_accept_amount: 1000000000', 'auto_accept_amount: 2000000000', 'ckb.udt_whitelist.auto_accept_amount');
  config = replace(config, '  chain: testnet', `  chain: testnet\n  announced_node_name: "${nodeName}"`, 'fiber.chain');
  if (merchant) {
    config = replace(config, '  # store_sync_writes: false', '  store_sync_writes: true', 'fiber.store_sync_writes');
  }
  return config;
}

/** Runs ckb-cli key-info and returns the testnet address fields. */
function readKeyInfo(ckbCliPath, keyPath) {
  const result = spawnSync(
    ckbCliPath,
    ['util', 'key-info', '--privkey-path', keyPath, '--output-format', 'json', '--local-only'],
    { encoding: 'utf8' },
  );
  const combined = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const jsonStart = combined.indexOf('{');
  if (result.status !== 0 || jsonStart < 0) {
    fail(`ckb-cli key-info failed for ${keyPath}\n${combined}`);
  }
  const info = JSON.parse(combined.slice(jsonStart));
  return {
    testnetAddress: info.address?.testnet,
    lockArg: info.lock_arg,
    ckbPubkey: info.pubkey,
  };
}

/** ckb-cli only accepts a 64-character hex key file. */
function isHexKeyFile(keyPath) {
  try {
    return /^[0-9a-fA-F]{64}$/.test(readFileSync(keyPath, 'utf8').trim());
  } catch {
    return false;
  }
}

/** Finds an extracted file by name, wherever the archive nested it. */
function locate(directory, fileName) {
  if (!existsSync(directory)) return null;
  const stack = [directory];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === fileName) return full;
    }
  }
  return null;
}

async function main() {
  console.log(`Holdly Fiber setup — ${platform}/${arch}`);

  const fnn = fnnAsset();
  const fnnArchive = await download(
    `https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}/${fnn}`,
    path.join(DIST_DIR, fnn),
  );

  const fnnDir = path.join(DIST_DIR, `fnn-${FNN_VERSION}`);
  if (!existsSync(path.join(fnnDir, 'config'))) {
    console.log('  extracting fnn');
    extractTarGz(fnnArchive, fnnDir);
  }

  const templatePath = path.join(fnnDir, 'config', 'testnet', 'config.yml');
  if (!existsSync(templatePath)) fail(`missing config template at ${templatePath}`);
  const template = readFileSync(templatePath, 'utf8');

  let ckbCliPath = null;
  if (!skipAddress) {
    const ckbAsset = ckbCliAsset();
    const ckbArchive = await download(
      `https://github.com/nervosnetwork/ckb-cli/releases/download/${CKB_CLI_VERSION}/${ckbAsset}`,
      path.join(DIST_DIR, ckbAsset),
    );
    const ckbDir = path.join(DIST_DIR, `ckb-cli-${CKB_CLI_VERSION}`);
    if (!locate(ckbDir, platform === 'win32' ? 'ckb-cli.exe' : 'ckb-cli')) {
      console.log('  extracting ckb-cli');
      if (ckbAsset.endsWith('.zip')) extractZip(ckbArchive, ckbDir);
      else extractTarGz(ckbArchive, ckbDir);
    }
    ckbCliPath = locate(ckbDir, platform === 'win32' ? 'ckb-cli.exe' : 'ckb-cli');
    if (!ckbCliPath) fail('ckb-cli binary not found after extraction');
  }


  const nodes = [];
  for (const spec of [
    { name: 'buyer', nodeName: 'holdly-buyer', rpcPort: 8227, p2pPort: 8228, merchant: false },
    { name: 'merchant', nodeName: 'holdly-merchant', rpcPort: 8237, p2pPort: 8238, merchant: true },
  ]) {
    const nodeDir = path.join(SPIKE_DIR, `node-${spec.name}`);
    const ckbDir = path.join(nodeDir, 'ckb');
    mkdirSync(ckbDir, { recursive: true });

    const binary = locate(fnnDir, platform === 'win32' ? 'fnn.exe' : 'fnn');
    if (!binary) fail('fnn binary not found after extraction');
    const binaryTarget = path.join(nodeDir, path.basename(binary));
    if (!existsSync(binaryTarget)) writeFileSync(binaryTarget, readFileSync(binary));

    const configPath = path.join(nodeDir, 'config.yml');
    if (forceConfig || !existsSync(configPath)) {
      writeFileSync(configPath, buildConfig(template, spec), 'utf8');
      console.log(`  wrote ${path.relative(REPO_ROOT, configPath)}`);
    }

    const keyPath = path.join(ckbDir, 'key');
    if (!existsSync(keyPath)) {
      writeFileSync(keyPath, `${randomHex(32)}\n`, 'utf8');
      try {
        chmodSync(keyPath, 0o600);
      } catch {
        // Best effort on Windows.
      }
    }

    const info = ckbCliPath && isHexKeyFile(keyPath)
      ? readKeyInfo(ckbCliPath, keyPath)
      : { testnetAddress: null, lockArg: null, ckbPubkey: null };

    nodes.push({
      node: spec.name,
      nodeName: spec.nodeName,
      rpcUrl: `http://127.0.0.1:${spec.rpcPort}`,
      p2pAddress: `/ip4/127.0.0.1/tcp/${spec.p2pPort}`,
      testnetAddress: info.testnetAddress,
      lockArg: info.lockArg,
      ckbPubkey: info.ckbPubkey,
    });
  }

  const envPath = path.join(SPIKE_DIR, '.env.local');
  if (!existsSync(envPath)) {
    writeFileSync(
      envPath,
      `BUYER_FIBER_PASSWORD=${randomHex(24)}\nMERCHANT_FIBER_PASSWORD=${randomHex(24)}\n`,
      'utf8',
    );
    console.log(`  wrote ${path.relative(REPO_ROOT, envPath)} (testnet only, never commit)`);
  }

  const addressesPath = path.join(SPIKE_DIR, 'addresses.json');
  writeFileSync(addressesPath, `${JSON.stringify(nodes, null, 2)}\n`, 'utf8');

  console.log('\nFiber nodes prepared.\n');
  for (const node of nodes) {
    console.log(`${node.node.padEnd(9)} rpc ${node.rpcUrl}`);
    console.log(`          p2p ${node.p2pAddress}`);
    if (node.testnetAddress) {
      console.log(`          address ${node.testnetAddress}`);
    } else {
      console.log('          address unavailable (ran with --skip-address or ckb-cli missing)');
    }
  }
  console.log(`\nAddresses: ${path.relative(REPO_ROOT, addressesPath)}`);
  console.log(`Passwords: ${path.relative(REPO_ROOT, envPath)}`);
  if (nodes.some((node) => !node.testnetAddress) && ckbCliPath) {
    console.log(
      '\nNote: an existing key is stored in fnn\'s binary keystore, so its address was not derived.\n' +
        'Fresh setups (no node-*/ckb/key yet) print addresses automatically. To read an old key:\n' +
        `  ${path.relative(REPO_ROOT, ckbCliPath)} util key-info --privkey-path <hex-key-file> --output-format json --local-only`,
    );
  }
  console.log('\nNext:');
  console.log('  node scripts/fiber-spike/run-node.mjs buyer      # terminal 1');
  console.log('  node scripts/fiber-spike/run-node.mjs merchant   # terminal 2');
  if (nodes.every((node) => node.testnetAddress)) {
    console.log('  fund BOTH testnet addresses from https://faucet.nervos.org');
  } else {
    console.log('  re-run without --skip-address to get the faucet addresses');
  }
}

await main();
