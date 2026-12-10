import express from 'express';
import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { checkDbConnection } from './db/client';
import { checkFiberHealth } from './fiber/client';
import { AppError } from './errors';
import { createDealsRouter } from './deals/router';
import { createVaultRouter } from './deals/vaultRouter';
import { createReadinessRouter, type ReadinessReport } from './readiness';
import { createAuthRouter, sessionTtlMsFromEnv } from './auth/router';
import { idempotencyMiddleware } from './idempotency';
import { prismaIdempotencyStore } from './idempotencyPrisma';
import { prisma } from './db/client';
import { prismaSessionRepository } from './auth/prismaSessionRepository';
import { createSessionService } from './auth/sessions';
import { verifyPassword } from './auth/password';
import { env } from './env';
import { runRuntimeReconcileOnce } from './deals/reconcileRuntime';
import type { ReconcileOutcome } from './deals/reconcileWorker';

declare module 'express-serve-static-core' {
  interface Request {
    id: string;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `No route for ${req.method} ${req.path}`,
      requestId: req.id,
    },
  });
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const isAppError = err instanceof AppError;
  const status = isAppError ? err.status : 500;
  const code = isAppError ? err.code : 'INTERNAL';
  const message = isAppError ? err.message : 'Internal server error';
  const requestId = req.id;

  if (status >= 500) {
    // The client always receives a generic message; the real cause stays in the
    // server log so a hosting platform's log viewer is enough to diagnose it.
    const detail = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error(
      JSON.stringify({ level: 'error', requestId, method: req.method, path: req.path, code, detail, stack }),
    );
  }

  res.status(status).json({ error: { code, message, requestId } });
};

export interface CreateAppDependencies {
  readiness?: () => Promise<ReadinessReport>;
  /** Injectable for tests; defaults to the real reconcile pass. */
  reconcile?: () => Promise<ReconcileOutcome[]>;
  /** Injectable for tests; defaults to RECONCILE_TRIGGER_TOKEN. */
  reconcileToken?: string;
}

export function createApp(dependencies: CreateAppDependencies = {}) {
  const app = express();

  // Delivery requests carry bounded base64 ciphertext. Keep the limit aligned
  // with the vault router's 10 MiB encrypted artifact cap plus JSON overhead.
  app.use(express.json({ limit: '15mb' }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });

  // Replays a completed mutation for a repeated Idempotency-Key and blocks a
  // concurrent duplicate while the first request is still running.
  app.use(idempotencyMiddleware(prismaIdempotencyStore));

  app.get('/api/health', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const [dbOk, fiber] = await Promise.all([checkDbConnection(), checkFiberHealth()]);
      const status = dbOk && fiber.status === 'ok' ? 'ok' : 'degraded';

      res.json({
        status,
        service: 'holdly-api',
        checks: {
          app: true,
          db: dbOk,
          fiber: fiber.status,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/internal/reconcile', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const expected = dependencies.reconcileToken ?? env.RECONCILE_TRIGGER_TOKEN;
      if (!expected) {
        throw new AppError('FORBIDDEN', 'reconcile trigger is disabled: RECONCILE_TRIGGER_TOKEN is not configured', 403);
      }
      const provided = req.header('x-holdly-reconcile-token') ?? '';
      if (
        provided.length !== expected.length ||
        !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
      ) {
        throw new AppError('UNAUTHORIZED', 'reconcile trigger token is missing or invalid', 401);
      }

      const outcomes = await (dependencies.reconcile ?? (() => runRuntimeReconcileOnce()))();
      res.json({
        ok: true,
        executed: outcomes.filter((outcome) => outcome.executed).length,
        outcomes,
      });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', createReadinessRouter(dependencies.readiness));
  app.use(
    '/api',
    createAuthRouter({
      findUserByEmail: (email) =>
        prisma.user.findUnique({ where: { email }, select: { id: true, email: true, displayName: true, role: true, passwordHash: true } }),
      verifyPassword,
      sessions: createSessionService({ repo: prismaSessionRepository, ttlMs: sessionTtlMsFromEnv() }),
    }),
  );
  app.use('/api', createDealsRouter());
  app.use('/api', createVaultRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
