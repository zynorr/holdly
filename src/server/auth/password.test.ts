import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('creator password hashing', () => {
  it('stores a salted scrypt hash and verifies the password', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(hash).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    await expect(verifyPassword('correct horse battery staple', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password entirely', hash)).resolves.toBe(false);
  });

  it('produces a different hash for the same password', async () => {
    const first = await hashPassword('repeatable test password');
    const second = await hashPassword('repeatable test password');

    expect(first).not.toBe(second);
  });

  it('rejects short passwords and legacy placeholder hashes', async () => {
    await expect(hashPassword('short')).rejects.toThrow('at least 8 characters');
    await expect(verifyPassword('demo-seed-auth-not-implemented', 'demo-seed-auth-not-implemented')).resolves.toBe(false);
    await expect(verifyPassword('anything at all', 'scrypt$broken')).resolves.toBe(false);
  });
});
