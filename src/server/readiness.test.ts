import type { ErrorRequestHandler } from 'express';
import express from 'express';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkFilesystemStorage,
  collectReadiness,
  createReadinessRouter,
  databaseCheck,
  summarizeChecks,
  type ReadinessCheck,
  type ReadinessDeps,
  type ReadinessReport,
} from './readiness';

const tempDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

function pass(id: ReadinessCheck['id']): ReadinessCheck {
  return { id, status: 'pass', detail: 'ok' };
}

function fail(id: ReadinessCheck['id']): ReadinessCheck {
  return { id, status: 'fail', detail: 'not configured' };
}

function depsWith(overrides: Partial<Record<ReadinessCheck['id'], ReadinessCheck>> = {}): ReadinessDeps {
  return {
    environment: 'test',
    checkDatabase: async () => overrides.database ?? pass('database'),
    checkFiber: async () => overrides.fiber ?? pass('fiber'),
    checkArtifactStorage: async () => overrides.artifactStorage ?? pass('artifactStorage'),
    checkPreimageEncryption: () => overrides.preimageEncryption ?? pass('preimageEncryption'),
    checkCreatorAuth: () => overrides.creatorAuth ?? pass('creatorAuth'),
    checkOperatorAuth: () => overrides.operatorAuth ?? pass('operatorAuth'),
  };
}

async function withServer<T>(app: express.Express, callback: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = app.listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('test server did not expose a TCP port');
    return await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function readinessApp(report: ReadinessReport) {
  const app = express();
  app.use('/api', createReadinessRouter(async () => report));
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    res.status(500).json({ error: { message: error instanceof Error ? error.message : 'failed' } });
  };
  app.use(errorHandler);
  return app;
}

describe('readiness summaries', () => {
  it('reports ready only when every check passes', () => {
    const report = summarizeChecks('test', [
      pass('database'),
      pass('fiber'),
      pass('artifactStorage'),
      pass('preimageEncryption'),
      pass('creatorAuth'),
      pass('operatorAuth'),
    ]);

    expect(report.status).toBe('ready');
    expect(report.checks).toHaveLength(6);
  });

  it('reports degraded when a check warns and not_ready when any check fails', () => {
    expect(
      summarizeChecks('test', [pass('database'), { id: 'fiber', status: 'warn', detail: 'slow' }]).status,
    ).toBe('degraded');
    expect(summarizeChecks('test', [fail('operatorAuth')]).status).toBe('not_ready');
  });

  it('collects every dependency and marks the stack not ready when one fails', async () => {
    const report = await collectReadiness(depsWith({ creatorAuth: fail('creatorAuth') }));

    expect(report.status).toBe('not_ready');
    expect(report.environment).toBe('test');
    expect(report.checks.find((check) => check.id === 'creatorAuth')).toMatchObject({
      status: 'fail',
      detail: 'not configured',
    });
  });
});

describe('database readiness', () => {
  it('passes only when the connection and the schema are both available', () => {
    expect(databaseCheck(true, true)).toMatchObject({ id: 'database', status: 'pass' });
  });

  it('fails with a migration hint when the database is reachable but empty', () => {
    expect(databaseCheck(true, false)).toMatchObject({ id: 'database', status: 'fail' });
    expect(databaseCheck(true, false).detail).toContain('npm run db:migrate');
  });

  it('reports a connection failure without blaming migrations', () => {
    expect(databaseCheck(false, false).detail).toBe('PostgreSQL query failed');
  });
});

describe('artifact storage readiness probe', () => {
  it('writes and removes a probe file in a writable directory', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'holdly-ready-'));
    tempDirectories.push(directory);

    await expect(checkFilesystemStorage(directory)).resolves.toMatchObject({
      id: 'artifactStorage',
      status: 'pass',
    });
  });

  it('fails when the configured directory path is a file', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'holdly-ready-'));
    tempDirectories.push(directory);
    const filePath = path.join(directory, 'not-a-directory');
    await writeFile(filePath, 'blocked');

    await expect(checkFilesystemStorage(filePath)).resolves.toMatchObject({
      id: 'artifactStorage',
      status: 'fail',
    });
  });
});

describe('readiness route', () => {
  it('returns 200 and the full report when the stack is ready', async () => {
    const report = summarizeChecks('test', [pass('database'), pass('fiber')]);

    await withServer(readinessApp(report), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ready`);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ status: 'ready', service: 'holdly-api' });
    });
  });

  it('returns 503 with the failing checks when the stack is not ready', async () => {
    const report = summarizeChecks('test', [pass('database'), fail('fiber')]);

    await withServer(readinessApp(report), async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ready`);
      expect(response.status).toBe(503);
      const body = (await response.json()) as ReadinessReport;
      expect(body.status).toBe('not_ready');
      expect(body.checks.find((check) => check.id === 'fiber')?.status).toBe('fail');
    });
  });
});
