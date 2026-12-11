import { describe, expect, it } from 'vitest';
import { createAuditLogger, requestAuditContext, type AuditRecord } from './audit';

function collector() {
  const records: AuditRecord[] = [];
  return {
    records,
    sink: {
      async write(record: AuditRecord) {
        records.push(record);
      },
    },
  };
}

const context = { ip: '203.0.113.9', userAgent: 'vitest-agent' };

describe('audit logger', () => {
  it('writes the action with request context attached', async () => {
    const { records, sink } = collector();
    const audit = createAuditLogger({ sink });

    audit.record(context, { action: 'deal.release', entity: 'Deal', entityId: 'ABC123' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      action: 'deal.release',
      entity: 'Deal',
      entityId: 'ABC123',
      ip: '203.0.113.9',
      userAgent: 'vitest-agent',
    });
  });

  it('never throws or rejects when the sink fails', async () => {
    const warnings: unknown[] = [];
    const audit = createAuditLogger({
      sink: {
        async write() {
          throw new Error('database is down');
        },
      },
      logger: { warn: (payload: unknown) => warnings.push(payload) } as never,
    });

    expect(() =>
      audit.record(context, { action: 'auth.login', entity: 'Creator' }),
    ).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warnings).toHaveLength(1);
  });

  it('trims an oversized user agent and keeps a missing IP null', () => {
    const parsed = requestAuditContext({
      ip: undefined,
      header: () => 'x'.repeat(500),
    });
    expect(parsed.ip).toBeNull();
    expect(parsed.userAgent).toHaveLength(300);
  });
});
