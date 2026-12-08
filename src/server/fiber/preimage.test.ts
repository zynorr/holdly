import { describe, expect, it } from 'vitest';
import {
  decryptPreimage,
  encryptPreimage,
  generatePreimage,
  parsePreimageKey,
  sha256PaymentHash,
  toHexPrefixed,
} from './preimage';

const KEY = Buffer.alloc(32, 0x11);
const PREIMAGE = Buffer.alloc(32, 0x22);

describe('Fiber preimage lifecycle', () => {
  it('generates a fresh 32-byte preimage', () => {
    const first = generatePreimage();
    const second = generatePreimage();
    expect(first).toHaveLength(32);
    expect(second).toHaveLength(32);
    expect(first.equals(second)).toBe(false);
  });

  it('computes the SHA-256 commitment used by hash_algorithm=sha256', () => {
    expect(sha256PaymentHash(PREIMAGE)).toBe(
      '0x9f72ea0cf49536e3c66c787f705186df9a4378083753ae9536d65b3ad7fcddc4',
    );
  });

  it('rejects a preimage that is not 32 bytes', () => {
    expect(() => sha256PaymentHash(Buffer.alloc(31))).toThrow(RangeError);
  });

  it('round-trips a preimage with AES-256-GCM', () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    expect(encrypted.keyVersion).toBe('v1');
    expect(encrypted.ciphertext).not.toContain(PREIMAGE.toString('hex'));
    expect(decryptPreimage(encrypted.ciphertext, KEY)).toEqual(PREIMAGE);
  });

  it('uses a fresh IV for every encryption', () => {
    const first = encryptPreimage(PREIMAGE, KEY, 'v1');
    const second = encryptPreimage(PREIMAGE, KEY, 'v1');
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it('rejects a tampered ciphertext', () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    const parts = encrypted.ciphertext.split(':');
    const ciphertext = Buffer.from(parts[3] ?? '', 'base64');
    ciphertext[0] = (ciphertext[0] ?? 0) ^ 0xff;
    parts[3] = ciphertext.toString('base64');
    expect(() => decryptPreimage(parts.join(':'), KEY)).toThrow();
  });

  it('rejects the wrong key', () => {
    const encrypted = encryptPreimage(PREIMAGE, KEY, 'v1');
    expect(() => decryptPreimage(encrypted.ciphertext, Buffer.alloc(32, 0x33))).toThrow();
  });

  it('rejects an empty key version', () => {
    expect(() => encryptPreimage(PREIMAGE, KEY, '  ')).toThrow(RangeError);
  });

  it('parses 32-byte keys from hex and base64 and rejects other shapes', () => {
    expect(parsePreimageKey(KEY.toString('hex'))).toEqual(KEY);
    expect(parsePreimageKey(KEY.toString('base64'))).toEqual(KEY);
    expect(() => parsePreimageKey('abcd')).toThrow(RangeError);
    expect(() => parsePreimageKey('zzzz')).toThrow(RangeError);
  });

  it('formats RPC preimages with a 0x prefix', () => {
    expect(toHexPrefixed(PREIMAGE)).toBe(`0x${'22'.repeat(32)}`);
  });
});
