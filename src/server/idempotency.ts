import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
const KEY_PATTERN = /^[A-Za-z0-9:_-]{8,200}$/;

export interface IdempotentResponse {
  status: number;
  body: unknown;
}

export interface IdempotencyStore {
  /** Reserves the key. Returns null when acquired, or the stored response for a replay. */
  begin(key: string, requestHash: string): Promise<IdempotentResponse | null>;
  complete(key: string, response: IdempotentResponse): Promise<void>;
  release(key: string): Promise<void>;
}

export function hashIdempotentRequest(req: Request): string {
  const payload = JSON.stringify({ method: req.method, path: req.originalUrl, body: req.body ?? null });
  return createHash('sha256').update(payload).digest('hex');
}

/**
 * Replays the first JSON response for a repeated `Idempotency-Key` and rejects
 * the same key used with a different request. A reservation row prevents two
 * concurrent requests from executing the mutation twice.
 *
 * Only POST requests that carry the header are affected; responses without a
 * JSON body release the reservation so a later retry can proceed.
 */
export function idempotencyMiddleware(store: IdempotencyStore) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const key = req.header(IDEMPOTENCY_KEY_HEADER);
    if (!key) {
      next();
      return;
    }
    if (!KEY_PATTERN.test(key)) {
      next(new AppError('VALIDATION_ERROR', 'Idempotency-Key must be 8-200 characters [A-Za-z0-9:_-]', 400));
      return;
    }

    const requestHash = hashIdempotentRequest(req);
    try {
      const replay = await store.begin(key, requestHash);
      if (replay) {
        res.status(replay.status).json(replay.body);
        return;
      }
    } catch (error) {
      next(error);
      return;
    }

    let captured: IdempotentResponse | null = null;
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      captured = { status: res.statusCode, body };
      return originalJson(body);
    }) as Response['json'];

    res.on('finish', () => {
      if (captured && res.statusCode < 500) {
        void store.complete(key, captured).catch(() => undefined);
      } else {
        void store.release(key).catch(() => undefined);
      }
    });

    next();
  };
}
