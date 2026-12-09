import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../errors';

/**
 * The encryption contract follows Fiber's official encrypted-data tutorial:
 * the 32-byte invoice preimage is used directly as an AES-256-GCM key. The
 * invoice commits to `sha256(preimage)`, so the buyer can verify the revealed
 * key before decrypting the deliverable.
 *
 * `ciphertext` is `ciphertext || 16-byte GCM tag`, the same layout WebCrypto
 * returns from `crypto.subtle.encrypt({ name: 'AES-GCM' })`.
 */
export const DELIVERY_CIPHER = 'AES-256-GCM' as const;
export const DELIVERY_FORMAT_VERSION = 1 as const;
// Node's crypto typings only recognize the lowercase OpenSSL name.
const NODE_CIPHER = 'aes-256-gcm' as const;
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

const hashHexSchema = z.string().regex(/^0x[0-9a-f]{64}$/);
const ivHexSchema = z.string().regex(/^0x[0-9a-f]{24}$/);

export const deliveryManifestSchema = z
  .object({
    version: z.literal(DELIVERY_FORMAT_VERSION),
    cipher: z.literal(DELIVERY_CIPHER),
    iv: ivHexSchema,
    ciphertextHash: hashHexSchema,
    plaintextHash: hashHexSchema,
    keyCommitment: hashHexSchema,
    fileName: z.string().min(1).max(255),
    mimeType: z.string().min(1).max(255),
    sizeBytes: z.number().int().nonnegative(),
    ciphertextBytes: z.number().int().positive(),
    preview: z
      .object({
        url: z.string().url(),
        hash: hashHexSchema,
      })
      .strict()
      .optional(),
  })
  .strict();

export type DeliveryManifest = z.infer<typeof deliveryManifestSchema>;

export interface EncryptedDelivery {
  /** `ciphertext || tag`; store as bytes, never re-encode through a lossy path. */
  ciphertext: Buffer;
  manifest: DeliveryManifest;
}

export interface EncryptDeliveryInput {
  plaintext: Buffer;
  /** 32-byte Fiber preimage. It must hash to `paymentHash`. */
  key: Buffer;
  paymentHash: string;
  fileName: string;
  mimeType: string;
  /** Test seam; production uses a fresh random 12-byte IV per encryption. */
  iv?: Buffer;
  preview?: { url: string; hash: string };
}

export interface DecryptDeliveryInput {
  ciphertext: Buffer;
  manifest: unknown;
  key: Buffer;
  paymentHash: string;
}

export function toHexPrefixed(bytes: Uint8Array): string {
  return `0x${Buffer.from(bytes).toString('hex')}`;
}

export function sha256Hex(data: Buffer | string): string {
  return `0x${createHash('sha256').update(data).digest('hex')}`;
}

function assertPaymentHash(paymentHash: string): void {
  if (!/^0x[0-9a-fA-F]{64}$/.test(paymentHash)) {
    throw new AppError('VALIDATION_ERROR', 'paymentHash must be a 32-byte hex value', 400);
  }
}

function assertKeyLength(key: Buffer): void {
  if (key.length !== KEY_BYTES) {
    throw new AppError(
      'VALIDATION_ERROR',
      `delivery key must be ${KEY_BYTES} bytes, got ${key.length}`,
      400,
    );
  }
}

/**
 * Verifies the creator's revealed key against the invoice commitment. This is
 * the gate before the preimage may be encrypted and stored for settlement.
 */
export function assertDeliveryKey(key: Buffer, paymentHash: string): void {
  assertKeyLength(key);
  assertPaymentHash(paymentHash);
  if (sha256Hex(key).toLowerCase() !== paymentHash.toLowerCase()) {
    throw new AppError(
      'VALIDATION_ERROR',
      'delivery key does not match the invoice payment hash',
      400,
    );
  }
}

export function encryptDeliveryFile(input: EncryptDeliveryInput): EncryptedDelivery {
  assertDeliveryKey(input.key, input.paymentHash);
  if (input.plaintext.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'delivery file must not be empty', 400);
  }

  const iv = input.iv ?? randomBytes(IV_BYTES);
  if (iv.length !== IV_BYTES) {
    throw new AppError('VALIDATION_ERROR', `delivery IV must be ${IV_BYTES} bytes`, 400);
  }

  const cipher = createCipheriv(NODE_CIPHER, input.key, iv);
  const ciphertextWithTag = Buffer.concat([cipher.update(input.plaintext), cipher.final(), cipher.getAuthTag()]);

  const manifest: DeliveryManifest = {
    version: DELIVERY_FORMAT_VERSION,
    cipher: DELIVERY_CIPHER,
    iv: toHexPrefixed(iv),
    ciphertextHash: sha256Hex(ciphertextWithTag),
    plaintextHash: sha256Hex(input.plaintext),
    keyCommitment: sha256Hex(input.key),
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.plaintext.length,
    ciphertextBytes: ciphertextWithTag.length,
    preview: input.preview,
  };

  return {
    ciphertext: ciphertextWithTag,
    manifest: deliveryManifestSchema.parse(manifest),
  };
}

export function decryptDeliveryFile(input: DecryptDeliveryInput): Buffer {
  const manifest = deliveryManifestSchema.parse(input.manifest);
  assertDeliveryKey(input.key, input.paymentHash);

  if (manifest.keyCommitment.toLowerCase() !== input.paymentHash.toLowerCase()) {
    throw new AppError(
      'VALIDATION_ERROR',
      'delivery manifest commits to a different payment hash',
      400,
    );
  }
  if (manifest.ciphertextBytes !== input.ciphertext.length) {
    throw new AppError('VALIDATION_ERROR', 'delivery ciphertext length does not match manifest', 400);
  }
  if (sha256Hex(input.ciphertext).toLowerCase() !== manifest.ciphertextHash.toLowerCase()) {
    throw new AppError('VALIDATION_ERROR', 'delivery ciphertext hash does not match manifest', 400);
  }

  const tag = input.ciphertext.subarray(input.ciphertext.length - TAG_BYTES);
  const ciphertext = input.ciphertext.subarray(0, input.ciphertext.length - TAG_BYTES);
  const iv = Buffer.from(manifest.iv.slice(2), 'hex');

  let plaintext: Buffer;
  try {
    const decipher = createDecipheriv(NODE_CIPHER, input.key, iv);
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (error) {
    throw new AppError(
      'VALIDATION_ERROR',
      'delivery key is wrong or the encrypted file was tampered with',
      400,
      error,
    );
  }

  if (plaintext.length !== manifest.sizeBytes) {
    throw new AppError('VALIDATION_ERROR', 'decrypted file size does not match manifest', 400);
  }
  if (sha256Hex(plaintext).toLowerCase() !== manifest.plaintextHash.toLowerCase()) {
    throw new AppError('VALIDATION_ERROR', 'decrypted file hash does not match manifest', 400);
  }

  return plaintext;
}
