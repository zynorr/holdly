import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const KEY_BYTES = 32;
const SALT_BYTES = 16;
const MIN_PASSWORD_LENGTH = 8;
/** N=16384 keeps scrypt under ~100ms on the API host while remaining expensive to brute-force. */
const SCRYPT_OPTIONS = { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const PREFIX = 'scrypt';

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_BYTES, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/**
 * Hashes a creator password with scrypt and a per-user random salt. The stored
 * format is `scrypt$<salt-base64url>$<hash-base64url>`; it never contains the
 * plaintext and is safe to persist.
 */
export async function hashPassword(password: string): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new RangeError(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  const salt = randomBytes(SALT_BYTES);
  const derived = await derive(password, salt);
  return `${PREFIX}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

/**
 * Verifies a password against a stored hash in constant time. A malformed or
 * legacy marker hash (such as the old seed placeholder) always fails closed.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== PREFIX || !parts[1] || !parts[2]) return false;

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[1], 'base64url');
    expected = Buffer.from(parts[2], 'base64url');
  } catch {
    return false;
  }
  if (salt.length !== SALT_BYTES || expected.length !== KEY_BYTES) return false;

  const derived = await derive(password, salt);
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
