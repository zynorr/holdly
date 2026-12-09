import { describe, expect, it } from 'vitest';
import {
  decryptDeliveryFile,
  deliveryManifestSchema,
  encryptDeliveryFile,
  sha256Hex,
  toHexPrefixed,
  type DeliveryManifest,
} from './encryptedDelivery';

/**
 * Fixed 32-byte keys and IVs keep the tests deterministic. The key doubles as
 * the Fiber preimage; the invoice commits to sha256(key).
 */
const KEY = Buffer.alloc(32, 0x11);
const OTHER_KEY = Buffer.alloc(32, 0x22);
const IV = Buffer.alloc(12, 0x33);
const PAYMENT_HASH = sha256Hex(KEY);
const PLAINTEXT = Buffer.from('Holdly Vault delivery: final logo suite v3', 'utf8');

function encrypt(overrides: Partial<Parameters<typeof encryptDeliveryFile>[0]> = {}) {
  return encryptDeliveryFile({
    plaintext: PLAINTEXT,
    key: KEY,
    paymentHash: PAYMENT_HASH,
    fileName: 'northstar-brand-v3.zip',
    mimeType: 'application/zip',
    iv: IV,
    ...overrides,
  });
}

function resignCiphertextHash(manifest: DeliveryManifest, ciphertext: Buffer): DeliveryManifest {
  return { ...manifest, ciphertextHash: sha256Hex(ciphertext) };
}

describe('encrypted delivery vault', () => {
  it('round-trips a deliverable and commits to every artifact', () => {
    const { ciphertext, manifest } = encrypt();

    expect(ciphertext.subarray(-16)).toHaveLength(16);
    expect(manifest).toEqual({
      version: 1,
      cipher: 'AES-256-GCM',
      iv: toHexPrefixed(IV),
      ciphertextHash: sha256Hex(ciphertext),
      plaintextHash: sha256Hex(PLAINTEXT),
      keyCommitment: PAYMENT_HASH,
      fileName: 'northstar-brand-v3.zip',
      mimeType: 'application/zip',
      sizeBytes: PLAINTEXT.length,
      ciphertextBytes: ciphertext.length,
      preview: undefined,
    });

    const decrypted = decryptDeliveryFile({
      ciphertext,
      manifest,
      key: KEY,
      paymentHash: PAYMENT_HASH,
    });
    expect(decrypted).toEqual(PLAINTEXT);
  });

  it('uses a fresh IV when none is injected', () => {
    const first = encrypt({ iv: undefined });
    const second = encrypt({ iv: undefined });

    expect(first.manifest.iv).not.toBe(second.manifest.iv);
    expect(first.ciphertext.equals(second.ciphertext)).toBe(false);
  });

  it('carries an optional preview commitment', () => {
    const preview = {
      url: 'https://cdn.holdly.example/previews/northstar.jpg',
      hash: sha256Hex('preview-bytes'),
    };
    const { manifest } = encrypt({ preview });

    expect(manifest.preview).toEqual(preview);
    expect(() => deliveryManifestSchema.parse(manifest)).not.toThrow();
  });

  it('rejects a key that does not match the invoice payment hash', () => {
    expect(() =>
      encryptDeliveryFile({
        plaintext: PLAINTEXT,
        key: OTHER_KEY,
        paymentHash: PAYMENT_HASH,
        fileName: 'file.bin',
        mimeType: 'application/octet-stream',
        iv: IV,
      }),
    ).toThrow(/does not match the invoice payment hash/);
  });

  it('rejects malformed keys, empty files, and bad IVs', () => {
    expect(() => encrypt({ key: Buffer.alloc(31) })).toThrow(/32 bytes/);
    expect(() => encrypt({ plaintext: Buffer.alloc(0) })).toThrow(/must not be empty/);
    expect(() => encrypt({ iv: Buffer.alloc(16) })).toThrow(/delivery IV must be 12 bytes/);
  });

  it('rejects tampered ciphertext before decryption', () => {
    const { ciphertext, manifest } = encrypt();
    const tampered = Buffer.from(ciphertext);
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;

    expect(() =>
      decryptDeliveryFile({ ciphertext: tampered, manifest, key: KEY, paymentHash: PAYMENT_HASH }),
    ).toThrow(/ciphertext hash does not match manifest/);
  });

  it('rejects ciphertext that passes the manifest hash but fails GCM authentication', () => {
    const { ciphertext, manifest } = encrypt();
    const tampered = Buffer.from(ciphertext);
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;

    expect(() =>
      decryptDeliveryFile({
        ciphertext: tampered,
        manifest: resignCiphertextHash(manifest, tampered),
        key: KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/wrong or the encrypted file was tampered with/);
  });

  it('rejects a ciphertext whose length does not match the manifest', () => {
    const { ciphertext, manifest } = encrypt();
    expect(() =>
      decryptDeliveryFile({
        ciphertext: ciphertext.subarray(0, ciphertext.length - 1),
        manifest,
        key: KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/length does not match manifest/);
  });

  it('rejects a manifest that commits to a different invoice', () => {
    const other = encrypt({ key: OTHER_KEY, paymentHash: sha256Hex(OTHER_KEY) });

    expect(() =>
      decryptDeliveryFile({
        ciphertext: other.ciphertext,
        manifest: other.manifest,
        key: OTHER_KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/delivery key does not match the invoice payment hash/);

    const { ciphertext, manifest } = encrypt();
    expect(() =>
      decryptDeliveryFile({
        ciphertext,
        manifest: { ...manifest, keyCommitment: sha256Hex(OTHER_KEY) },
        key: KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/commits to a different payment hash/);
  });

  it('rejects a tampered plaintext hash after a successful decrypt', () => {
    const { ciphertext, manifest } = encrypt();
    expect(() =>
      decryptDeliveryFile({
        ciphertext,
        manifest: { ...manifest, plaintextHash: sha256Hex('something else') },
        key: KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/decrypted file hash does not match manifest/);
  });

  it('rejects a tampered size after a successful decrypt', () => {
    const { ciphertext, manifest } = encrypt();
    expect(() =>
      decryptDeliveryFile({
        ciphertext,
        manifest: { ...manifest, sizeBytes: manifest.sizeBytes + 1 },
        key: KEY,
        paymentHash: PAYMENT_HASH,
      }),
    ).toThrow(/decrypted file size does not match manifest/);
  });

  it('rejects invalid manifests', () => {
    const { manifest } = encrypt();

    expect(() => deliveryManifestSchema.parse({ ...manifest, version: 2 })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, cipher: 'AES-256-CBC' })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, iv: '0x1234' })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, ciphertextHash: 'sha256:abc' })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, sizeBytes: -1 })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, ciphertextBytes: 0 })).toThrow();
    expect(() => deliveryManifestSchema.parse({ ...manifest, unexpected: true })).toThrow();
    expect(() =>
      deliveryManifestSchema.parse({
        ...manifest,
        preview: { url: 'not-a-url', hash: manifest.ciphertextHash },
      }),
    ).toThrow();

    const withoutCommitment = { ...manifest } as Record<string, unknown>;
    delete withoutCommitment.keyCommitment;
    expect(() => deliveryManifestSchema.parse(withoutCommitment)).toThrow();
  });
});
