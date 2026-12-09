/**
 * Fiber testnet public nodes and channel-funding math.
 *
 * Source: https://github.com/nervosnetwork/fiber/blob/develop/docs/network-nodes.md
 * Bootnodes are discovery-only; these public nodes can accept channels.
 */
export interface PublicFiberNode {
  name: string;
  pubkey: string;
  ckbAddress: string;
  minFundingCkb: number;
  inboundLiquidityCkb: number;
}

export const PUBLIC_TESTNET_NODES = {
  bottle: {
    name: 'fiber-testnet-public-bottle',
    pubkey: '02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71',
    ckbAddress: 'ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqfy4w0gqjsm0ulnq0l4ft6hu6spztrj72sjtcnx4',
    minFundingCkb: 499,
    inboundLiquidityCkb: 151,
  },
  bracer: {
    name: 'fiber-testnet-public-bracer',
    pubkey: '0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc',
    ckbAddress: 'ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqwgkulmcyxtv2vgcmgatupg2r02k8n4mjcmm9f5m',
    minFundingCkb: 499,
    inboundLiquidityCkb: 151,
  },
} as const satisfies Record<string, PublicFiberNode>;

export type PublicNodeKey = keyof typeof PUBLIC_TESTNET_NODES;

/** Each channel side reserves 98 CKB commitment lock + 1 CKB shutdown fee. */
export const CHANNEL_RESERVE_CKB = 99n;
const SHANNONS_PER_CKB = 100_000_000n;

/** Accepts a decimal CKB string with up to 8 decimal places. */
export function parseCkbAmount(value: string): bigint {
  const trimmed = value.trim();
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(trimmed);
  if (!match) {
    throw new RangeError(`invalid CKB amount: ${value}`);
  }
  const whole = BigInt(match[1] ?? '0');
  const fraction = BigInt((match[2] ?? '').padEnd(8, '0'));
  return whole * SHANNONS_PER_CKB + fraction;
}

export function shannonsToHex(value: bigint): string {
  if (value <= 0n) throw new RangeError('funding must be positive');
  return `0x${value.toString(16)}`;
}

export interface ChannelFundingPreview {
  fundingCkb: string;
  spendableCkb: string;
  publicInboundCkb: string;
}

export function previewChannelFunding(fundingCkb: string, publicNode: PublicFiberNode): ChannelFundingPreview {
  const funding = parseCkbAmount(fundingCkb);
  const minimum = BigInt(publicNode.minFundingCkb) * SHANNONS_PER_CKB;
  if (funding < minimum) {
    throw new RangeError(
      `${publicNode.name} requires at least ${publicNode.minFundingCkb} CKB; got ${fundingCkb}`,
    );
  }
  if (funding <= CHANNEL_RESERVE_CKB * SHANNONS_PER_CKB) {
    throw new RangeError('funding must exceed the 99 CKB channel reserve');
  }

  const spendable = funding - CHANNEL_RESERVE_CKB * SHANNONS_PER_CKB;
  const format = (value: bigint) => {
    const whole = value / SHANNONS_PER_CKB;
    const fraction = (value % SHANNONS_PER_CKB).toString().padStart(8, '0').replace(/0+$/, '');
    return fraction ? `${whole}.${fraction}` : `${whole}`;
  };

  return {
    fundingCkb: format(funding),
    spendableCkb: format(spendable),
    publicInboundCkb: String(publicNode.inboundLiquidityCkb),
  };
}
