import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors';
import { createFileDeliveryArtifactStore, createS3DeliveryArtifactStore } from './artifactStore';

const tempDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

function hash(value: Buffer): string {
  return `0x${createHash('sha256').update(value).digest('hex')}`;
}

describe('encrypted delivery artifact store', () => {
  it('writes ciphertext with a private random artifact key after verifying its hash', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'holdly-delivery-'));
    tempDirectories.push(directory);
    const ciphertext = Buffer.from('encrypted bytes');
    const store = createFileDeliveryArtifactStore(directory);

    const fileKey = await store.put({ ciphertext, expectedHash: hash(ciphertext) });
    expect(fileKey).toMatch(/^[0-9a-f-]+\.bin$/);
    await expect(readFile(path.join(directory, fileKey))).resolves.toEqual(ciphertext);
    await expect(store.get(fileKey)).resolves.toEqual(ciphertext);
  });

  it('rejects mismatched hashes and oversized ciphertext before writing', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'holdly-delivery-'));
    tempDirectories.push(directory);
    const store = createFileDeliveryArtifactStore(directory);
    const ciphertext = Buffer.from('encrypted bytes');

    await expect(store.put({ ciphertext, expectedHash: hash(Buffer.from('other')) })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    } satisfies Partial<AppError>);
    await expect(store.put({ ciphertext, expectedHash: hash(ciphertext), maxBytes: 1 })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    } satisfies Partial<AppError>);
  });

  it('stores and retrieves through an S3-compatible private endpoint', async () => {
    const ciphertext = Buffer.from('encrypted object bytes');
    const requests: Array<{ method: string; url: string; headers: Headers; body?: BodyInit | null }> = [];
    const store = createS3DeliveryArtifactStore({
      endpoint: 'https://objects.example.test',
      region: 'auto',
      bucket: 'holdly-private',
      accessKeyId: 'access-key',
      secretAccessKey: 'secret-key',
      fetchImpl: async (input, init) => {
        requests.push({ method: init?.method ?? 'GET', url: String(input), headers: new Headers(init?.headers), body: init?.body });
        return new Response(init?.method === 'GET' ? ciphertext : null, { status: 200 });
      },
    });

    const fileKey = await store.put({ ciphertext, expectedHash: hash(ciphertext) });
    await expect(store.get(fileKey)).resolves.toEqual(ciphertext);
    expect(requests).toHaveLength(2);
    expect(requests[0]?.method).toBe('PUT');
    expect(requests[0]?.url).toContain(`/holdly-private/${fileKey}`);
    expect(requests[0]?.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(requests[1]?.method).toBe('GET');
    expect(requests[1]?.headers.get('x-amz-content-sha256')).toBe(hash(Buffer.alloc(0)).slice(2));
  });

  it('maps an object-storage 404 to a not-found application error', async () => {
    const store = createS3DeliveryArtifactStore({
      endpoint: 'https://objects.example.test',
      region: 'auto',
      bucket: 'holdly-private',
      accessKeyId: 'access-key',
      secretAccessKey: 'secret-key',
      fetchImpl: async () => new Response(null, { status: 404 }),
    });

    await expect(store.get(`${'a'.repeat(8)}.bin`)).rejects.toMatchObject({ code: 'NOT_FOUND' } satisfies Partial<AppError>);
  });
});