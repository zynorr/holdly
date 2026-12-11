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
import { createAuditLogger, type AuditLogger } from './audit';
import { prismaAuditSink } from './auditPrisma';
import { idempotencyMiddleware } from './idempotency';
import { prismaIdempotencyStore } from './idempotencyPrisma';
import { prisma } from './db/client';
import { prismaSessionRepository } from './auth/prismaSessionRepository';
import { createSessionService } from './auth/sessions';
import { hashPassword, verifyPassword } from './auth/password';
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
  const requestId = req.id;
  const parserError = err as { type?: string };

  // A malformed JSON body is a client mistake, not a server fault.
  if (!isAppError && parserError.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'request body is not valid JSON', requestId },
    });
    return;
  }
  if (!isAppError && parserError.type === 'entity.too.large') {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'request body is too large', requestId },
    });
    return;
  }

  const status = isAppError ? err.status : 500;
  const code = isAppError ? err.code : 'INTERNAL';
  const message = isAppError ? err.message : 'Internal server error';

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
  /** Injectable for tests; defaults to the Prisma-backed audit sink. */
  audit?: AuditLogger;
}

export function createApp(dependencies: CreateAppDependencies = {}) {
  const app = express();
  // Behind the Cloudflare Pages proxy and Tailscale Funnel, req.ip is the proxy
  // address unless Express trusts the forwarded headers. Rate limits and audit
  // rows key on req.ip, so this must be set for them to mean anything.
  app.set('trust proxy', true);
  const runtimeAudit = dependencies.audit ?? createAuditLogger({ sink: prismaAuditSink });

  // Assign the request id before body parsing so even a malformed body can be
  // correlated in logs and echoed back to the client.
  app.use((req: Request, res: Response, next: NextFunction) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });

  // Delivery requests carry bounded base64 ciphertext. Keep the limit aligned
  // with the vault router's 10 MiB encrypted artifact cap plus JSON overhead.
  app.use(express.json({ limit: '15mb' }));

  // Replays a completed mutation for a repeated Idempotency-Key and blocks a
  // concurrent duplicate while the first request is still running.
  app.use(idempotencyMiddleware(prismaIdempotencyStore));

  app.get('/api/health', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dbOk = await checkDbConnection();
      const fiber = env.FIBER_MODE === 'simulated' ? { status: 'ok' as const } : await checkFiberHealth();
      const fiberStatus = env.FIBER_MODE === 'simulated' ? 'simulated' : fiber.status;
      const status = dbOk && (fiberStatus === 'ok' || fiberStatus === 'simulated') ? 'ok' : 'degraded';

      res.json({
        status,
        service: 'holdly-api',
        fiberMode: env.FIBER_MODE,
        checks: {
          app: true,
          db: dbOk,
          fiber: fiberStatus,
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
      hashPassword,
      createUser: async ({ email, passwordHash, displayName }) => {
        try {
          return await prisma.user.create({
            data: { email, passwordHash, displayName, role: 'CREATOR' },
            select: { id: true, email: true, displayName: true, role: true, passwordHash: true },
          });
        } catch (error) {
          // A concurrent registration can win the unique constraint after the
          // pre-check; surface the same conflict instead of a 500.
          if ((error as { code?: string }).code === 'P2002') {
            throw new AppError('EMAIL_TAKEN', 'an account with that email already exists', 409);
          }
          throw error;
        }
      },
      sessions: createSessionService({ repo: prismaSessionRepository, ttlMs: sessionTtlMsFromEnv() }),
      audit: runtimeAudit,
    }),
  );
  app.use('/api', createDealsRouter());
  app.use('/api', createVaultRouter({ audit: runtimeAudit }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
