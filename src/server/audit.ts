import type { Logger } from 'pino';

/**
 * Append-only audit trail for sensitive actions.
 *
 * Writes are fire-and-forget: a failing audit sink must never fail the request
 * that triggered it, because the money movement has already happened. Failures
 * are logged instead so the gap is visible.
 *
 * Never put secrets, preimages, buyer capabilities, or session tokens in
 * `metadata`; ids and state names only.
 */
export interface AuditRecord {
  action: string;
  entity: string;
  entityId?: string | null;
  actorId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AuditSink {
  write(record: AuditRecord): Promise<void>;
}

export interface AuditRequestContext {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AuditLogger {
  record(context: AuditRequestContext, record: Omit<AuditRecord, 'ip' | 'userAgent'>): void;
}

export function requestAuditContext(req: {
  ip?: string | null;
  header(name: string): string | undefined;
}): AuditRequestContext {
  const userAgent = req.header('user-agent');
  return {
    ip: req.ip ?? null,
    userAgent: userAgent ? userAgent.slice(0, 300) : null,
  };
}

export function createAuditLogger(options: {
  sink: AuditSink;
  logger?: Pick<Logger, 'warn'>;
}): AuditLogger {
  return {
    record(context, record) {
      void options.sink
        .write({ ...record, ip: context.ip ?? null, userAgent: context.userAgent ?? null })
        .catch((error: unknown) => {
          options.logger?.warn(
            { err: error instanceof Error ? error.message : String(error), action: record.action },
            'audit write failed',
          );
        });
    },
  };
}
