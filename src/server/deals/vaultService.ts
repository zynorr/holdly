import type { BondState, DealState, DeliveryKeyState, FiberInvoiceState } from '../../features/deals/types';
import { calculateDealFees, usdCentsToSettlementBaseUnits, type SettlementAsset } from '../../features/deals/money';
import type { DeliveryManifest } from '../delivery/encryptedDelivery';
import { assertDeliveryKey, deliveryManifestSchema } from '../delivery/encryptedDelivery';
import { AppError } from '../errors';
import type { FiberScript } from '../fiber/client';
import { invoiceAssetKind } from '../fiber/client';
import {
  cancelHoldInvoice,
  createHoldInvoice,
  settleHoldInvoice,
  type FiberGateway,
  type PreimageEncryptionConfig,
} from '../fiber/holdInvoice';
import {
  decryptPreimage,
  encryptPreimage,
  sha256PaymentHash,
  toHexPrefixed,
} from '../fiber/preimage';
import { computeBondPolicy } from './bondPolicy';
import { computeHoldPolicy } from './holdPolicy';
import type { DeliveryArtifactStore } from '../delivery/artifactStore';
import { MAX_DELIVERY_CIPHERTEXT_BYTES } from '../delivery/artifactStore';

/** Plaintext cap mirrors the ciphertext cap minus the AES-GCM tag. */
export const MAX_DELIVERY_PLAINTEXT_BYTES = MAX_DELIVERY_CIPHERTEXT_BYTES - 16;

/**
 * Persistence port for the vault lifecycle. The HTTP routes and the reconcile
 * worker depend on this interface, not on Prisma directly, so the orchestration
 * is unit-testable without PostgreSQL or a Fiber node.
 */
export interface VaultInvoiceRecord {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  settlementAsset: SettlementAsset;
  amountBaseUnits: bigint;
  state: FiberInvoiceState;
  expiresAt: Date | null;
  receivedAt: Date | null;
  tlcExpiryAt: Date | null;
  holdDeadlineAt: Date | null;
  finalExpiryDeltaMs: bigint;
  encryptedPreimage: string | null;
  keyVersion: string | null;
}

export interface VaultDealRecord {
  id: string;
  publicId: string;
  creatorId: string;
  status: DealState;
  /** USD minor units (cents). */
  amountMinor: bigint;
  settlementAsset: SettlementAsset;
  bondBps: number;
  /** USD minor units (cents). */
  bondAmountMinor: bigint;
  bondStatus: BondState;
  bondFundingDeadlineAt: Date | null;
  deliveryKeyStatus: DeliveryKeyState;
  deadlineAt: Date;
  reviewWindowHours: number;
  buyerTokenHash: string | null;
  buyerTokenExpiresAt: Date | null;
  deliverySubmitted: boolean;
  delivery: {
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    ciphertextHash: string | null;
    plaintextHash: string | null;
    fileKey?: string | null;
    manifest?: DeliveryManifest | null;
    /** Set when the delivery row was created; drives the review window. */
    deliveredAt?: Date | null;
  } | null;
  dispute?: VaultDisputeRecord | null;
  invoices: VaultInvoiceRecord[];
}

export interface VaultInvoiceCreate {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  settlementAsset: SettlementAsset;
  amountBaseUnits: bigint;
  state: FiberInvoiceState;
  expiresAt: Date | null;
  tlcExpiryAt?: Date | null;
  holdDeadlineAt: Date | null;
  finalExpiryDeltaMs: bigint;
  encryptedPreimage?: string | null;
  keyVersion?: string | null;
}

export interface VaultInvoicePatch {
  state?: FiberInvoiceState;
  receivedAt?: Date | null;
  tlcExpiryAt?: Date | null;
  settledAt?: Date | null;
  holdDeadlineAt?: Date | null;
  encryptedPreimage?: string;
  keyVersion?: string;
}

export interface VaultDealPatch {
  status?: DealState;
  bondStatus?: BondState;
  bondFundingDeadlineAt?: Date | null;
  deliveryKeyStatus?: DeliveryKeyState;
}

export interface VaultDeliveryCreate {
  dealId: string;
  note: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  manifest: DeliveryManifest;
  ciphertextHash: string;
  plaintextHash: string;
  fileKey?: string | null;
}

export interface VaultEventCreate {
  dealId: string;
  type: string;
  actor: string;
  data?: unknown;
}

export type VaultLedgerType =
  | 'CREATOR_PAYABLE'
  | 'PLATFORM_FEE'
  | 'REFUND'
  | 'BOND_DEPOSIT'
  | 'BOND_RETURN'
  | 'BOND_SEIZURE'
  | 'BOND_PAYOUT';

export interface VaultLedgerCreate {
  dealId: string;
  type: VaultLedgerType;
  amountMinor: bigint;
  currency: string;
  metadata?: unknown;
}

