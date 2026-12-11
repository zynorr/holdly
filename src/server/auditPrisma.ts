import { prisma } from './db/client';
import type { AuditSink, AuditRecord } from './audit';

/** Prisma-backed audit sink used by the running API. */
export const prismaAuditSink: AuditSink = {
  async write(record: AuditRecord): Promise<void> {
    await prisma.auditEvent.create({
      data: {
        actorId: record.actorId ?? null,
        action: record.action,
        entity: record.entity,
        entityId: record.entityId ?? null,
        metadata: (record.metadata ?? undefined) as never,
        ip: record.ip ?? null,
        userAgent: record.userAgent ?? null,
      },
    });
  },
};
