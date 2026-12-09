export interface BrowserDeliveryManifest {
  version: 1;
  cipher: 'AES-256-GCM';
  iv: string;
  ciphertextHash: string;
  plaintextHash: string;
  keyCommitment: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  ciphertextBytes: number;
}

export interface EncryptedBrowserDelivery {
  manifest: BrowserDeliveryManifest;
  ciphertextBase64: string;
}

export interface BrowserDecryptionResult {
  bytes: ArrayBuffer;
  fileName: string;
  mimeType: string;
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  return `0x${Array.from(view)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')}`;
}

function hexToBytes(value: string, expectedBytes = 32): ArrayBuffer {
  const normalized = value.trim().replace(/^0x/i, '');
  if (!new RegExp(`^[0-9a-fA-F]{${expectedBytes * 2}}$`).test(normalized)) {
    throw new Error(`Hex value must be ${expectedBytes} bytes.`);
  }

  const bytes = new Uint8Array(expectedBytes);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(normalized.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes.buffer;
}

function bytesToBase64(value: ArrayBuffer): string {
  let binary = '';
  for (const byte of new Uint8Array(value)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function sha256(value: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = value instanceof ArrayBuffer ? value : value.slice().buffer;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(digest).toLowerCase();
}

/**
 * Verifies and decrypts an API-delivered ciphertext entirely in the browser.
 * No plaintext or delivery key is sent back to the server.
 */
export async function decryptFileForDelivery(
  ciphertext: ArrayBuffer,
  deliveryKey: string,
  manifest: BrowserDeliveryManifest,
  expectedPaymentHash: string,
): Promise<BrowserDecryptionResult> {
  const keyBytes = new Uint8Array(hexToBytes(deliveryKey));
  const commitment = await sha256(keyBytes);
  const expectedCommitment = expectedPaymentHash.trim().toLowerCase();
  if (commitment !== expectedCommitment || manifest.keyCommitment.toLowerCase() !== expectedCommitment) {
    throw new Error('Released delivery key does not match the payment commitment.');
  }
  if (ciphertext.byteLength !== manifest.ciphertextBytes) {
    throw new Error('Downloaded ciphertext size does not match the delivery manifest.');
  }
  if ((await sha256(ciphertext)).toLowerCase() !== manifest.ciphertextHash.toLowerCase()) {
    throw new Error('Downloaded ciphertext failed its hash check.');
  }

  const iv = new Uint8Array(hexToBytes(manifest.iv, 12));
  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, ciphertext);
  } catch (error) {
    throw new Error('The delivery key is invalid or the encrypted artifact was tampered with.');
  }
  if (plaintext.byteLength !== manifest.sizeBytes) {
    throw new Error('Decrypted file size does not match the delivery manifest.');
  }
  if ((await sha256(plaintext)).toLowerCase() !== manifest.plaintextHash.toLowerCase()) {
    throw new Error('Decrypted file failed its plaintext hash check.');
  }
  return { bytes: plaintext, fileName: manifest.fileName, mimeType: manifest.mimeType };
}

/**
 * Creates the 32-byte delivery key and its payment-hold commitment in the
 * creator's browser. The key is shown once and must be saved by the creator.
 */
export async function createDeliveryKey(): Promise<{ deliveryKey: string; commitment: string }> {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  return { deliveryKey: bytesToHex(keyBytes), commitment: await sha256(keyBytes) };
}

/**
 * Encrypts a selected file using the Fiber delivery preimage as an AES-256-GCM
 * key and returns a manifest plus ciphertext for the creator delivery API.
 */
export async function encryptFileForDelivery(
  file: File,
  deliveryKey: string,
  expectedPaymentHash: string,
): Promise<EncryptedBrowserDelivery> {
  const keyBytes = hexToBytes(deliveryKey);
  const keyCommitment = await sha256(keyBytes);
  if (keyCommitment !== expectedPaymentHash.trim().toLowerCase()) {
    throw new Error('Delivery key does not match the payment-hold commitment.');
  }

  const plaintext = await file.arrayBuffer();
  if (plaintext.byteLength === 0) {
    throw new Error('Choose a non-empty file to deliver.');
  }

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv.buffer }, cryptoKey, plaintext);

  return {
    manifest: {
      version: 1,
      cipher: 'AES-256-GCM',
      iv: bytesToHex(iv),
      ciphertextHash: await sha256(ciphertext),
      plaintextHash: await sha256(plaintext),
      keyCommitment,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: plaintext.byteLength,
      ciphertextBytes: ciphertext.byteLength,
    },
    ciphertextBase64: bytesToBase64(ciphertext),
  };
}