export interface VaultDisputeRecord {
  dealId: string;
  reason: string | null;
  /** Free-text references or links the buyer supplied; files are not uploaded. */
  evidence: string | null;
  status: 'OPEN' | 'RESOLVED_RELEASE' | 'RESOLVED_REFUND';
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

/** Operator read model for the open-dispute queue. */
export interface OpenDisputeSummary {
  publicId: string;
  title: string;
  dealStatus: DealState;
  reason: string | null;
  evidence: string | null;
  createdAt: Date;
}

export interface VaultDisputePatch {
  status?: VaultDisputeRecord['status'];
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: Date | null;
}

export interface VaultRepository {
  getDealByPublicId(publicId: string): Promise<VaultDealRecord | null>;
  listActiveDeals(limit: number): Promise<VaultDealRecord[]>;
  createInvoice(dealId: string, input: VaultInvoiceCreate): Promise<void>;
  updateInvoice(paymentHash: string, patch: VaultInvoicePatch): Promise<void>;
  updateDeal(dealId: string, patch: VaultDealPatch): Promise<void>;
  createDelivery(input: VaultDeliveryCreate): Promise<void>;
  createDispute(input: { dealId: string; reason: string | null; evidence?: string | null }): Promise<void>;
  updateDispute(dealId: string, patch: VaultDisputePatch): Promise<void>;
  getDispute(dealId: string): Promise<VaultDisputeRecord | null>;
  listOpenDisputes(limit: number): Promise<OpenDisputeSummary[]>;
  appendEvent(input: VaultEventCreate): Promise<void>;
  appendLedgerEntry(input: VaultLedgerCreate): Promise<void>;
}

export interface VaultServiceConfig {
  paymentWindowSeconds: number;
  finalExpiryDeltaMs: bigint;
  udtTypeScript?: FiberScript;
}

export interface VaultServiceDeps {
  repo: VaultRepository;
  gateway: FiberGateway;
  encryption: PreimageEncryptionConfig;
  artifactStore?: DeliveryArtifactStore;
  now?: () => Date;
  config?: Partial<VaultServiceConfig>;
}

export interface VaultInvoiceProjection {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  settlementAsset: SettlementAsset;
  amountBaseUnits: string;
  state: FiberInvoiceState;
  expiresAt: string | null;
  receivedAt: string | null;
  tlcExpiryAt: string | null;
  holdDeadlineAt: string | null;
}

export interface VaultProjection {
  publicId: string;
  status: DealState;
  amountMinor: string;
  settlementAsset: SettlementAsset;
  bondBps: number;
  bondAmountMinor: string;
  bondStatus: BondState;
  bondFundingDeadlineAt: string | null;
  deliveryKeyStatus: DeliveryKeyState;
  deliveryDeadlineAt: string;
  paymentInvoice: VaultInvoiceProjection | null;
  bondInvoice: VaultInvoiceProjection | null;
  delivery: {
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    ciphertextHash: string | null;
    plaintextHash: string | null;
    ciphertextStored: boolean;
    manifest: DeliveryManifest | null;
  } | null;
  dispute: {
    reason: string | null;
    evidence: string | null;
    status: VaultDisputeRecord['status'];
    resolutionNote: string | null;
  } | null;
}

export interface DeliveryKeyProjection {
  /** 0x-prefixed 32-byte Fiber preimage; only returned after RELEASED. */
  deliveryKey: string;
}

export interface IssuePaymentHoldInput {
  deliveryKeyCommitment: string;
}

export interface SubmitDeliveryInput {
  deliveryKey: string;
  manifest: unknown;
  note?: string | null;
  ciphertextBase64?: string;
}

const HASH_RE = /^0x[0-9a-f]{64}$/;
const DEFAULT_PAYMENT_WINDOW_SECONDS = 24 * 60 * 60;
const DEFAULT_FINAL_EXPIRY_DELTA_MS = 604_800_000n;
const HOUR_MS = 3_600_000;

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function invoiceOf(deal: VaultDealRecord, role: 'PAYMENT' | 'BOND'): VaultInvoiceRecord | null {
  return deal.invoices.find((invoice) => invoice.role === role) ?? null;
}

function toSafeCents(amountMinor: bigint): number {
  const cents = Number(amountMinor);
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new AppError('INTERNAL', `deal amount is not a safe cent value: ${amountMinor.toString()}`, 500);
  }
  return cents;
}

function toProjectionInvoice(invoice: VaultInvoiceRecord | null): VaultInvoiceProjection | null {
  if (!invoice) return null;
  return {
    role: invoice.role,
    paymentHash: invoice.paymentHash,
    invoiceString: invoice.invoiceString,
    settlementAsset: invoice.settlementAsset,
    amountBaseUnits: invoice.amountBaseUnits.toString(),
    state: invoice.state,
    expiresAt: iso(invoice.expiresAt),
    receivedAt: iso(invoice.receivedAt),
    tlcExpiryAt: iso(invoice.tlcExpiryAt),
    holdDeadlineAt: iso(invoice.holdDeadlineAt),
  };
}

