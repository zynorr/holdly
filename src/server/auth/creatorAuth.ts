import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { env } from '../env';
import { AppError } from '../errors';
import { sessionCookieFromRequest } from './cookies';
import { prismaSessionRepository } from './prismaSessionRepository';
import { createSessionService } from './sessions';

export interface CreatorAuthConfig {
  token?: string;
  creatorId?: string;
  /** Resolves a browser session token to a creator id. Injectable for tests. */
  resolveSession?: (token: string) => Promise<string | null>;
}

async function defaultResolveSession(token: string): Promise<string | null> {
  const session = await createSessionService({ repo: prismaSessionRepository }).resolve(token);
  return session?.id ?? null;
}

/**
 * Authenticates creator actions with either:
 *   1. an httpOnly browser session cookie (primary UI path), or
 *   2. the testnet bearer token used by automation scripts.
 *
 * Browser sessions are checked first so a stale cookie never blocks a valid
 * bearer client. The bearer fallback stays server-side only.
 */
export async function authenticateCreator(
  req: Request,
  config: CreatorAuthConfig = {
    token: env.CREATOR_API_TOKEN,
    creatorId: env.CREATOR_API_USER_ID,
  },
): Promise<string> {
  const sessionToken = sessionCookieFromRequest(req);
  if (sessionToken) {
    const sessionCreatorId = await (config.resolveSession ?? defaultResolveSession)(sessionToken);
    if (sessionCreatorId) return sessionCreatorId;
  }

  const authorization = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/.exec(authorization);

  if (!match?.[1]) {
    if (sessionToken) {
      throw new AppError('UNAUTHORIZED', 'creator session expired; sign in again', 401);
    }
    throw new AppError(
      'UNAUTHORIZED',
      'a creator session cookie or Authorization Bearer token is required',
      401,
    );
  }

  if (!config.token || !config.creatorId) {
    throw new AppError(
      'FORBIDDEN',
      'creator API authentication is disabled: CREATOR_API_TOKEN and CREATOR_API_USER_ID are required',
      403,
    );
  }

  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(config.token);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new AppError('UNAUTHORIZED', 'creator API token is invalid', 401);
  }

  return config.creatorId;
}
