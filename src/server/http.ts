import express from 'express';
import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { checkDbConnection } from './db/client';
import { checkFiberHealth } from './fiber/client';
import { AppError } from './errors';
import { createDealsRouter } from './deals/router';
import { createVaultRouter } from './deals/vaultRouter';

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
    console.error(JSON.stringify({ level: 'error', requestId, method: req.method, path: req.path, code, message }));
  }

  res.status(status).json({ error: { code, message, requestId } });
};

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '64kb' }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });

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

  app.use('/api', createDealsRouter());
  app.use('/api', createVaultRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