export function toVaultProjection(deal: VaultDealRecord): VaultProjection {
  return {
    publicId: deal.publicId,
    status: deal.status,
    amountMinor: deal.amountMinor.toString(),
    settlementAsset: deal.settlementAsset,
    bondBps: deal.bondBps,
    bondAmountMinor: deal.bondAmountMinor.toString(),
    bondStatus: deal.bondStatus,
    bondFundingDeadlineAt: iso(deal.bondFundingDeadlineAt),
    deliveryKeyStatus: deal.deliveryKeyStatus,
    deliveryDeadlineAt: deal.deadlineAt.toISOString(),
    paymentInvoice: toProjectionInvoice(invoiceOf(deal, 'PAYMENT')),
    bondInvoice: toProjectionInvoice(invoiceOf(deal, 'BOND')),
    delivery: deal.delivery
      ? {
          ...deal.delivery,
          ciphertextStored: Boolean(deal.delivery.fileKey),
          manifest: deal.delivery.manifest ?? null,
        }
      : null,
    dispute: deal.dispute
      ? {
          reason: deal.dispute.reason,
          evidence: deal.dispute.evidence,
          status: deal.dispute.status,
          resolutionNote: deal.dispute.resolutionNote,
        }
      : null,
  };
}

function invalidState(message: string): AppError {
  return new AppError('INVALID_STATE', message, 409);
}

type BondStatusOutcome = BondState | undefined;

export function bondIsHeld(invoice: VaultInvoiceRecord | null): boolean {
  return invoice?.state === 'RECEIVED';
}

export interface VaultService {
  issuePaymentHold(publicId: string, input: IssuePaymentHoldInput): Promise<VaultProjection>;
  requestBondHold(publicId: string): Promise<VaultProjection>;
  submitDelivery(publicId: string, input: SubmitDeliveryInput): Promise<VaultProjection>;
  release(publicId: string): Promise<VaultProjection>;
  refund(publicId: string): Promise<VaultProjection>;
  openDispute(publicId: string, input: { reason?: string | null; evidence?: string | null }): Promise<VaultProjection>;
  resolveDispute(
    publicId: string,
    input: { resolution: 'release' | 'refund'; note?: string | null; operator: string },
  ): Promise<VaultProjection>;
  seizeBond(publicId: string): Promise<VaultProjection>;
  payBondToBuyer(publicId: string, buyerInvoice: string): Promise<VaultProjection>;
  revealDeliveryKey(publicId: string): Promise<DeliveryKeyProjection>;
  getVault(publicId: string): Promise<VaultProjection>;
  getDeliveryArtifact(publicId: string): Promise<{
    bytes: Buffer;
    fileName: string;
    mimeType: string;
  }>;
}

/**
 * Commitment-first payment hold: the creator supplies `payment_hash =
 * SHA-256(K)` and no preimage exists on the platform until the encrypted
 * delivery is submitted (docs/vault.md §5). This is deliberately different
 * from `createHoldInvoice`, which generates the preimage server-side.
 */
