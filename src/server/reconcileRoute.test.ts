import { describe, expect, it } from 'vitest';
import { createApp } from './http';
import type { ReconcileOutcome } from './deals/reconcileWorker';

const TOKEN = 'reconcile-test-token-which-is-long-enough-123';

async function withServer<T>(app: ReturnType<typeof createApp>, callback: (baseUrl: string) => Promise<T>): Promise<T> {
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

describe('reconcile HTTP trigger', () => {
  it('is disabled when no trigger token is configured', async () => {
    const app = createApp({ reconcileToken: '' });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/reconcile`, { method: 'POST' });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({ error: { code: 'FORBIDDEN' } });
    });
  });

  it('rejects a missing or invalid token', async () => {
    const app = createApp({ reconcileToken: TOKEN, reconcile: async () => [] });

    await withServer(app, async (baseUrl) => {
      expect((await fetch(`${baseUrl}/api/internal/reconcile`, { method: 'POST' })).status).toBe(401);
      const invalid = await fetch(`${baseUrl}/api/internal/reconcile`, {
        method: 'POST',
        headers: { 'x-holdly-reconcile-token': 'wrong-token' },
      });
      expect(invalid.status).toBe(401);
    });
  });

  it('runs the pass and reports executed outcomes for a valid token', async () => {
    let calls = 0;
    const outcomes: ReconcileOutcome[] = [
      { publicId: 'CKB1', decision: { action: 'NOOP' }, executed: false },
      { publicId: 'CKB2', decision: { action: 'AWAITING_BOND' }, executed: true },
    ];
    const app = createApp({
      reconcileToken: TOKEN,
      reconcile: async () => {
        calls += 1;
        return outcomes;
      },
    });

    await withServer(app, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/reconcile`, {
        method: 'POST',
        headers: { 'x-holdly-reconcile-token': TOKEN },
      });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ ok: true, executed: 1, outcomes });
    });
    expect(calls).toBe(1);
  });
});
