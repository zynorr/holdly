import { pathToFileURL } from 'node:url';
import { prismaVaultRepository } from '../deals/prismaVaultRepository';
import { runReconcileLoop } from '../deals/reconcileWorker';
import { createRuntimeVaultService } from '../deals/vaultRuntime';
import { preimageEncryptionConfigFromEnv } from '../fiber/holdInvoice';
import { logger } from '../logger';

const DEFAULT_INTERVAL_MS = 30_000;
const MIN_INTERVAL_MS = 1_000;

async function main(): Promise<void> {
  const rawInterval = Number(process.env.RECONCILE_INTERVAL_MS ?? DEFAULT_INTERVAL_MS);
  if (!Number.isSafeInteger(rawInterval) || rawInterval < MIN_INTERVAL_MS) {
    throw new Error(`RECONCILE_INTERVAL_MS must be an integer >= ${MIN_INTERVAL_MS}`);
  }

  // Fail fast if the preimage key is missing; the worker will need it whenever
  // a settle/cancel path runs.
  preimageEncryptionConfigFromEnv();
  const service = createRuntimeVaultService();

  logger.info({ intervalMs: rawInterval }, 'holdly reconcile worker started');
  await runReconcileLoop({
    repo: prismaVaultRepository,
    service,
    intervalMs: rawInterval,
    logger,
  });
}

const isMain =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1] as string).href;

if (isMain) {
  main().catch((error) => {
    logger.error({ error }, 'reconcile worker crashed');
    process.exitCode = 1;
  });
}
