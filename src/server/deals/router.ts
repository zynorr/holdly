import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticateCreator } from '../auth/creatorAuth';
import { AppError } from '../errors';
import { createDealDraft, getDealByPublicId, listDealsForCreator, rotateBuyerToken } from './dealsService';
import { authorizeDealAccess } from './dealAccess';
import { issueBuyerToken } from './buyerToken';
import type { NewDealDraftInput } from '../../features/deals/money';

const publicDealIdSchema = z.object({
  publicId: z.string().min(1).max(64),
});

const createDealBodySchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(10).max(10_000),
    clientName: z.string().trim().min(2).max(200),
    clientEmail: z.string().trim().email().max(320),
    amountUsd: z.string().trim().min(1).max(32),
    deliveryDays: z.number().int().min(1).max(60),
  })
  .strict();

export interface DealsRouterDependencies {
  getDealByPublicId: typeof getDealByPublicId;
  createDealDraft: typeof createDealDraft;
  rotateBuyerToken: typeof rotateBuyerToken;
  listDealsForCreator: typeof listDealsForCreator;
  authenticateCreator: (req: Request) => Promise<string>;
}

const defaultDependencies: DealsRouterDependencies = {
  getDealByPublicId,
  createDealDraft,
  rotateBuyerToken,
  listDealsForCreator,
  authenticateCreator,
};

/** Express JSON does not serialize bigint fields. Keep the database's integer
 * money values lossless at the API boundary by returning them as strings. */
export function serializeJson<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, nested) => (typeof nested === 'bigint' ? nested.toString() : nested)),
  ) as unknown;
}

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(
      'VALIDATION_ERROR',
      `${label}: ${issue?.path.join('.') ?? ''} ${issue?.message ?? 'invalid'}`.trim(),
      400,
    );
  }
  return result.data;
}

/** The buyer token hash must never leave the server; the capability is shown once at creation. */
function publicDealJson<T extends { buyerTokenHash?: string | null }>(deal: T): Omit<T, 'buyerTokenHash'> {
  const copy: Partial<T> = { ...deal };
  delete copy.buyerTokenHash;
  return copy as Omit<T, 'buyerTokenHash'>;
}

export function createDealsRouter(dependencies: DealsRouterDependencies = defaultDependencies) {
  const router = Router();

  router.get('/public/deals/:publicId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = publicDealIdSchema.safeParse({ publicId: req.params.publicId });
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Invalid public deal id', 400);
      }

      const deal = await dependencies.getDealByPublicId(parsed.data.publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${parsed.data.publicId}`, 404);
      }
      await authorizeDealAccess(req, deal);

      res.json({ deal: serializeJson(publicDealJson(deal)) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/deals', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const creatorId = await dependencies.authenticateCreator(req);
      const deals = await dependencies.listDealsForCreator(creatorId);
      res.json({ deals: serializeJson(deals) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/deals', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const creatorId = await dependencies.authenticateCreator(req);
      const draft = parse(createDealBodySchema, req.body, 'body') as NewDealDraftInput;
      const created = await dependencies.createDealDraft(draft, creatorId);

      res.status(201).json({
        deal: serializeJson(publicDealJson(created.deal)),
        fees: created.fees,
        buyerToken: created.buyerToken,
        buyerTokenExpiresAt: created.buyerTokenExpiresAt.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/deals/:publicId/buyer-token', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const creatorId = await dependencies.authenticateCreator(req);
      const parsed = publicDealIdSchema.safeParse({ publicId: req.params.publicId });
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Invalid public deal id', 400);
      }
      const deal = await dependencies.getDealByPublicId(parsed.data.publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${parsed.data.publicId}`, 404);
      }
      if (deal.creatorId !== creatorId) {
        throw new AppError('FORBIDDEN', 'this deal belongs to a different creator', 403);
      }

      const issued = issueBuyerToken();
      const updated = await dependencies.rotateBuyerToken(parsed.data.publicId, issued.tokenHash, issued.expiresAt);
      res.json({
        buyerToken: issued.token,
        buyerTokenExpiresAt: issued.expiresAt.toISOString(),
        deal: serializeJson(publicDealJson(updated)),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