export function createVaultService(deps: VaultServiceDeps): VaultService {
  // `deps.encryption` is read lazily at each encrypt/settle step so read-only
  // and payment-hold paths work without PREIMAGE_ENCRYPTION_KEY configured.
  const { repo, gateway } = deps;
  const artifactStore = deps.artifactStore;
  const now = deps.now ?? (() => new Date());
  const config: VaultServiceConfig = {
    paymentWindowSeconds: deps.config?.paymentWindowSeconds ?? DEFAULT_PAYMENT_WINDOW_SECONDS,
    finalExpiryDeltaMs: deps.config?.finalExpiryDeltaMs ?? DEFAULT_FINAL_EXPIRY_DELTA_MS,
    udtTypeScript: deps.config?.udtTypeScript,
  };

  function requireAssetScript(asset: SettlementAsset): FiberScript | undefined {
    if (asset === 'CKB') return undefined;
    if (!config.udtTypeScript) {
      throw new AppError(
        'INTERNAL',
        'RUSD settlement requires FIBER_RUSD_TYPE_SCRIPT; refusing to issue a CKB invoice',
        500,
      );
    }
    return config.udtTypeScript;
  }

  async function requireDeal(publicId: string): Promise<VaultDealRecord> {
    const deal = await repo.getDealByPublicId(publicId);
    if (!deal) {
      throw new AppError('NOT_FOUND', `No deal found for public id ${publicId}`, 404);
    }
    return deal;
  }

  async function issuePaymentHold(
    publicId: string,
    input: IssuePaymentHoldInput,
  ): Promise<VaultProjection> {
    const commitment = input.deliveryKeyCommitment.trim().toLowerCase();
    if (!HASH_RE.test(commitment)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'deliveryKeyCommitment must be 0x-prefixed SHA-256 of the 32-byte delivery key',
        400,
      );
    }

    const deal = await requireDeal(publicId);
    if (deal.status !== 'DRAFT' && deal.status !== 'AWAITING_PAYMENT') {
      throw invalidState(`cannot issue a payment hold while the deal is ${deal.status}`);
    }

    const existing = invoiceOf(deal, 'PAYMENT');
    if (existing) {
      if (existing.paymentHash.toLowerCase() !== commitment) {
        throw new AppError(
          'IDEMPOTENCY_CONFLICT',
          'a payment hold already exists with a different delivery key commitment',
          409,
        );
      }
      return toVaultProjection(deal);
    }

    const nowAt = now();
    const fees = calculateDealFees(toSafeCents(deal.amountMinor));
    const amountBaseUnits = BigInt(usdCentsToSettlementBaseUnits(fees.buyerTotalDueCents, deal.settlementAsset));
    const policy = computeHoldPolicy({
      deliverableDeadlineAt: deal.deadlineAt,
      reviewWindowHours: deal.reviewWindowHours,
      bufferHours: 1,
      finalExpiryDeltaMs: config.finalExpiryDeltaMs,
      tlcExpiryAt: null,
      now: nowAt,
    });

    const invoice = await gateway.newInvoice({
      amount: amountBaseUnits,
      currency: 'Fibt',
      description: `Holdly vault · ${deal.publicId}`,
      paymentHash: commitment,
      hashAlgorithm: 'sha256',
      expirySeconds: config.paymentWindowSeconds,
      finalExpiryDeltaMs: config.finalExpiryDeltaMs,
      udtTypeScript: requireAssetScript(deal.settlementAsset),
    });

    await repo.createInvoice(deal.id, {
      role: 'PAYMENT',
      paymentHash: commitment,
      invoiceString: invoice.invoice_address,
      settlementAsset: deal.settlementAsset,
      amountBaseUnits,
      state: 'OPEN',
      expiresAt: new Date(nowAt.getTime() + config.paymentWindowSeconds * 1_000),
      holdDeadlineAt: policy.holdDeadlineAt,
      finalExpiryDeltaMs: config.finalExpiryDeltaMs,
    });
    await repo.updateDeal(deal.id, { status: 'AWAITING_PAYMENT' });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'PAYMENT_HOLD_ISSUED',
      actor: 'system',
      data: { paymentHash: commitment, settlementAsset: deal.settlementAsset, amountBaseUnits: amountBaseUnits.toString() },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function requestBondHold(publicId: string): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    const payment = invoiceOf(deal, 'PAYMENT');
    if (!payment) {
      throw invalidState('the payment hold must exist before the bond hold');
    }
    if (payment.state !== 'RECEIVED') {
      throw invalidState(`the payment hold is ${payment.state}, not RECEIVED`);
    }

    const existing = invoiceOf(deal, 'BOND');
    if (existing) {
      return toVaultProjection(deal);
    }

    const nowAt = now();
    const policy = computeBondPolicy({
      grossUsdCents: toSafeCents(deal.amountMinor),
      bondBps: deal.bondBps,
      paymentReceivedAt: payment.receivedAt ?? nowAt,
      deliverableDeadlineAt: deal.deadlineAt,
      reviewWindowHours: deal.reviewWindowHours,
      finalExpiryDeltaMs: config.finalExpiryDeltaMs,
      paymentTlcExpiryAt: payment.tlcExpiryAt,
      now: nowAt,
    });
    if (!policy.bondRequired || policy.fundingDeadlineAt === null) {
      throw invalidState('this deal does not require a delivery bond');
    }

    const fundingWindowSeconds = Math.max(
      60,
      Math.floor((policy.fundingDeadlineAt.getTime() - nowAt.getTime()) / 1_000),
    );
    const created = await createHoldInvoice(
      {
        amountBaseUnits: BigInt(usdCentsToSettlementBaseUnits(policy.bondAmountCents, deal.settlementAsset)),
        description: `Holdly delivery bond · ${deal.publicId}`,
        paymentWindowSeconds: fundingWindowSeconds,
        finalExpiryDeltaMs: policy.holdPolicy.finalExpiryDeltaMs,
        udtTypeScript: requireAssetScript(deal.settlementAsset),
        encryptionKey: deps.encryption.key,
        keyVersion: deps.encryption.keyVersion,
      },
      gateway,
    );

    await repo.createInvoice(deal.id, {
      role: 'BOND',
      paymentHash: created.paymentHash,
      invoiceString: created.invoiceAddress,
      settlementAsset: deal.settlementAsset,
      amountBaseUnits: BigInt(usdCentsToSettlementBaseUnits(policy.bondAmountCents, deal.settlementAsset)),
      state: 'OPEN',
      expiresAt: policy.fundingDeadlineAt,
      holdDeadlineAt: policy.holdPolicy.holdDeadlineAt,
      finalExpiryDeltaMs: policy.holdPolicy.finalExpiryDeltaMs,
      encryptedPreimage: created.encryptedPreimage,
      keyVersion: created.keyVersion,
    });
    await repo.updateDeal(deal.id, {
      status: 'AWAITING_BOND',
      bondStatus: 'AWAITING_FUNDING',
      bondFundingDeadlineAt: policy.fundingDeadlineAt,
    });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'BOND_INVOICE_ISSUED',
      actor: 'system',
      data: {
        paymentHash: created.paymentHash,
        settlementAsset: deal.settlementAsset,
        bondAmountBaseUnits: usdCentsToSettlementBaseUnits(policy.bondAmountCents, deal.settlementAsset),
        fundingDeadlineAt: policy.fundingDeadlineAt.toISOString(),
      },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function submitDelivery(
    publicId: string,
    input: SubmitDeliveryInput,
  ): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.deliverySubmitted) {
      throw invalidState('a delivery already exists for this deal; replacement is not supported');
    }
    if (deal.status !== 'FUNDS_LOCKED') {
      throw invalidState(`delivery requires FUNDS_LOCKED, deal is ${deal.status}`);
    }
    const payment = invoiceOf(deal, 'PAYMENT');
    if (!payment || payment.state !== 'RECEIVED') {
      throw invalidState('the payment hold is not active');
    }
    if (deal.bondBps > 0) {
      const bond = invoiceOf(deal, 'BOND');
      if (!bond || bond.state !== 'RECEIVED') {
        throw invalidState('the delivery bond is not funded');
      }
    }

    const keyHex = input.deliveryKey.trim().toLowerCase();
    if (!HASH_RE.test(keyHex)) {
      throw new AppError('VALIDATION_ERROR', 'deliveryKey must be 32 bytes as 0x-prefixed hex', 400);
    }
    const key = Buffer.from(keyHex.slice(2), 'hex');
    assertDeliveryKey(key, payment.paymentHash);

    const parsed = deliveryManifestSchema.safeParse(input.manifest);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new AppError(
        'VALIDATION_ERROR',
        `invalid delivery manifest: ${issue?.path.join('.') ?? 'unknown'} ${issue?.message ?? ''}`.trim(),
        400,
      );
    }
    const manifest = parsed.data;
    if (manifest.keyCommitment.toLowerCase() !== payment.paymentHash.toLowerCase()) {
      throw new AppError(
        'VALIDATION_ERROR',
        'the delivery manifest commits to a different payment hash',
        400,
      );
    }
    if (manifest.sizeBytes > MAX_DELIVERY_PLAINTEXT_BYTES) {
      throw new AppError(
        'VALIDATION_ERROR',
        `plaintext deliverable exceeds ${MAX_DELIVERY_PLAINTEXT_BYTES} bytes`,
        400,
      );
    }
    if (manifest.ciphertextBytes > MAX_DELIVERY_CIPHERTEXT_BYTES) {
      throw new AppError(
        'VALIDATION_ERROR',
        `encrypted deliverable exceeds ${MAX_DELIVERY_CIPHERTEXT_BYTES} bytes`,
        400,
      );
    }

    if (artifactStore && input.ciphertextBase64 === undefined) {
      throw new AppError(
        'VALIDATION_ERROR',
        'ciphertextBase64 is required when encrypted artifact storage is configured',
        400,
      );
    }

    let fileKey: string | null = null;
    if (input.ciphertextBase64 !== undefined) {
      if (!artifactStore) {
        throw new AppError('INTERNAL', 'encrypted delivery storage is not configured', 500);
      }
      let ciphertext: Buffer;
      try {
        ciphertext = Buffer.from(input.ciphertextBase64, 'base64');
      } catch (error) {
        throw new AppError('VALIDATION_ERROR', 'ciphertextBase64 is not valid base64', 400, error);
      }
      if (ciphertext.length !== manifest.ciphertextBytes) {
        throw new AppError('VALIDATION_ERROR', 'encrypted delivery size does not match manifest', 400);
      }
      fileKey = await artifactStore.put({ ciphertext, expectedHash: manifest.ciphertextHash });
    }

    let encrypted: { ciphertext: string; keyVersion: string };
    try {
      encrypted = encryptPreimage(key, deps.encryption.key, deps.encryption.keyVersion);
    } catch (error) {
      throw new AppError('INTERNAL', 'delivery key could not be encrypted for storage', 500, error);
    }

    await repo.updateInvoice(payment.paymentHash, {
      encryptedPreimage: encrypted.ciphertext,
      keyVersion: encrypted.keyVersion,
    });
    await repo.createDelivery({
      dealId: deal.id,
      note: input.note?.trim() || null,
      fileName: manifest.fileName,
      fileSize: manifest.sizeBytes,
      mimeType: manifest.mimeType,
      manifest,
      ciphertextHash: manifest.ciphertextHash,
      plaintextHash: manifest.plaintextHash,
      fileKey,
    });
    await repo.updateDeal(deal.id, { status: 'DELIVERED', deliveryKeyStatus: 'COMMITTED' });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'DELIVERY_SUBMITTED',
      actor: 'creator',
      data: {
        ciphertextHash: manifest.ciphertextHash,
        plaintextHash: manifest.plaintextHash,
        keyCommitment: manifest.keyCommitment,
      },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function release(publicId: string): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.status === 'RELEASED') {
      return toVaultProjection(deal);
    }
    if (deal.status !== 'DELIVERED') {
      throw invalidState(`release requires DELIVERED, deal is ${deal.status}`);
    }

    const payment = invoiceOf(deal, 'PAYMENT');
    if (!payment) {
      throw invalidState('the payment hold is missing');
    }
    const bond = invoiceOf(deal, 'BOND');
    if (deal.bondBps > 0) {
      if (!bond || bond.state !== 'RECEIVED') {
        throw invalidState('the delivery bond is not held; resolve the missing bond first');
      }
    }
    if (bond?.state === 'PAID') {
      throw invalidState('the bond settled before the payment decision; resolve manually');
    }

    if (payment.state === 'RECEIVED') {
      if (!payment.encryptedPreimage) {
        throw new AppError('INTERNAL', 'payment preimage is missing; cannot settle', 500);
      }
      await settleHoldInvoice({
        paymentHash: payment.paymentHash,
        encryptedPreimage: payment.encryptedPreimage,
        encryptionKey: deps.encryption.key,
        gateway,
      });
      await repo.updateInvoice(payment.paymentHash, { state: 'PAID', settledAt: now() });
    } else if (payment.state !== 'PAID') {
      throw invalidState(`cannot release a payment hold in state ${payment.state}`);
    }

    let bondReturned = false;
    if (bond) {
      if (bond.state === 'RECEIVED' || bond.state === 'OPEN') {
        await cancelHoldInvoice({ paymentHash: bond.paymentHash, gateway });
        await repo.updateInvoice(bond.paymentHash, { state: 'CANCELLED' });
        bondReturned = true;
      }
    }

    const fees = calculateDealFees(toSafeCents(deal.amountMinor));
    await repo.updateDeal(deal.id, {
      status: 'RELEASED',
      bondStatus: bond ? 'RETURNED' : 'NONE',
      deliveryKeyStatus: 'REVEALED',
    });
    await repo.appendLedgerEntry({
      dealId: deal.id,
      type: 'CREATOR_PAYABLE',
      amountMinor: BigInt(fees.creatorNetAfterEscrowCents),
      currency: 'USD',
      metadata: { demo: true, note: 'net after 3% escrow fee' },
    });
    if (bond) {
      await repo.appendLedgerEntry({
        dealId: deal.id,
        type: 'BOND_RETURN',
        amountMinor: deal.bondAmountMinor,
        currency: 'USD',
        metadata: { returned: bondReturned },
      });
    }
    await repo.appendEvent({
      dealId: deal.id,
      type: 'DEAL_RELEASED',
      actor: 'system',
      data: { bondReturned },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function refund(publicId: string): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.status === 'REFUNDED') {
      return toVaultProjection(deal);
    }
    const refundable: readonly DealState[] = [
      'AWAITING_PAYMENT',
      'AWAITING_BOND',
      'FUNDS_LOCKED',
      'DELIVERED',
    ];
    if (!refundable.includes(deal.status)) {
      throw invalidState(`cannot refund a deal in ${deal.status}`);
    }

    const payment = invoiceOf(deal, 'PAYMENT');
    let refundedFunds = false;
    if (payment) {
      if (payment.state === 'PAID') {
        throw invalidState('the payment is already settled; use release');
      }
      refundedFunds = payment.state === 'RECEIVED';
      if (payment.state !== 'CANCELLED' && payment.state !== 'EXPIRED') {
        await cancelHoldInvoice({ paymentHash: payment.paymentHash, gateway });
        await repo.updateInvoice(payment.paymentHash, { state: 'CANCELLED' });
      }
    }

    // A seized bond was already settled to the merchant node; do not cancel it.
    // Any other bond hold goes back to the creator by cancelling the hold.
    const bond = invoiceOf(deal, 'BOND');
    let nextBondStatus: BondStatusOutcome;
    if (bond) {
      // Capture the state before cancelling: the repo may mutate this record.
      const wasPaid = bond.state === 'PAID';
      const wasHeld = bond.state === 'RECEIVED';
      if (!wasPaid && bond.state !== 'CANCELLED' && bond.state !== 'EXPIRED') {
        await cancelHoldInvoice({ paymentHash: bond.paymentHash, gateway });
        await repo.updateInvoice(bond.paymentHash, { state: 'CANCELLED' });
      }
      nextBondStatus = wasPaid ? 'SEIZED' : wasHeld ? 'RETURNED' : 'NONE';
    }

    await repo.updateDeal(deal.id, {
      status: 'REFUNDED',
      ...(nextBondStatus ? { bondStatus: nextBondStatus } : {}),
    });
    if (payment && refundedFunds) {
      const fees = calculateDealFees(toSafeCents(deal.amountMinor));
      await repo.appendLedgerEntry({
        dealId: deal.id,
        type: 'REFUND',
        amountMinor: BigInt(fees.buyerTotalDueCents),
        currency: 'USD',
        metadata: { demo: true },
      });
    }
    await repo.appendEvent({
      dealId: deal.id,
      type: 'DEAL_REFUNDED',
      actor: 'system',
      data: { refundedFunds, bondStatus: nextBondStatus ?? null },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function openDispute(
    publicId: string,
    input: { reason?: string | null; evidence?: string | null },
  ): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    const reason = input.reason?.trim() || null;
    const evidence = input.evidence?.trim() || null;
    if (reason !== null && reason.length < 10) {
      throw new AppError('VALIDATION_ERROR', 'dispute reason must be at least 10 characters', 400);
    }
    if (reason !== null && reason.length > 2_000) {
      throw new AppError('VALIDATION_ERROR', 'dispute reason must be at most 2000 characters', 400);
    }
    if (evidence !== null && evidence.length > 2_000) {
      throw new AppError('VALIDATION_ERROR', 'dispute evidence must be at most 2000 characters', 400);
    }

    const existing = await repo.getDispute(deal.id);
    if (existing?.status === 'OPEN') {
      return toVaultProjection(deal);
    }
    // A dispute can only be opened on work that exists; released or refunded
    // deals are terminal.
    if (deal.status !== 'DELIVERED' && deal.status !== 'FUNDS_LOCKED') {
      throw invalidState(`a dispute cannot be opened in ${deal.status}`);
    }

    await repo.createDispute({ dealId: deal.id, reason, evidence });
    await repo.updateDeal(deal.id, { status: 'DISPUTED' });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'DISPUTE_OPENED',
      actor: 'buyer',
      data: { reason, hasEvidence: evidence !== null },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  /**
   * Operator resolution reuses the release/refund money paths. The temporary
   * return to DELIVERED is not atomic with the money movement; a failure puts
   * the deal back into DISPUTED so it remains actionable.
   */
  async function resolveDispute(
    publicId: string,
    input: { resolution: 'release' | 'refund'; note?: string | null; operator: string },
  ): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.status !== 'DISPUTED') {
      throw invalidState(`dispute resolution requires DISPUTED, deal is ${deal.status}`);
    }
    const dispute = await repo.getDispute(deal.id);
    if (!dispute) {
      throw invalidState('no dispute record exists for this deal');
    }

    await repo.updateDeal(deal.id, { status: 'DELIVERED' });
    let vault: VaultProjection;
    try {
      vault = input.resolution === 'release' ? await release(publicId) : await refund(publicId);
    } catch (error) {
      await repo.updateDeal(deal.id, { status: 'DISPUTED' }).catch(() => undefined);
      throw error;
    }

    await repo.updateDispute(deal.id, {
      status: input.resolution === 'release' ? 'RESOLVED_RELEASE' : 'RESOLVED_REFUND',
      resolutionNote: input.note?.trim() || null,
      resolvedBy: input.operator,
      resolvedAt: now(),
    });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'DISPUTE_RESOLVED',
      actor: 'operator',
      data: { resolution: input.resolution, note: input.note?.trim() || null },
    });

    return vault;
  }

  async function seizeBond(publicId: string): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.bondStatus === 'SEIZED' || deal.bondStatus === 'SEIZURE_PAID') {
      return toVaultProjection(deal);
    }
    if (deal.status !== 'FUNDS_LOCKED') {
      throw invalidState(`bond seizure requires FUNDS_LOCKED, deal is ${deal.status}`);
    }
    if (deal.bondBps <= 0) {
      throw invalidState('this deal has no delivery bond');
    }
    if (deal.deliverySubmitted) {
      throw invalidState('a delivery exists; the bond is not seizable');
    }
    if (now().getTime() < deal.deadlineAt.getTime()) {
      throw invalidState('the delivery deadline has not passed');
    }

    const bond = invoiceOf(deal, 'BOND');
    if (!bond || bond.state !== 'RECEIVED' || !bond.encryptedPreimage) {
      throw invalidState('the delivery bond is not held');
    }

    // Step 1 of the two-leg seizure: settle the bond to the merchant node.
    // Step 2 is `payBondToBuyer`; it is deliberately separate and not atomic.
    await settleHoldInvoice({
      paymentHash: bond.paymentHash,
      encryptedPreimage: bond.encryptedPreimage,
      encryptionKey: deps.encryption.key,
      gateway,
    });
    await repo.updateInvoice(bond.paymentHash, { state: 'PAID', settledAt: now() });
    await repo.updateDeal(deal.id, { bondStatus: 'SEIZED' });
    await repo.appendLedgerEntry({
      dealId: deal.id,
      type: 'BOND_SEIZURE',
      amountMinor: deal.bondAmountMinor,
      currency: 'USD',
      metadata: { demo: true, note: 'settled to the merchant node' },
    });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'BOND_SEIZED',
      actor: 'system',
      data: { payoutPending: true },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  async function payBondToBuyer(publicId: string, buyerInvoice: string): Promise<VaultProjection> {
    const deal = await requireDeal(publicId);
    if (deal.bondStatus === 'SEIZURE_PAID') {
      return toVaultProjection(deal);
    }
    if (deal.bondStatus !== 'SEIZED') {
      throw invalidState(`bond payout requires SEIZED, bond is ${deal.bondStatus}`);
    }
    if (buyerInvoice.trim().length === 0) {
      throw new AppError('VALIDATION_ERROR', 'buyerInvoice is required', 400);
    }
    if (!gateway.sendPayment) {
      throw new AppError('FIBER_UNAVAILABLE', 'send_payment is not configured on this gateway', 502);
    }

    let parsedInvoice: Awaited<ReturnType<NonNullable<FiberGateway['parseInvoice']>>> | null = null;
    if (gateway.parseInvoice) {
      parsedInvoice = await gateway.parseInvoice(buyerInvoice.trim());
      const amount = parsedInvoice.invoice.amount;
      const expectedAmount = BigInt(usdCentsToSettlementBaseUnits(toSafeCents(deal.bondAmountMinor), deal.settlementAsset));
      const expectedAsset = deal.settlementAsset === 'CKB' ? 'CKB' : 'UDT';
      if (
        amount === null ||
        amount === undefined ||
        amount !== expectedAmount ||
        invoiceAssetKind(parsedInvoice.invoice) !== expectedAsset
      ) {
        throw new AppError('VALIDATION_ERROR', 'buyer payout invoice amount does not match the seized bond', 400);
      }
    }

    const payoutParams = {
      invoice: buyerInvoice.trim(),
      ...(deal.settlementAsset === 'RUSD'
        ? { udtTypeScript: requireAssetScript(deal.settlementAsset) }
        : {}),
    };
    const payment = await gateway.sendPayment(payoutParams);
    if (payment.status !== 'Success') {
      throw new AppError(
        'SETTLEMENT_PENDING',
        `bond payout is ${payment.status}; retry idempotently and do not mark the seizure complete`,
        409,
      );
    }

    await repo.updateDeal(deal.id, { bondStatus: 'SEIZURE_PAID' });
    await repo.appendLedgerEntry({
      dealId: deal.id,
      type: 'BOND_PAYOUT',
      amountMinor: deal.bondAmountMinor,
      currency: 'USD',
      metadata: { paymentHash: payment.payment_hash },
    });
    await repo.appendEvent({
      dealId: deal.id,
      type: 'BOND_PAYOUT_SENT',
      actor: 'system',
      data: { paymentHash: payment.payment_hash },
    });

    return toVaultProjection(await requireDeal(publicId));
  }

  /**
   * Releases the decryption key to the buyer only after settlement. The key
   * is the Fiber preimage; it must never appear in the general projection.
   */
  async function revealDeliveryKey(publicId: string): Promise<DeliveryKeyProjection> {
    const deal = await requireDeal(publicId);
    if (deal.status !== 'RELEASED' || deal.deliveryKeyStatus !== 'REVEALED') {
      throw invalidState('the delivery key is released only after settlement');
    }
    const payment = invoiceOf(deal, 'PAYMENT');
    if (!payment || payment.state !== 'PAID' || !payment.encryptedPreimage) {
      throw invalidState('the settled payment hold has no stored key');
    }

    let key: Buffer;
    try {
      key = decryptPreimage(payment.encryptedPreimage, deps.encryption.key);
    } catch (error) {
      throw new AppError('INTERNAL', 'stored delivery key could not be decrypted', 500, error);
    }
    if (sha256PaymentHash(key).toLowerCase() !== payment.paymentHash.toLowerCase()) {
      throw new AppError('INTERNAL', 'stored delivery key does not match the payment hash', 500);
    }
    return { deliveryKey: toHexPrefixed(key) };
  }

  async function getVault(publicId: string): Promise<VaultProjection> {
    return toVaultProjection(await requireDeal(publicId));
  }

  async function getDeliveryArtifact(publicId: string) {
    const deal = await requireDeal(publicId);
    const delivery = deal.delivery;
    if (!delivery?.fileKey || !artifactStore) {
      throw new AppError('NOT_FOUND', 'encrypted delivery artifact was not found', 404);
    }
    return {
      bytes: await artifactStore.get(delivery.fileKey),
      fileName: delivery.fileName ?? 'delivery.bin',
      mimeType: delivery.mimeType ?? 'application/octet-stream',
    };
  }

  return {
    issuePaymentHold,
    requestBondHold,
    submitDelivery,
    release,
    refund,
    openDispute,
    resolveDispute,
    seizeBond,
    payBondToBuyer,
    revealDeliveryKey,
    getVault,
    getDeliveryArtifact,
  };
}






