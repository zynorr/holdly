import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREIMAGE_BYTES = 32;
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const FORMAT_VERSION = 'v1';
const CIPHER = 'aes-256-gcm';

export interface EncryptedPreimage {
  /** `v1:<iv-base64>:<tag-base64>:<ciphertext-base64>` */
  ciphertext: string;
  keyVersion: string;
}

function assertByteLength(value: Buffer, expected: number, label: string): void {
  if (value.length !== expected) {
    throw new RangeError(`${label} must be ${expected} bytes, got ${value.length}`);
  }
}

/**
 * Generates the 32-byte preimage for a SHA-256 hold invoice. The preimage is the
 * only secret that can settle the held TLC; it must be encrypted before storage
 * and never returned to the browser.
 */
export function generatePreimage(): Buffer {
  return randomBytes(PREIMAGE_BYTES);
}

export function toHexPrefixed(bytes: Buffer): string {
  return `0x${bytes.toString('hex')}`;
}

/**
 * Fiber's `hash_algorithm: "sha256"` invoice expects this exact commitment.
 * The default `ckb_hash` algorithm would produce a different hash and fail
 * settlement with the same preimage.
 */
export function sha256PaymentHash(preimage: Buffer): string {
  assertByteLength(preimage, PREIMAGE_BYTES, 'preimage');
  return `0x${createHash('sha256').update(preimage).digest('hex')}`;
}

/** Accepts a 32-byte key as 64 hex characters or standard base64. */
export function parsePreimageKey(value: string): Buffer {
  const trimmed = value.trim();
  const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
  const isBase64 = /^[A-Za-z0-9+/_-]{43}=?$/.test(trimmed);
  if (!isHex && !isBase64) {
    throw new RangeError('preimage encryption key must be 32 bytes as hex or base64');
  }
  const key = isHex ? Buffer.from(trimmed, 'hex') : Buffer.from(trimmed, 'base64');
  assertByteLength(key, KEY_BYTES, 'preimage encryption key');
  return key;
}

/**
 * AES-256-GCM with a fresh 12-byte IV per encryption. The key version is stored
 * alongside the ciphertext so a key rotation can re-encrypt without guessing.
 */
export function encryptPreimage(preimage: Buffer, key: Buffer, keyVersion: string): EncryptedPreimage {
  assertByteLength(preimage, PREIMAGE_BYTES, 'preimage');
  assertByteLength(key, KEY_BYTES, 'preimage encryption key');
  const version = keyVersion.trim();
  if (version.length === 0) {
    throw new RangeError('keyVersion must not be empty');
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, key, iv);
  const ciphertext = Buffer.concat([cipher.update(preimage), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: [
      FORMAT_VERSION,
      iv.toString('base64'),
      tag.toString('base64'),
      ciphertext.toString('base64'),
    ].join(':'),
    keyVersion: version,
  };
}

export function decryptPreimage(encrypted: string, key: Buffer): Buffer {
  assertByteLength(key, KEY_BYTES, 'preimage encryption key');

  const parts = encrypted.split(':');
  const [version, ivB64, tagB64, ciphertextB64] = parts;
  if (parts.length !== 4 || version !== FORMAT_VERSION || !ivB64 || !tagB64 || !ciphertextB64) {
    throw new RangeError('unsupported encrypted preimage format');
  }

  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');
  assertByteLength(iv, IV_BYTES, 'preimage IV');
  assertByteLength(tag, AUTH_TAG_BYTES, 'preimage auth tag');
  assertByteLength(ciphertext, PREIMAGE_BYTES, 'encrypted preimage');

  const decipher = createDecipheriv(CIPHER, key, iv);
  decipher.setAuthTag(tag);
  const preimage = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  assertByteLength(preimage, PREIMAGE_BYTES, 'decrypted preimage');
  return preimage;
}
