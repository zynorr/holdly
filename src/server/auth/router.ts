import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors';
import { env } from '../env';
import { clearSessionCookie, sessionCookieFromRequest, setSessionCookie } from './cookies';
import { hashPassword, verifyPassword } from './password';
import { DEFAULT_SESSION_TTL_MS, type SessionService } from './sessions';

export interface AuthUserRecord {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
  passwordHash: string;
}

export interface AuthRouterDependencies {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  verifyPassword(password: string, storedHash: string): Promise<boolean>;
  sessions: SessionService;
  ttlMs?: number;
}

const loginBody = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(200),
});

/** A valid scrypt hash of a throwaway value; used to equalize failed-login timing. */
const DUMMY_HASH_PROMISE = hashPassword('holdly-invalid-password-placeholder');

function parseLogin(value: unknown) {
  const result = loginBody.safeParse(value);
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', 'email and a password of at least 8 characters are required', 400);
  }
  return result.data;
}

export function createAuthRouter(dependencies: AuthRouterDependencies) {
  const router = Router();
  const ttlMs = dependencies.ttlMs ?? DEFAULT_SESSION_TTL_MS;

  router.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parseLogin(req.body);
      const user = await dependencies.findUserByEmail(body.email);
      // Always run a scrypt verification so a missing account does not answer faster.
      const storedHash = user?.passwordHash ?? (await DUMMY_HASH_PROMISE);
      const passwordMatches = await dependencies.verifyPassword(body.password, storedHash);
      if (!user || !passwordMatches) {
        throw new AppError('UNAUTHORIZED', 'invalid email or password', 401);
      }
      if (user.role !== 'CREATOR' && user.role !== 'ADMIN') {
        throw new AppError('FORBIDDEN', 'this account cannot access the creator workspace', 403);
      }

      const session = await dependencies.sessions.issue(user.id);
      setSessionCookie(res, session.token, session.expiresAt);
      res.json({
        creator: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
        expiresAt: session.expiresAt.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/auth/session', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = sessionCookieFromRequest(req);
      const user = token ? await dependencies.sessions.resolve(token) : null;
      if (!user) {
        throw new AppError('UNAUTHORIZED', 'no active creator session', 401);
      }
      res.json({ creator: user });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/logout', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = sessionCookieFromRequest(req);
      if (token) await dependencies.sessions.revoke(token);
      clearSessionCookie(res);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}

/** Session TTL is configurable for testnet runs; the default is seven days. */
export function sessionTtlMsFromEnv(): number {
  const hours = env.SESSION_TTL_HOURS;
  return hours * 60 * 60 * 1_000;
}
