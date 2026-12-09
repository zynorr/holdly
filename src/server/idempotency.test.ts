import express, { type ErrorRequestHandler } from 'express';
import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import {
  idempotencyMiddleware,
  type IdempotencyStore,
  type IdempotentResponse,
} from './idempotency';

function memoryStore(): IdempotencyStore & { executions: number } {
  const rows = new Map<string, { requestHash: string; response: IdempotentResponse | null }>();
  return {
    executions: 0,
    async begin(key, requestHash) {
      const row = rows.get(key);
      if (!row) {
        rows.set(key, { requestHash, response: null });
        return null;
      }
      if (row.requestHash !== requestHash) {
        throw new AppError('IDEMPOTENCY_CONFLICT', 'different request', 409);
      }
      if (!row.response) {
        throw new AppError('IDEMPOTENCY_CONFLICT', 'already in progress', 409);
      }
      return row.response;
    },
    async complete(key, response) {
      const row = rows.get(key);
      if (row) row.response = response;
    },
    async release(key) {
      const row = rows.get(key);
      if (row && row.response === null) rows.delete(key);
    },
  };
}

function testApp(store: IdempotencyStore) {
  const app = express();
  app.use(express.json());
  app.use(idempotencyMiddleware(store));
  let executions = 0;
  app.post('/mutate', (_req, res) => {
    executions += 1;
    res.status(201).json({ executions });
  });
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const appError = error instanceof AppError ? error : new AppError('INTERNAL', 'Internal server error', 500);
    res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
  };
  app.use(errorHandler);
  return { app, executions: () => executions };
}

async function withServer<T>(app: express.Express, callback: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = app.listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('test server did not expose a TCP port');
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

describe('idempotency middleware', () => {
  it('replays the first response for a repeated key and request', async () => {
    const { app, executions } = testApp(memoryStore());

    await withServer(app, async (baseUrl) => {
      const first = await fetch(`${baseUrl}/mutate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'order-123456' },
        body: JSON.stringify({ amount: 1 }),
      });
      const second = await fetch(`${baseUrl}/mutate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'order-123456' },
        body: JSON.stringify({ amount: 1 }),
      });

      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      await expect(second.json()).resolves.toEqual({ executions: 1 });
    });
    expect(executions()).toBe(1);
  });

  it('rejects the same key with a different request', async () => {
    const { app } = testApp(memoryStore());

    await withServer(app, async (baseUrl) => {
      await fetch(`${baseUrl}/mutate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'order-abcdef' },
        body: JSON.stringify({ amount: 1 }),
      });
      const conflict = await fetch(`${baseUrl}/mutate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': 'order-abcdef' },
        body: JSON.stringify({ amount: 2 }),
      });
      expect(conflict.status).toBe(409);
      await expect(conflict.json()).resolves.toMatchObject({ error: { code: 'IDEMPOTENCY_CONFLICT' } });
    });
  });

  it('runs without the header and rejects malformed keys', async () => {
    const { app, executions } = testApp(memoryStore());

    await withServer(app, async (baseUrl) => {
      await fetch(`${baseUrl}/mutate`, { method: 'POST' });
      await fetch(`${baseUrl}/mutate`, { method: 'POST' });
      expect(executions()).toBe(2);

      const bad = await fetch(`${baseUrl}/mutate`, {
        method: 'POST',
        headers: { 'idempotency-key': 'short' },
      });
      expect(bad.status).toBe(400);
    });
  });

  it('blocks a concurrent duplicate while the first request is in progress', async () => {
    const store = memoryStore();
    const app = express();
    app.use(express.json());
    app.use(idempotencyMiddleware(store));
    let executions = 0;
    app.post('/slow', async (_req, res) => {
      executions += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
      res.status(200).json({ executions });
    });
    const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
      if (res.headersSent) return next(error);
      const appError = error instanceof AppError ? error : new AppError('INTERNAL', 'Internal server error', 500);
      res.status(appError.status).json({ error: { code: appError.code, message: appError.message } });
    };
    app.use(errorHandler);

    await withServer(app, async (baseUrl) => {
      const headers = { 'content-type': 'application/json', 'idempotency-key': 'slow-request-1' };
      const [first, second] = await Promise.all([
        fetch(`${baseUrl}/slow`, { method: 'POST', headers, body: '{}' }),
        fetch(`${baseUrl}/slow`, { method: 'POST', headers, body: '{}' }),
      ]);
      expect([first.status, second.status].sort()).toEqual([200, 409]);
    });
    expect(executions).toBe(1);
  });
});
