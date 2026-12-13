#!/usr/bin/env node
/**
 * Prints the evidence behind the published deals.
 *
 * Two checks:
 *  1. Local and offline — SHA-256(delivery key) must equal the payment hash the
 *     invoice was created from. This proves the commitment-first design.
 *  2. Live — asks the merchant Fiber node for each invoice's state. Needs the
 *     node running and reachable at FIBER_RPC_URL.
 *
 * The hashes are fixed, published values from real testnet runs. If a node has
 * pruned its invoice store, the live lookup says so; that does not change what
 * the cryptographic check proves.
 */
import { createHash } from 'node:crypto';

const EVIDENCE = [
  {
    deal: '8CN8ZMFSHYXJ',
    status: 'RELEASED',
    paymentHash: '0xc145d77f7fea41d5f417a46f17469701d6a877d91352bf7a3fc0af02a4b09d67',
    deliveryKey: '7d28455ce4e4c47611a2e61a04487bb9fed84e1bf750e0131c50d44d96a2ffd6',
  },
  {
    deal: '19BCJTBJV7ZS',
    status: 'RELEASED',
    paymentHash: '0xd0b68e6184a353de1f29974541fa0d42f1123769a142b79846729fcb0441f257',
    deliveryKey: null,
  },
  {
    deal: 'CKB1DOLLAR02',
    status: 'RELEASED',
    paymentHash: '0x74e507a2e9eec7be3ddddaf94cedb528ffd08380b0ec9b4d146a7588b84f1dff',
    deliveryKey: null,
  },
];

const rpcUrl = (process.env.FIBER_RPC_URL ?? 'http://127.0.0.1:8237').replace(/\/$/, '');

function short(value) {
  return `${value.slice(0, 10)}…${value.slice(-4)}`;
}

function commitmentMatches(entry) {
  if (!entry.deliveryKey) return null;
  const digest = createHash('sha256').update(Buffer.from(entry.deliveryKey, 'hex')).digest('hex');
  return `0x${digest}` === entry.paymentHash;
}

async function invoiceState(paymentHash) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'get_invoice',
        params: [{ payment_hash: paymentHash }],
      }),
    });
    const body = await response.json();
    if (body.error) return { state: null, note: body.error.message ?? 'rpc error' };
    return { state: body.result?.status ?? null, note: null };
  } catch (error) {
    return { state: null, note: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log('Holdly evidence — CKB testnet\n');
  console.log('On-chain channel funding');
  console.log('  tx    0x9558944128331e6fc141aba8c4994dab48043374aaa58bad3d32fe0c887a6037');
  console.log('  block 0x0549c11a18eab29d1f05b85f12c882037e7f938dccab5896287c8f0a5a2e60d3');
  console.log('  link  https://testnet.explorer.nervos.org/transaction/0x9558944128331e6fc141aba8c4994dab48043374aaa58bad3d32fe0c887a6037\n');

  console.log('Invoices');
  let reachable = false;
  for (const entry of EVIDENCE) {
    const match = commitmentMatches(entry);
    const live = await invoiceState(entry.paymentHash);
    if (live.state) reachable = true;

    const state = live.state ?? `unavailable (${live.note})`;
    const commitment =
      match === null ? 'no key published' : match ? 'sha256(key) matches' : 'SHA256 MISMATCH';

    console.log(
      `  ${entry.deal.padEnd(13)} ${entry.status.padEnd(9)} ${short(entry.paymentHash)}  ${state.padEnd(28)} ${commitment}`,
    );
  }

  console.log('');
  if (reachable) {
    console.log(`Live lookup used ${rpcUrl}`);
  } else {
    console.log(`No Fiber node answered at ${rpcUrl}.`);
    console.log('Start one with: npm run testnet:node -- merchant');
    console.log('The SHA-256 commitment check above runs offline and is unaffected.');
  }

  const failures = EVIDENCE.filter((entry) => commitmentMatches(entry) === false);
  if (failures.length) {
    console.error(`\n${failures.length} commitment mismatch — evidence is inconsistent`);
    process.exitCode = 1;
  }
}

await main();
