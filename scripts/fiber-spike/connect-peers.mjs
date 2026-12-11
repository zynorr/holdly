#!/usr/bin/env node
/**
 * Reconnects the two local Fiber nodes after a restart.
 *
 * Why this is needed: a Fiber channel can be `ChannelReady` while the peer
 * connection is gone. In that state `send_payment` fails with
 * "max outbound liquidity 0 is insufficient", so the hosted payer breaks even
 * though `/api/ready` still reports `fiber: pass`.
 *
 * Idempotent: safe to run on a timer. Exits 0 when both peers are connected,
 * 1 when a reconnect is still needed.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPIKE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ADDRESSES = path.join(SPIKE_DIR, 'addresses.json');

const NODES = {
  buyer: { rpc: 'http://127.0.0.1:8227', p2p: '/ip4/127.0.0.1/tcp/8228' },
  merchant: { rpc: 'http://127.0.0.1:8237', p2p: '/ip4/127.0.0.1/tcp/8238' },
};

async function rpc(url, method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function fiberPubkeys() {
  try {
    // PowerShell writes this file with a UTF-8 BOM; JSON.parse rejects it.
    const rows = JSON.parse(readFileSync(ADDRESSES, 'utf8').replace(/^\uFEFF/, ''));
    // The PowerShell setup writes `Node`; the Node setup writes `node`.
    return Object.fromEntries(rows.map((row) => [row.node ?? row.Node, row.FiberPubkey]));
  } catch {
    return {};
  }
}

async function peerCount(node) {
  const body = await rpc(NODES[node].rpc, 'list_peers', []);
  return (body.result?.peers ?? []).length;
}

async function main() {
  const keys = fiberPubkeys();
  if (!keys.buyer || !keys.merchant) {
    console.log('addresses.json has no FiberPubkey entries yet; start the nodes once, then rerun.');
    process.exitCode = 1;
    return;
  }

  let healthy = true;
  for (const node of ['buyer', 'merchant']) {
    const other = node === 'buyer' ? 'merchant' : 'buyer';
    try {
      let peers = await peerCount(node);
      if (peers === 0) {
        await rpc(NODES[node].rpc, 'connect_peer', [
          { pubkey: keys[other], address: NODES[other].p2p },
        ]);
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        peers = await peerCount(node);
      }
      console.log(`${node.padEnd(9)} peers=${peers}`);
      if (peers === 0) healthy = false;
    } catch (error) {
      console.log(`${node.padEnd(9)} unreachable (${error instanceof Error ? error.message : error})`);
      healthy = false;
    }
  }

  if (!healthy) {
    console.log('\nNot all peers connected. Is each node running with its RPC port open?');
    process.exitCode = 1;
  }
}

await main();
