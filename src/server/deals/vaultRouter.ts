import { timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticateCreator } from '../auth/creatorAuth';
import { env } from '../env';
import { AppError } from '../errors';
import { prismaVaultRepository } from './prismaVaultRepository';
import { createRuntimeVaultService } from './vaultRuntime';
import { toVaultProjection, type VaultService } from './vaultService';
import { authorizeDealAccess } from './dealAccess';
import { assertBuyerCapability } from './dealAccess';
import { createRuntimeHostedPayment } from './hostedPaymentRuntime';
import type { HostedPaymentResult } from './hostedPayment';
import { createRateLimiter } from '../rateLimit';
import { requestAuditContext, type AuditLogger } from '../audit';

const publicIdParam = z.object({ publicId: z.string().min(1).max(64) });

const hostedPayLimiter = createRateLimiter({
  limit: env.HOSTED_PAY_RATE_LIMIT_PER_MINUTE,
  windowMs: 60_000,
});

const paymentHoldBody = z.object({
  deliveryKeyCommitment: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

const deliveryBody = z.object({
  deliveryKey: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  manifest: z
    .unknown()
    .refine((value) => value !== undefined && value !== null, 'manifest is required'),
  note: z.string().trim().max(2000).optional(),
  ciphertextBase64: z.string().max(14_000_000).optional(),
});

const payoutBody = z.object({ buyerInvoice: z.string().min(1).max(4096) });

const hostedPayBody = z.object({
  role: z.enum(['PAYMENT', 'BOND']),
  // Require an explicit acknowledgement so a stray POST cannot move funds.
  confirm: z.literal(true),
});

const disputeBody = z.object({
  reason: z.string().trim().min(10).max(2_000).optional(),
  /** Free-text references or links; files are not uploaded. */
  evidence: z.string().trim().max(2_000).optional(),
});

const resolveDisputeBody = z.object({
  resolution: z.enum(['release', 'refund']),
  note: z.string().trim().max(2_000).optional(),
});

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

export interface VaultRouterDependencies {
  /** Defaults to the real session/bearer check; tests inject a stub. */
  authenticateCreator?: typeof authenticateCreator;
  /** Injectable seams for route tests; production uses the runtime defaults. */
  getDealByPublicId?: typeof prismaVaultRepository.getDealByPublicId;
  createService?: () => VaultService;
  hostedPayment?: (input: {
    publicId: string;
    role: 'PAYMENT' | 'BOND';
  }) => Promise<HostedPaymentResult>;
  /** Injectable for tests; defaults to env.HOSTED_PAY_ENABLED. */
  hostedPayEnabled?: boolean;
  /** Injectable for tests; defaults to the Prisma repository. */
  listOpenDisputes?: typeof prismaVaultRepository.listOpenDisputes;
  /** Defaults to a no-op logger so existing callers and tests keep working. */
  audit?: AuditLogger;
}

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
 * Vault routes. Testnet prototype:
 * payment-hold remains a buyer/deal-capability action; bond-hold is issued by the
 * reconcile worker; delivery requires the configured creator Bearer token.
 * Release, refund, seizure, and payout require the operator token.
 */
export function createVaultRouter(
  dependencies: VaultRouterDependencies = { authenticateCreator },
) {
  const router = Router();
  const audit: AuditLogger = dependencies.audit ?? { record: () => {} };
  const creatorAuth = dependencies.authenticateCreator ?? authenticateCreator;
  let cached: VaultService | null = null;
  const getDeal = dependencies.getDealByPublicId ?? prismaVaultRepository.getDealByPublicId;
  const service = (): VaultService => {
    if (dependencies.createService) return dependencies.createService();
    cached ??= createRuntimeVaultService();
    return cached;
  };

  router.get(
    '/deals/:publicId/vault',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      await authorizeDealAccess(req, deal);
      return { vault: toVaultProjection(deal) };
    }),
  );

  router.get(
    '/deals/:publicId/vault/delivery-key',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { publicId } = parse(publicIdParam, req.params, 'publicId');
        const deal = await getDeal(publicId);
        if (!deal) {
          throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
        }
        await authorizeDealAccess(req, deal);
        const projection = await service().revealDeliveryKey(publicId);
        res.setHeader('Cache-Control', 'no-store');
        res.json(projection);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/deals/:publicId/vault/delivery-artifact',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const { publicId } = parse(publicIdParam, req.params, 'publicId');
        const deal = await getDeal(publicId);
        if (!deal) {
          throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
        }
        await authorizeDealAccess(req, deal);
        const artifact = await service().getDeliveryArtifact(publicId);
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Content-Type', artifact.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${artifact.fileName.replace(/"/g, '')}"`);
        res.send(artifact.bytes);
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
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      const creatorId = await creatorAuth(req);
      if (deal.creatorId !== creatorId) {
        throw new AppError('FORBIDDEN', 'this deal belongs to a different creator', 403);
      }
      return { vault: await service().issuePaymentHold(publicId, body) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/bond-hold',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      const creatorId = await creatorAuth(req);
      if (deal.creatorId !== creatorId) {
        throw new AppError('FORBIDDEN', 'this deal belongs to a different creator', 403);
      }
      return { vault: await service().requestBondHold(publicId) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/delivery',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      const creatorId = await creatorAuth(req);
      if (deal.creatorId !== creatorId) {
        throw new AppError('FORBIDDEN', 'this deal belongs to a different creator', 403);
      }
      const body = parse(deliveryBody, req.body, 'body');
      return { vault: await service().submitDelivery(publicId, body) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/pay',
    route(async (req) => {
      if (!(dependencies.hostedPayEnabled ?? env.HOSTED_PAY_ENABLED)) {
        throw new AppError(
          'FORBIDDEN',
          'hosted payments are disabled: set HOSTED_PAY_ENABLED=true to allow them',
          403,
        );
      }
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const body = parse(hostedPayBody, req.body, 'body');
      const requester = req.ip ?? 'unknown';
      if (!hostedPayLimiter.tryConsume(`${publicId}:${requester}`)) {
        throw new AppError(
          'RATE_LIMITED',
          'too many hosted payment attempts for this deal; wait a minute',
          429,
        );
      }
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }

      // The buyer pays the deal invoice with the capability link. The bond is the
      // creator's own stake, so only the owning creator may fund it.
      if (body.role === 'PAYMENT') {
        assertBuyerCapability(req, deal);
      } else {
        const creatorId = await creatorAuth(req);
        if (deal.creatorId !== creatorId) {
          throw new AppError('FORBIDDEN', 'only the owning creator can fund the bond', 403);
        }
      }

      const hostedPayment = dependencies.hostedPayment ?? createRuntimeHostedPayment();
      const payment = await hostedPayment({ publicId, role: body.role });
      const updated = (await getDeal(publicId)) ?? deal;
      return { payment, vault: toVaultProjection(updated) };
    }),
  );

  router.post(
    '/deals/:publicId/vault/approve',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      assertBuyerCapability(req, deal);
      const vault = await service().release(publicId);
      audit.record(requestAuditContext(req), {
        action: 'deal.release',
        entity: 'Deal',
        entityId: publicId,
        metadata: { status: vault.status, actor: 'buyer' },
      });
      return { vault };
    }),
  );

  router.post(
    '/deals/:publicId/vault/dispute',
    route(async (req) => {
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const deal = await getDeal(publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
      }
      assertBuyerCapability(req, deal);
      const body = parse(disputeBody, req.body, 'body');
      const vault = await service().openDispute(publicId, {
        reason: body.reason ?? null,
        evidence: body.evidence ?? null,
      });
      audit.record(requestAuditContext(req), {
        action: 'deal.dispute.open',
        entity: 'Deal',
        entityId: publicId,
        metadata: { status: vault.status },
      });
      return { vault };
    }),
  );

  router.post(
    '/deals/:publicId/vault/dispute/resolve',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const body = parse(resolveDisputeBody, req.body, 'body');
      const vault = await service().resolveDispute(publicId, {
        resolution: body.resolution,
        note: body.note ?? null,
        operator: 'operator',
      });
      audit.record(requestAuditContext(req), {
        action: 'deal.dispute.resolve',
        entity: 'Deal',
        entityId: publicId,
        metadata: { resolution: body.resolution, status: vault.status },
      });
      return { vault };
    }),
  );

  router.get(
    '/operator/disputes',
    route(async (req) => {
      assertOperator(req);
      const list = dependencies.listOpenDisputes ?? prismaVaultRepository.listOpenDisputes;
      return { disputes: await list(50) };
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
      const vault = await service().refund(publicId);
      audit.record(requestAuditContext(req), {
        action: 'deal.refund',
        entity: 'Deal',
        entityId: publicId,
        metadata: { status: vault.status },
      });
      return { vault };
    }),
  );

  router.post(
    '/deals/:publicId/vault/seize',
    route(async (req) => {
      assertOperator(req);
      const { publicId } = parse(publicIdParam, req.params, 'publicId');
      const vault = await service().seizeBond(publicId);
      audit.record(requestAuditContext(req), {
        action: 'deal.bond.seize',
        entity: 'Deal',
        entityId: publicId,
        metadata: { status: vault.status, bondStatus: vault.bondStatus },
      });
      return { vault };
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
