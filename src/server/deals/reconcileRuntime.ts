import { parseFiberScript } from '../fiber/client';
import { defaultFiberGateway } from '../fiber/holdInvoice';
import { env } from '../env';
import { prismaVaultRepository } from './prismaVaultRepository';
import { reconcileOnce, type ReconcileOutcome } from './reconcileWorker';
import { createRuntimeVaultService } from './vaultRuntime';

/**
 * Shared runtime dependencies for the reconcile worker and the HTTP trigger.
 * Keeping them in one place ensures Render's cron endpoint and the local
 * worker observe Fiber the same way.
 */
export function runtimeReconcileDeps() {
  return {
    repo: prismaVaultRepository,
    service: createRuntimeVaultService(),
    fiberGateway: defaultFiberGateway,
    rusdTypeScript: env.FIBER_RUSD_TYPE_SCRIPT
      ? parseFiberScript(JSON.parse(env.FIBER_RUSD_TYPE_SCRIPT))
      : undefined,
  };
}

export async function runRuntimeReconcileOnce(limit = 50): Promise<ReconcileOutcome[]> {
  return reconcileOnce({ ...runtimeReconcileDeps(), limit });
}
