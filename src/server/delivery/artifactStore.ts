import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../errors';

export const MAX_DELIVERY_CIPHERTEXT_BYTES = 10 * 1024 * 1024 + 16;

export interface DeliveryArtifactStore {
  put(input: {
    ciphertext: Buffer;
    expectedHash: string;
    maxBytes?: number;
  }): Promise<string>;
  get(fileKey: string): Promise<Buffer>;
}

function sha256(ciphertext: Buffer): string {
  return `0x${createHash('sha256').update(ciphertext).digest('hex')}`;
}

function sha256Hex(value: Buffer | string): string {
  return createHash('sha256').update(value).digest('hex');
}

function validatePutInput(input: { ciphertext: Buffer; expectedHash: string; maxBytes?: number }): void {
  const maxBytes = input.maxBytes ?? MAX_DELIVERY_CIPHERTEXT_BYTES;
  if (input.ciphertext.length > maxBytes) {
    throw new AppError('VALIDATION_ERROR', `encrypted delivery exceeds ${maxBytes} bytes`, 400);
  }
  if (sha256(input.ciphertext).toLowerCase() !== input.expectedHash.toLowerCase()) {
    throw new AppError('VALIDATION_ERROR', 'encrypted delivery hash does not match manifest', 400);
  }
}

export function createFileDeliveryArtifactStore(rootDirectory: string): DeliveryArtifactStore {
  const directory = path.resolve(rootDirectory);
  return {
    async put({ ciphertext, expectedHash, maxBytes = MAX_DELIVERY_CIPHERTEXT_BYTES }) {
      validatePutInput({ ciphertext, expectedHash, maxBytes });

      await mkdir(directory, { recursive: true });
      const fileName = `${randomUUID()}.bin`;
      const temporaryPath = path.join(directory, `.${fileName}.tmp`);
      const finalPath = path.join(directory, fileName);

      try {
        await writeFile(temporaryPath, ciphertext, { flag: 'wx', mode: 0o600 });
        await rename(temporaryPath, finalPath);
      } catch (error) {
        await unlink(temporaryPath).catch(() => undefined);
        throw new AppError('INTERNAL', 'encrypted delivery artifact could not be stored', 500, error);
      }

      return fileName;
    },
    async get(fileKey) {
      if (!/^[0-9a-f-]+\.bin$/.test(fileKey)) {
        throw new AppError('NOT_FOUND', 'encrypted delivery artifact was not found', 404);
      }
      try {
        return await readFile(path.join(directory, fileKey));
      } catch (error) {
        throw new AppError('NOT_FOUND', 'encrypted delivery artifact was not found', 404, error);
      }
    },
  };
}

export interface S3DeliveryArtifactStoreConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  fetchImpl?: typeof fetch;
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}

function signingKey(secretAccessKey: string, date: string, region: string): Buffer {
  const dateKey = hmac(`AWS4${secretAccessKey}`, date);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, 's3');
  return hmac(serviceKey, 'aws4_request');
}

function encodePathSegment(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

function objectPath(bucket: string, fileKey: string, forcePathStyle: boolean): string {
  const keyPath = fileKey.split('/').map(encodePathSegment).join('/');
  return forcePathStyle ? `/${encodePathSegment(bucket)}/${keyPath}` : `/${keyPath}`;
}

function signRequest(input: {
  method: 'GET' | 'PUT';
  url: URL;
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}): Record<string, string> {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  const amzDate = `${date}T${now.toISOString().slice(11, 19).replaceAll(':', '')}Z`;
  const host = input.url.host;
  const headers = {
    host,
    'x-amz-content-sha256': input.payloadHash,
    'x-amz-date': amzDate,
  };
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${input.payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    input.method,
    input.url.pathname,
    input.url.search.slice(1),
    canonicalHeaders,
    signedHeaders,
    input.payloadHash,
  ].join('\n');
  const scope = `${date}/${input.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(input.secretAccessKey, date, input.region))
    .update(stringToSign)
    .digest('hex');

  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * S3-compatible private object storage adapter. It intentionally uses the
 * platform fetch API instead of adding an SDK, so it works with AWS S3,
 * Cloudflare R2, MinIO, and other S3-compatible providers.
 */
export function createS3DeliveryArtifactStore(config: S3DeliveryArtifactStoreConfig): DeliveryArtifactStore {
  const endpoint = new URL(config.endpoint);
  const forcePathStyle = config.forcePathStyle ?? true;
  const fetchImpl = config.fetchImpl ?? fetch;

  return {
    async put({ ciphertext, expectedHash, maxBytes = MAX_DELIVERY_CIPHERTEXT_BYTES }) {
      validatePutInput({ ciphertext, expectedHash, maxBytes });
      const fileKey = `${randomUUID()}.bin`;
      const url = new URL(endpoint.toString());
      url.pathname = `${url.pathname.replace(/\/$/, '')}${objectPath(config.bucket, fileKey, forcePathStyle)}`;
      const headers = signRequest({
        method: 'PUT',
        url,
        payloadHash: sha256Hex(ciphertext),
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        region: config.region,
      });
      headers['content-type'] = 'application/octet-stream';
      headers['content-length'] = String(ciphertext.length);
      const response = await fetchImpl(url, {
        method: 'PUT',
        headers,
        // Node Buffer is a valid fetch body at runtime; cast at the DOM/Node
        // type boundary because the two lib definitions use different generics.
        body: ciphertext as unknown as BodyInit,
      });
      if (!response.ok) {
        throw new AppError('INTERNAL', `encrypted delivery artifact storage failed (${response.status})`, 502);
      }
      return fileKey;
    },
    async get(fileKey) {
      if (!/^[0-9a-f-]+\.bin$/.test(fileKey)) {
        throw new AppError('NOT_FOUND', 'encrypted delivery artifact was not found', 404);
      }
      const url = new URL(endpoint.toString());
      url.pathname = `${url.pathname.replace(/\/$/, '')}${objectPath(config.bucket, fileKey, forcePathStyle)}`;
      const headers = signRequest({
        method: 'GET',
        url,
        payloadHash: sha256Hex(''),
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        region: config.region,
      });
      const response = await fetchImpl(url, { method: 'GET', headers });
      if (response.status === 404) {
        throw new AppError('NOT_FOUND', 'encrypted delivery artifact was not found', 404);
      }
      if (!response.ok) {
        throw new AppError('INTERNAL', `encrypted delivery artifact retrieval failed (${response.status})`, 502);
      }
      return Buffer.from(await response.arrayBuffer());
    },
  };
}