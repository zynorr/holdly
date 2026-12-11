import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { checkDbConnection, checkDbSchema } from './db/client';
import { checkFiberHealth } from './fiber/client';
import { parsePreimageKey } from './fiber/preimage';
import { env } from './env';

/**
 * Testnet readiness contract. Every lifecycle step depends on all of these
 * services, so the API reports each one independently and never exposes a
 * secret value — only configuration booleans and failure summaries.
 */
export type ReadinessCheckId =
  | 'database'
  | 'fiber'
  | 'artifactStorage'
  | 'preimageEncryption'
  | 'creatorAuth'
  | 'operatorAuth';

export type ReadinessCheckStatus = 'pass' | 'warn' | 'fail';

export interface ReadinessCheck {
  id: ReadinessCheckId;
  status: ReadinessCheckStatus;
  detail: string;
}

export type ReadinessStatus = 'ready' | 'degraded' | 'not_ready';

export interface ReadinessReport {
  status: ReadinessStatus;
  service: 'holdly-api';
  environment: string;
  checks: ReadinessCheck[];
}

export interface ReadinessDeps {
  environment: string;
  checkDatabase(): Promise<ReadinessCheck>;
  checkFiber(): Promise<ReadinessCheck>;
  checkArtifactStorage(): Promise<ReadinessCheck>;
  checkPreimageEncryption(): ReadinessCheck;
  checkCreatorAuth(): ReadinessCheck;
  checkOperatorAuth(): ReadinessCheck;
}

export function summarizeChecks(environment: string, checks: ReadinessCheck[]): ReadinessReport {
  const status: ReadinessStatus = checks.some((check) => check.status === 'fail')
    ? 'not_ready'
    : checks.some((check) => check.status === 'warn')
      ? 'degraded'
      : 'ready';

  return { status, service: 'holdly-api', environment, checks };
}

export async function checkFilesystemStorage(directory: string): Promise<ReadinessCheck> {
  const resolved = path.resolve(directory);
  const probePath = path.join(resolved, `.holdly-readiness-${randomUUID()}.probe`);
  try {
    await mkdir(resolved, { recursive: true });
    await writeFile(probePath, 'ok', { flag: 'wx', mode: 0o600 });
    await unlink(probePath);
    return { id: 'artifactStorage', status: 'pass', detail: `filesystem writable at ${resolved}` };
  } catch {
    await unlink(probePath).catch(() => undefined);
    return {
      id: 'artifactStorage',
      status: 'fail',
      detail: `filesystem artifact directory is not writable: ${resolved}`,
    };
  }
}

function checkEncryptionKey(): ReadinessCheck {
  if (!env.PREIMAGE_ENCRYPTION_KEY) {
    return { id: 'preimageEncryption', status: 'fail', detail: 'PREIMAGE_ENCRYPTION_KEY is missing' };
  }
  try {
    parsePreimageKey(env.PREIMAGE_ENCRYPTION_KEY);
    return { id: 'preimageEncryption', status: 'pass', detail: '32-byte preimage key configured' };
  } catch {
    return {
      id: 'preimageEncryption',
      status: 'fail',
      detail: 'PREIMAGE_ENCRYPTION_KEY must be 32 bytes as hex or base64',
    };
  }
}

function checkCreatorAuth(): ReadinessCheck {
  if (env.CREATOR_API_TOKEN && env.CREATOR_API_USER_ID) {
    return {
      id: 'creatorAuth',
      status: 'pass',
      detail: 'database-backed creator sessions plus bearer API token configured',
    };
  }
  if (env.DATABASE_URL) {
    return {
      id: 'creatorAuth',
      status: 'pass',
      detail: 'database-backed creator sessions configured',
    };
  }
  return {
    id: 'creatorAuth',
    status: 'fail',
    detail: 'creator authentication needs DATABASE_URL or CREATOR_API_TOKEN plus CREATOR_API_USER_ID',
  };
}

function checkOperatorAuth(): ReadinessCheck {
  if (!env.VAULT_OPERATOR_TOKEN) {
    return { id: 'operatorAuth', status: 'fail', detail: 'VAULT_OPERATOR_TOKEN is missing' };
  }
  return { id: 'operatorAuth', status: 'pass', detail: 'operator token configured' };
}

export function databaseCheck(reachable: boolean, migrated: boolean): ReadinessCheck {
  if (!reachable) {
    return { id: 'database', status: 'fail', detail: 'PostgreSQL query failed' };
  }
  if (!migrated) {
    return {
      id: 'database',
      status: 'fail',
      detail: 'PostgreSQL reachable but the schema is missing; run `npm run db:migrate`',
    };
  }
  return { id: 'database', status: 'pass', detail: 'PostgreSQL query succeeded' };
}

export const defaultReadinessDeps: ReadinessDeps = {
  environment: env.NODE_ENV,
  async checkDatabase() {
    if (!env.DATABASE_URL) {
      return { id: 'database', status: 'fail', detail: 'DATABASE_URL is missing' };
    }
    const reachable = await checkDbConnection();
    const migrated = reachable ? await checkDbSchema() : false;
    return databaseCheck(reachable, migrated);
  },
  async checkFiber() {
    if (env.FIBER_MODE === 'simulated') {
      return {
        id: 'fiber',
        status: 'pass',
        detail: 'Simulated settlement (FIBER_MODE=simulated) — no node, no chain',
      };
    }
    const fiber = await checkFiberHealth();
    return fiber.status === 'ok'
      ? { id: 'fiber', status: 'pass', detail: 'Fiber node_info succeeded' }
      : { id: 'fiber', status: 'fail', detail: 'Fiber node is unreachable' };
  },
  async checkArtifactStorage() {
    if (env.DELIVERY_STORAGE_DRIVER === 's3') {
      return {
        id: 'artifactStorage',
        status: 'pass',
        detail: `S3-compatible bucket configured (${env.DELIVERY_S3_REGION})`,
      };
    }
    return checkFilesystemStorage(env.DELIVERY_STORAGE_DIR);
  },
  checkPreimageEncryption: checkEncryptionKey,
  checkCreatorAuth,
  checkOperatorAuth,
};

export async function collectReadiness(deps: ReadinessDeps = defaultReadinessDeps): Promise<ReadinessReport> {
  const checks = await Promise.all([
    deps.checkDatabase(),
    deps.checkFiber(),
    deps.checkArtifactStorage(),
    Promise.resolve(deps.checkPreimageEncryption()),
    Promise.resolve(deps.checkCreatorAuth()),
    Promise.resolve(deps.checkOperatorAuth()),
  ]);
  return summarizeChecks(deps.environment, checks);
}

/**
 * Readiness is separate from `/api/health`: health answers "is the process
 * alive?", readiness answers "can the complete testnet lifecycle run?".
 */
export function createReadinessRouter(
  deps: () => Promise<ReadinessReport> = () => collectReadiness(),
) {
  const router = Router();

  router.get('/ready', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await deps();
      res.status(report.status === 'ready' ? 200 : 503).json(report);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
