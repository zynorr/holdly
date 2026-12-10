import { setTimeout as delay } from 'node:timers/promises';
import { logger as defaultLogger } from '../logger';
import {
  findTlcExpiryAt,
  invoiceAssetKind,
  toAppInvoiceState,
  type FiberChannel,
  type FiberScript,
} from '../fiber/client';
import type { FiberGateway } from '../fiber/holdInvoice';
import { computeHoldPolicy } from './holdPolicy';
import { decideReconcileAction, type ReconcileInput, type ReconcileResult } from './reconcile';
import type {
  VaultDealRecord,
  VaultInvoiceRecord,
  VaultRepository,
  VaultService,
} from './vaultService';

export interface ReconcileWorkerLogger {
  info(fields: Record<string, unknown>, message: string): void;
  error(fields: Record<string, unknown>, message: string): void;
}

export interface ReconcileWorkerDeps {
  repo: VaultRepository;
  service: VaultService;
  /** When provided, each pass refreshes persisted invoice/TLC observations from Fiber. */
  fiberGateway?: FiberGateway;
  rusdTypeScript?: FiberScript;
  now?: () => Date;
  limit?: number;
  logger?: ReconcileWorkerLogger;
}

export interface ReconcileOutcome {
  publicId: string;
  decision: ReconcileResult;
  executed: boolean;
  note?: string;
}

/**
 * Pulls the authoritative Fiber state before applying a reconcile decision.
 * Invoice status comes from `get_invoice`; held-TLC expiry comes from
 * `list_channels.pending_tlcs`. The persisted repository remains the durable
 * snapshot used by the decision layer, but it is never trusted as the live
 * source of truth when a gateway is configured.
 */
export async function refreshDealFromFiber(
  deal: VaultDealRecord,
  repo: VaultRepository,
  gateway: FiberGateway,
  now: Date,
  channels?: readonly FiberChannel[],
  rusdTypeScript?: FiberScript,
): Promise<VaultDealRecord> {
  const observedChannels = channels ?? (await gateway.listChannels());
  const refreshedInvoices: VaultInvoiceRecord[] = [];

  for (const invoice of deal.invoices) {
    const remote = await gateway.getInvoice(invoice.paymentHash);
    const state = toAppInvoiceState(remote.status);
    const expectedAsset = deal.settlementAsset === 'CKB' ? 'CKB' : 'UDT';
    if (expectedAsset === 'UDT' && !rusdTypeScript) {
      throw new Error('RUSD reconciliation requires FIBER_RUSD_TYPE_SCRIPT');
    }
    const remoteAsset = invoiceAssetKind(remote.invoice);
    if (remoteAsset !== 'UNKNOWN' && remoteAsset !== expectedAsset) {
      throw new Error(
        `Fiber invoice asset mismatch for ${invoice.paymentHash}: expected ${expectedAsset}, observed ${remoteAsset}`,
      );
    }
    const tlcExpiryAt = state === 'RECEIVED'
      ? findTlcExpiryAt(observedChannels, invoice.paymentHash, expectedAsset, rusdTypeScript)
      : null;
    const receivedAt = state === 'RECEIVED' ? invoice.receivedAt ?? now : invoice.receivedAt;
    const changed =
      invoice.state !== state ||
      invoice.receivedAt?.getTime() !== receivedAt?.getTime() ||
      invoice.tlcExpiryAt?.getTime() !== tlcExpiryAt?.getTime();

    if (changed) {
      await repo.updateInvoice(invoice.paymentHash, {
        state,
        receivedAt,
        tlcExpiryAt,
      });
    }

    refreshedInvoices.push({ ...invoice, state, receivedAt, tlcExpiryAt });
  }

  return { ...deal, invoices: refreshedInvoices };
}

/**
 * Builds the pure reconcile input from a persisted deal. Returns null when no
 * payment invoice exists yet (nothing to reconcile).
 */
export function buildReconcileInput(deal: VaultDealRecord, now: Date): ReconcileInput | null {
  const payment = deal.invoices.find((invoice) => invoice.role === 'PAYMENT');
  if (!payment) return null;
  const bond = deal.invoices.find((invoice) => invoice.role === 'BOND') ?? null;

  const policy = computeHoldPolicy({
    deliverableDeadlineAt: deal.deadlineAt,
    reviewWindowHours: deal.reviewWindowHours,
    bufferHours: 1,
    finalExpiryDeltaMs: payment.finalExpiryDeltaMs,
    tlcExpiryAt: payment.tlcExpiryAt,
    now,
  });

  return {
    dealState: deal.status,
    invoiceState: payment.state,
    invoiceExpiresAt: payment.expiresAt,
    holdDeadlineAt: payment.holdDeadlineAt,
    tlcExpiryAt: payment.tlcExpiryAt,
    requiredHoldAt: policy.requiredHoldAt,
    now,
    bondRequired: deal.bondBps > 0 && deal.bondAmountMinor > 0n,
    bondInvoiceState: bond?.state ?? null,
    bondFundingDeadlineAt: deal.bondFundingDeadlineAt,
    bondTlcExpiryAt: bond?.tlcExpiryAt ?? null,
    deliveryDeadlineAt: deal.deadlineAt,
    deliveryExists: deal.deliverySubmitted,
    deliveredAt: deal.delivery?.deliveredAt ?? null,
    reviewWindowHours: deal.reviewWindowHours,
  };
}

