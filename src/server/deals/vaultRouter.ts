import { timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../env';
import { AppError } from '../errors';
import { prismaVaultRepository } from './prismaVaultRepository';
import { createRuntimeVaultService } from './vaultRuntime';
import { toVaultProjection, type VaultService } from './vaultService';

const publicIdParam = z.object({ publicId: z.string().min(1).max(64) });

const paymentHoldBody = z.object({
  deliveryKeyCommitment: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

const deliveryBody = z.object({
  deliveryKey: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  manifest: z
    .unknown()
    .refine((value) => value !== undefined && value !== null, 'manifest is required'),
  note: z.string().trim().max(2000).optional(),
});

const payoutBody = z.object({ buyerInvoice: z.string().min(1).max(4096) });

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

/**
 * Operator-only guard. The token is compared in constant time. When the env
 * var is unset the routes are disabled rather than open.
 */
function assertOperator(req: Request): void {
  const expected = env.VAULT_OPERATOR_TOKEN;
  if (!expected) {
    throw new AppError(
      'FORBIDDEN',
      'operator actions are disabled: VAULT_OPERATOR_TOKEN is not configured',
      403,
    );
  }
  const provided = req.header('x-holdly-operator-token') ?? '';
  const given = Buffer.from(provided);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    throw new AppError('UNAUTHORIZED', 'operator token is missing or invalid', 401);
  }
}

type VaultHandler = (req: Request) => Promise<Record<string, unknown>>;

function route(handler: VaultHandler) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await handler(req));
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Vault routes. They are wired to the service layer but the UI still renders
 * mock fixtures; no browser call reaches these routes yet. Testnet prototype:
 * only payment-hold, bond-hold, and delivery are unauthenticated creator/buyer
 * actions. Release, refund, seizure, and payout require the operator token.
 */
export function createVaultRouter() {
  const router = Router();
  let cached: VaultService | null = null;
  const service = (): VaultService => {
    cached ??= createRuntimeVaultService();
    return cached;
  };

  router.get(
    '/deals/:publicId/vault',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await prismaVaultRepository.getDealByPublicId(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      return { vault: toVaultProjection(deal) };
    }),
  );

  router.get(
    '/deals/:publicId/vault/delivery-key',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { publicId } = parse(publicIdParam, req.params, 'publicId');
        const projection = await service().revealDeliveryKey(publicId);
        res.setHeader('Cache-Control', 'no-store');
        res.json(projection);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/deals/:publicId/vault/payment-hold',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const body = parse(paymentHoldBody, req.body, 'body');
      return { vault: await service().issuePaymentHold(publicId, body) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/bond-hold',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      return { vault: await service().requestBondHold(publicId) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/delivery',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const body = parse(deliveryBody, req.body, 'body');
      return { vault: await service().submitDelivery(publicId, body) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/release',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      return { vault: await service().release(publicId) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/refund',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      return { vault: await service().refund(publicId) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/seize',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      return { vault: await service().seizeBond(publicId) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/bond-payout',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const body = parse(payoutBody, req.body, 'body');
      return { vault: await service().payBondToBuyer(publicId, body.buyerInvoice) };
    }),
  );

  return router;
}
