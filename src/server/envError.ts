import type { ZodError } from 'zod';

/**
 * Turns a Zod validation failure into a short, actionable startup message.
 * The raw ZodError dump buries the variable names in a stack trace, which is a
 * bad experience on a hosting platform's log viewer.
 */
export function formatEnvError(error: ZodError): string {
  const issues = error.issues.map((issue) => {
    const name = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `  - ${name}: ${issue.message}`;
  });

  return [
    'Invalid server configuration.',
    ...issues,
    '',
    'Fix: set the missing variables in your environment.',
    '  Render: Service -> Environment. Local: .env',
    '  Validate the Render template with `npm run render:check`.',
  ].join('\n');
}
