import { createApp } from './http';
import { env } from './env';
import { logger } from './logger';
import { pathToFileURL } from 'node:url';

export async function start(): Promise<void> {
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'holdly-api listening');
  });
  return new Promise<void>((resolve) => {
    server.on('listening', () => resolve());
    server.on('error', (error: unknown) => {
      logger.error({ error }, 'holdly-api failed to start');
      resolve();
      server.close();
      throw error;
    });
  });
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1] as string).href;

if (isMain) {
  void start();
}
