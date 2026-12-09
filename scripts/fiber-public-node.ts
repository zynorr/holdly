import 'dotenv/config';
import {
  PUBLIC_TESTNET_NODES,
  parseCkbAmount,
  previewChannelFunding,
  shannonsToHex,
  type PublicNodeKey,
} from '../src/server/fiber/publicNodes';

const DEFAULT_BUYER_RPC = 'http://127.0.0.1:8227';
const DEFAULT_MERCHANT_RPC = 'http://127.0.0.1:8237';
const SHANNONS_PER_CKB = 100_000_000n;

interface FiberChannel {
  channel_id: string;
  pubkey: string;
  state: { state_name: string };
  local_balance: string;
  remote_balance: string;
  is_public: boolean;
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function rpcUrlFor(node: string): string {
  if (node === 'buyer') return (process.env.FIBER_BUYER_RPC_URL ?? DEFAULT_BUYER_RPC).replace(/\/$/, '');
  if (node === 'merchant') return (process.env.FIBER_RPC_URL ?? DEFAULT_MERCHANT_RPC).replace(/\/$/, '');
  throw new Error('--node must be buyer or merchant');
}

async function rpc<T>(url: string, method: string, params: readonly unknown[]): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`${method} failed: HTTP ${response.status}`);
  const body = (await response.json()) as { result?: T; error?: { code: number; message: string } };
  if (body.error) throw new Error(`${method} failed: ${body.error.code} ${body.error.message}`);
  if (body.result === undefined) throw new Error(`${method} returned no result`);
  return body.result;
}

function formatShannons(value: string): string {
  const shannons = BigInt(value);
  const whole = shannons / SHANNONS_PER_CKB;
  const fraction = (shannons % SHANNONS_PER_CKB).toString().padStart(8, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction} CKB` : `${whole} CKB`;
}

async function listChannels(url: string, pubkey: string): Promise<FiberChannel[]> {
  try {
    const filtered = await rpc<{ channels: FiberChannel[] }>(url, 'list_channels', [{ pubkey }]);
    return filtered.channels ?? [];
  } catch {
    const all = await rpc<{ channels: FiberChannel[] }>(url, 'list_channels', [{}]);
    return (all.channels ?? []).filter((channel) => channel.pubkey === pubkey);
  }
}

async function waitForReady(url: string, pubkey: string, seconds: number): Promise<FiberChannel | null> {
  const attempts = Math.max(1, Math.ceil(seconds / 3));
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const channels = await listChannels(url, pubkey);
    const ready = channels.find((channel) => channel.state?.state_name === 'ChannelReady');
    if (ready) return ready;
    const latest = channels[channels.length - 1];
    console.log(
      `waiting… ${latest ? `${latest.state?.state_name ?? 'unknown'} ${latest.channel_id}` : 'no channel yet'}`,
    );
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
  return null;
}


async function main(): Promise<void> {
  const node = (arg('node') ?? 'buyer').toLowerCase();
  const publicKey = (arg('public') ?? 'bottle').toLowerCase() as PublicNodeKey;
  const publicNode = PUBLIC_TESTNET_NODES[publicKey];
  if (!publicNode) throw new Error('--public must be bottle or bracer');

  const url = rpcUrlFor(node);
  const fundingCkb = arg('funding-ckb') ?? String(publicNode.minFundingCkb);
  const waitSeconds = Number(arg('wait-seconds') ?? 120);
  if (!Number.isFinite(waitSeconds) || waitSeconds < 3) throw new Error('--wait-seconds must be >= 3');

  console.log('Holdly Fiber public-node helper (CKB testnet only)');
  console.log(`node=${node} rpc=${url}`);
  console.log(`public=${publicNode.name} ${publicNode.pubkey}`);

  const info = await rpc<{ pubkey: string; version: string }>(url, 'node_info', []);
  console.log(`node_info: ${info.version} ${info.pubkey}`);

  const existing = await listChannels(url, publicNode.pubkey);
  if (existing.length > 0) {
    for (const channel of existing) {
      console.log(
        `channel ${channel.channel_id} state=${channel.state?.state_name} local=${formatShannons(channel.local_balance)} remote=${formatShannons(channel.remote_balance)} public=${channel.is_public}`,
      );
    }
  } else {
    console.log('no channel with this public node yet');
  }

  if (hasFlag('connect')) {
    await rpc(url, 'connect_peer', [{ pubkey: publicNode.pubkey }]);
    console.log('connect_peer: ok');
  }

  if (hasFlag('open-channel')) {
    const preview = previewChannelFunding(fundingCkb, publicNode);
    const fundingShannons = parseCkbAmount(fundingCkb);
    console.log(
      `preview: fund=${preview.fundingCkb} CKB spendable=${preview.spendableCkb} CKB public-inbound~${preview.publicInboundCkb} CKB`,
    );

    if (existing.length > 0) {
      console.log('a channel with this public node already exists; refusing to open another');
      return;
    }
    if (!hasFlag('yes')) {
      console.log('dry run only. Re-run with --yes to open the channel and spend testnet CKB.');
      return;
    }

    const opened = await rpc<{ channel_id?: string }>(url, 'open_channel', [
      {
        pubkey: publicNode.pubkey,
        funding_amount: shannonsToHex(fundingShannons),
        public: true,
      },
    ]);
    console.log(`open_channel submitted${opened.channel_id ? `: ${opened.channel_id}` : ''}`);
    const ready = await waitForReady(url, publicNode.pubkey, waitSeconds);
    if (!ready) {
      console.log('channel is not ChannelReady yet; check list_channels again shortly');
      return;
    }
    console.log(
      `ChannelReady ${ready.channel_id} local=${formatShannons(ready.local_balance)} remote=${formatShannons(ready.remote_balance)}`,
    );
    console.log('Fiber docs note: wait briefly before send_payment; immediate routing may fail to build.');
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
