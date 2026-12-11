import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors';
import { env } from '../env';
import {
  createAuditLogger,
  requestAuditContext,
  type AuditLogger,
} from '../audit';
import { createRateLimiter, type RateLimiter } from '../rateLimit';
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
  hashPassword(password: string): Promise<string>;
  createUser(input: { email: string; passwordHash: string; displayName: string | null }): Promise<AuthUserRecord>;
  sessions: SessionService;
  ttlMs?: number;
  /** Defaults to a no-op logger so existing callers and tests keep working. */
  audit?: AuditLogger;
  /** Overridable for tests so limits do not leak between cases. */
  limiters?: {
    login?: RateLimiter;
    register?: RateLimiter;
    session?: RateLimiter;
  };
}

const DEFAULT_LIMITS = {
  login: { limit: 20, windowMs: 5 * 60_000 },
  register: { limit: 5, windowMs: 10 * 60_000 },
  session: { limit: 120, windowMs: 60_000 },
};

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
  // Registration stores lowercased emails; match that here so sign-in is not
  // case-sensitive.
  return { ...result.data, email: result.data.email.toLowerCase() };
}

const registerBody = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(80).optional(),
});

function parseRegistration(value: unknown) {
  const result = registerBody.safeParse(value);
  if (!result.success) {
    throw new AppError(
      'VALIDATION_ERROR',
      'a valid email, a password of at least 8 characters, and an optional display name up to 80 characters are required',
      400,
    );
  }
  // Emails are stored and compared case-insensitively.
  return { ...result.data, email: result.data.email.toLowerCase() };
}

export function createAuthRouter(dependencies: AuthRouterDependencies) {
  const router = Router();
  const ttlMs = dependencies.ttlMs ?? DEFAULT_SESSION_TTL_MS;
  const audit: AuditLogger = dependencies.audit ?? { record: () => {} };
  const loginLimiter = dependencies.limiters?.login ?? createRateLimiter(DEFAULT_LIMITS.login);
  const registerLimiter =
    dependencies.limiters?.register ?? createRateLimiter(DEFAULT_LIMITS.register);
  const sessionLimiter =
    dependencies.limiters?.session ?? createRateLimiter(DEFAULT_LIMITS.session);

  /** Per-IP throttle. Login also keys on the email so one IP cannot spray accounts. */
  function enforce(limiter: RateLimiter, req: Request, extra?: string) {
    const key = extra ? `${req.ip ?? 'unknown'}:${extra}` : (req.ip ?? 'unknown');
    if (!limiter.tryConsume(key)) {
      throw new AppError('RATE_LIMITED', 'too many attempts; wait a minute and try again', 429);
    }
  }

  router.post('/auth/register', async (req: Request, res: Response, next: NextFunction) => {
    try {
      enforce(registerLimiter, req);
      const body = parseRegistration(req.body);
      const existing = await dependencies.findUserByEmail(body.email);
      if (existing) {
        throw new AppError('EMAIL_TAKEN', 'an account with that email already exists', 409);
      }

      const passwordHash = await dependencies.hashPassword(body.password);
      const user = await dependencies.createUser({
        email: body.email,
        passwordHash,
        displayName: body.displayName ?? null,
      });

      // Sign the creator in immediately; a second trip through the login form is
      // friction with no security benefit.
      const session = await dependencies.sessions.issue(user.id);
      setSessionCookie(res, session.token, session.expiresAt);
      audit.record(requestAuditContext(req), {
        action: 'auth.register',
        entity: 'Creator',
        entityId: user.id,
      });
      res.status(201).json({
        creator: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
        expiresAt: session.expiresAt.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/auth/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = parseLogin(req.body);
      enforce(loginLimiter, req, body.email);
      const user = await dependencies.findUserByEmail(body.email);
      // Always run a scrypt verification so a missing account does not answer faster.
      const storedHash = user?.passwordHash ?? (await DUMMY_HASH_PROMISE);
      const passwordMatches = await dependencies.verifyPassword(body.password, storedHash);
      if (!user || !passwordMatches) {
        audit.record(requestAuditContext(req), {
          action: 'auth.login.failed',
          entity: 'Creator',
          metadata: { email: body.email },
        });
        throw new AppError('UNAUTHORIZED', 'invalid email or password', 401);
      }
      if (user.role !== 'CREATOR' && user.role !== 'ADMIN') {
        audit.record(requestAuditContext(req), {
          action: 'auth.login.forbidden',
          entity: 'Creator',
          entityId: user.id,
          metadata: { role: user.role },
        });
        throw new AppError('FORBIDDEN', 'this account cannot access the creator workspace', 403);
      }

      const session = await dependencies.sessions.issue(user.id);
      setSessionCookie(res, session.token, session.expiresAt);
      audit.record(requestAuditContext(req), {
        action: 'auth.login',
        entity: 'Creator',
        entityId: user.id,
      });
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
      enforce(sessionLimiter, req);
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
      if (token) {
        const user = await dependencies.sessions.resolve(token);
        if (user) {
          audit.record(requestAuditContext(req), {
            action: 'auth.logout',
            entity: 'Creator',
            entityId: user.id,
          });
        }
        await dependencies.sessions.revoke(token);
      }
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
