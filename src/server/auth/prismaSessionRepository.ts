import { prisma } from '../db/client';
import type { SessionRepository } from './sessions';

export const prismaSessionRepository: SessionRepository = {
  async create({ userId, tokenHash, expiresAt }) {
    await prisma.session.create({ data: { userId, tokenHash, expiresAt } });
  },

  async findActiveByTokenHash(tokenHash, now) {
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    return {
      session: {
        id: session.id,
        userId: session.userId,
        tokenHash: session.tokenHash,
        expiresAt: session.expiresAt,
        revokedAt: session.revokedAt,
      },
      user: {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        role: session.user.role,
      },
    };
  },

  async revokeByTokenHash(tokenHash, revokedAt) {
    await prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt },
    });
  },
};
