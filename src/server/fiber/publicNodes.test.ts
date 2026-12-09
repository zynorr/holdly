import { describe, expect, it } from 'vitest';
import {
  CHANNEL_RESERVE_CKB,
  PUBLIC_TESTNET_NODES,
  parseCkbAmount,
  previewChannelFunding,
  shannonsToHex,
} from './publicNodes';

describe('Fiber public testnet nodes', () => {
  it('pins the documented testnet public node pubkeys', () => {
    expect(PUBLIC_TESTNET_NODES.bottle.pubkey).toBe(
      '02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71',
    );
    expect(PUBLIC_TESTNET_NODES.bracer.pubkey).toBe(
      '0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc',
    );
    expect(PUBLIC_TESTNET_NODES.bottle.minFundingCkb).toBe(499);
  });

  it('parses decimal CKB into shannons and matches Fiber’s 499 CKB hex value', () => {
    expect(parseCkbAmount('499')).toBe(49_900_000_000n);
    expect(shannonsToHex(parseCkbAmount('499'))).toBe('0xb9e459300');
    expect(parseCkbAmount('1.5')).toBe(150_000_000n);
    expect(() => parseCkbAmount('1.123456789')).toThrow();
    expect(() => parseCkbAmount('-1')).toThrow();
  });

  it('previews spendable and public inbound liquidity', () => {
    expect(previewChannelFunding('499', PUBLIC_TESTNET_NODES.bottle)).toEqual({
      fundingCkb: '499',
      spendableCkb: '400',
      publicInboundCkb: '151',
    });
    expect(CHANNEL_RESERVE_CKB).toBe(99n);
  });

  it('rejects funding below the public node minimum', () => {
    expect(() => previewChannelFunding('400', PUBLIC_TESTNET_NODES.bottle)).toThrow('at least 499 CKB');
  });
});
