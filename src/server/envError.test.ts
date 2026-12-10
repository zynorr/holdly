import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formatEnvError } from './envError';

describe('formatEnvError', () => {
  it('names every invalid variable and points at the fix', () => {
    const schema = z.object({
      DELIVERY_S3_ENDPOINT: z.string().min(1),
      DELIVERY_S3_BUCKET: z.string().min(1),
    });
    const result = schema.safeParse({});

    expect(result.success).toBe(false);
    if (result.success) return;

    const message = formatEnvError(result.error);

    expect(message).toContain('Invalid server configuration.');
    expect(message).toContain('- DELIVERY_S3_ENDPOINT:');
    expect(message).toContain('- DELIVERY_S3_BUCKET:');
    expect(message).toContain('npm run render:check');
  });

  it('keeps custom superRefine messages intact', () => {
    const schema = z.object({ DELIVERY_STORAGE_DRIVER: z.string() }).superRefine((value, context) => {
      if (value.DELIVERY_STORAGE_DRIVER === 's3') {
        context.addIssue({
          code: 'custom',
          path: ['DELIVERY_S3_BUCKET'],
          message: 'DELIVERY_S3_BUCKET is required when DELIVERY_STORAGE_DRIVER=s3',
        });
      }
    });
    const result = schema.safeParse({ DELIVERY_STORAGE_DRIVER: 's3' });

    expect(result.success).toBe(false);
    if (result.success) return;

    expect(formatEnvError(result.error)).toContain(
      '- DELIVERY_S3_BUCKET: DELIVERY_S3_BUCKET is required when DELIVERY_STORAGE_DRIVER=s3',
    );
  });
});