async function executeDecision(
  deal: VaultDealRecord,
  decision: ReconcileResult,
  deps: ReconcileWorkerDeps,
): Promise<{ executed: boolean; note?: string }> {
  const { repo, service } = deps;
  const log = (type: string, data: Record<string, unknown>): Promise<void> =>
    repo.appendEvent({ dealId: deal.id, type, actor: 'system:reconcile', data });

  switch (decision.action) {
    case 'NOOP':
      return { executed: false };

    case 'ADMIN_ALERT':
      await log('ADMIN_ALERT', { bondAction: decision.bondAction ?? null });
      return { executed: false, note: 'admin alert recorded; no state change' };

    case 'EXPIRED':
      await repo.updateDeal(deal.id, { status: 'EXPIRED' });
      await log('RECONCILE_EXPIRED', {});
      return { executed: true };

    case 'AWAITING_BOND':
      await service.requestBondHold(deal.publicId);
      return { executed: true, note: 'bond hold invoice issued' };

    case 'FUNDS_LOCKED': {
      const bond = deal.invoices.find((invoice) => invoice.role === 'BOND');
      await repo.updateDeal(deal.id, {
        status: 'FUNDS_LOCKED',
        ...(bond?.state === 'RECEIVED' ? { bondStatus: 'FUNDED' as const } : {}),
      });
      await log('BOTH_HOLDS_LOCKED', { bondHeld: bond?.state === 'RECEIVED' });
      return { executed: true };
    }

    case 'RELEASED':
      if (decision.bondAction === 'ALERT') {
        await log('ADMIN_ALERT', { reason: 'required bond missing at release' });
        return { executed: false, note: 'payment paid but the bond is missing; manual review' };
      }
      await service.release(deal.publicId);
      return { executed: true };

    case 'REFUNDED':
      if (decision.bondAction === 'ALERT') {
        await log('ADMIN_ALERT', { reason: 'required bond missing at refund' });
        return { executed: false, note: 'refund blocked; the delivery guarantee is missing' };
      }
      if (decision.bondAction === 'SEIZE') {
        await service.seizeBond(deal.publicId);
      }
      await service.refund(deal.publicId);
      return {
        executed: true,
        note: decision.bondAction === 'SEIZE' ? 'payment refunded and bond seized' : undefined,
      };
  }
}

/**
 * One reconcile pass over active deals. Each deal is isolated: a failure is
 * recorded as an ADMIN_ALERT and does not stop the rest of the pass.
 */
export async function reconcileOnce(deps: ReconcileWorkerDeps): Promise<ReconcileOutcome[]> {
  const nowAt = (deps.now ?? (() => new Date()))();
  const deals = await deps.repo.listActiveDeals(deps.limit ?? 25);
  const outcomes: ReconcileOutcome[] = [];

  for (const deal of deals) {
    try {
      const observed = deps.fiberGateway
        ? await refreshDealFromFiber(deal, deps.repo, deps.fiberGateway, nowAt, undefined, deps.rusdTypeScript)
        : deal;
      const input = buildReconcileInput(observed, nowAt);
      if (!input) {
        outcomes.push({
          publicId: deal.publicId,
          decision: { action: 'NOOP' },
          executed: false,
          note: 'no payment invoice yet',
        });
        continue;
      }

      const decision = decideReconcileAction(input);
      const result = await executeDecision(observed, decision, deps);
      outcomes.push({ publicId: deal.publicId, decision, ...result });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await deps.repo.appendEvent({
        dealId: deal.id,
        type: 'ADMIN_ALERT',
        actor: 'system:reconcile',
        data: { error: message },
      });
      outcomes.push({
        publicId: deal.publicId,
        decision: { action: 'ADMIN_ALERT' },
        executed: false,
        note: `execution failed: ${message}`,
      });
    }
  }

  return outcomes;
}

export interface ReconcileLoopDeps extends ReconcileWorkerDeps {
  intervalMs: number;
  signal?: AbortSignal;
}

/** Polling loop for the worker entry point; the pure pass lives in `reconcileOnce`. */
export async function runReconcileLoop(deps: ReconcileLoopDeps): Promise<void> {
  const log = deps.logger ?? defaultLogger;
  while (!deps.signal?.aborted) {
    try {
      const outcomes = await reconcileOnce(deps);
      const changed = outcomes.filter((outcome) => outcome.executed);
      if (changed.length > 0) {
        log.info({ changed }, 'reconcile pass applied actions');
      }
    } catch (error) {
      log.error({ error }, 'reconcile pass failed');
    }
    await delay(deps.intervalMs);
  }
}

