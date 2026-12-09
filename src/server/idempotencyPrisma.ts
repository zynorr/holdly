import { Prisma } from '@prisma/client';
import { prisma } from './db/client';
import { AppError } from './errors';
import type { IdempotencyStore, IdempotentResponse } from './idempotency';

/** PostgreSQL-backed idempotency reservations for the API process. */
export const prismaIdempotencyStore: IdempotencyStore = {
  async begin(key, requestHash) {
    try {
      await prisma.idempotencyKey.create({ data: { key, requestHash, responseJson: Prisma.JsonNull } });
      return null;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
      const existing = await prisma.idempotencyKey.findUnique({ where: { key } });
      if (!existing) return null;
      if (existing.requestHash !== requestHash) {
        throw new AppError(
          'IDEMPOTENCY_CONFLICT',
          'Idempotency-Key was already used for a different request',
          409,
        );
      }
      const stored = existing.responseJson as IdempotentResponse | null;
      if (!stored) {
        throw new AppError(
          'IDEMPOTENCY_CONFLICT',
          'a request with this Idempotency-Key is already in progress',
          409,
        );
      }
      return stored;
    }
  },

  async complete(key, response) {
    await prisma.idempotencyKey.update({
      where: { key },
      data: { responseJson: response as unknown as Prisma.InputJsonValue },
    });
  },

  async release(key) {
    await prisma.idempotencyKey.deleteMany({ where: { key, responseJson: { equals: Prisma.JsonNull } } });
  },
};
