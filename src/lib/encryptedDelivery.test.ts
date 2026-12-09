import { describe, expect, it } from 'vitest';
import { decryptFileForDelivery, encryptFileForDelivery } from './encryptedDelivery';

const KEY = `0x${'09'.repeat(32)}`;

describe('browser encrypted delivery', () => {
  it('decrypts and verifies a creator ciphertext', async () => {
    const file = new File([new TextEncoder().encode('verified buyer artifact')], 'handoff.txt', {
      type: 'text/plain',
    });
    const commitmentBytes = await crypto.subtle.digest('SHA-256', new Uint8Array(32).fill(9));
    const commitment = `0x${Array.from(new Uint8Array(commitmentBytes), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    const encrypted = await encryptFileForDelivery(file, KEY, commitment);
    const binary = Uint8Array.from(atob(encrypted.ciphertextBase64), (char) => char.charCodeAt(0));

    await expect(
      decryptFileForDelivery(binary.buffer, KEY, encrypted.manifest, commitment),
    ).resolves.toMatchObject({ fileName: 'handoff.txt', mimeType: 'text/plain' });
  });

  it('rejects tampered ciphertext before download', async () => {
    const file = new File([new TextEncoder().encode('do not tamper')], 'handoff.txt');
    const commitmentBytes = await crypto.subtle.digest('SHA-256', new Uint8Array(32).fill(9));
    const commitment = `0x${Array.from(new Uint8Array(commitmentBytes), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    const encrypted = await encryptFileForDelivery(file, KEY, commitment);
    const binary = Uint8Array.from(atob(encrypted.ciphertextBase64), (char) => char.charCodeAt(0));
    binary[0] = (binary[0] ?? 0) ^ 0xff;

    await expect(
      decryptFileForDelivery(binary.buffer, KEY, encrypted.manifest, commitment),
    ).rejects.toThrow('ciphertext failed its hash check');
  });
});