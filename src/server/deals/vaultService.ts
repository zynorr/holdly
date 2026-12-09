import type { BondState, DealState, DeliveryKeyState, FiberInvoiceState } from '../../features/deals/types';
import { calculateDealFees, usdCentsToRusdBaseUnits } from '../../features/deals/money';
import type { DeliveryManifest } from '../delivery/encryptedDelivery';
import { assertDeliveryKey, deliveryManifestSchema } from '../delivery/encryptedDelivery';
import { AppError } from '../errors';
import type { FiberScript } from '../fiber/client';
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

/**
 * Persistence port for the vault lifecycle. The HTTP routes and the reconcile
 * worker depend on this interface, not on Prisma directly, so the orchestration
 * is unit-testable without PostgreSQL or a Fiber node.
 */
export interface VaultInvoiceRecord {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  amountRusdBaseUnits: bigint;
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
  status: DealState;
  /** USD minor units (cents). */
  amountMinor: bigint;
  bondBps: number;
  /** USD minor units (cents). */
  bondAmountMinor: bigint;
  bondStatus: BondState;
  bondFundingDeadlineAt: Date | null;
  deliveryKeyStatus: DeliveryKeyState;
  deadlineAt: Date;
  reviewWindowHours: number;
  deliverySubmitted: boolean;
  delivery: {
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    ciphertextHash: string | null;
    plaintextHash: string | null;
  } | null;
  invoices: VaultInvoiceRecord[];
}

export interface VaultInvoiceCreate {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  amountRusdBaseUnits: bigint;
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

export interface VaultRepository {
  getDealByPublicId(publicId: string): Promise<VaultDealRecord | null>;
  listActiveDeals(limit: number): Promise<VaultDealRecord[]>;
  createInvoice(dealId: string, input: VaultInvoiceCreate): Promise<void>;
  updateInvoice(paymentHash: string, patch: VaultInvoicePatch): Promise<void>;
  updateDeal(dealId: string, patch: VaultDealPatch): Promise<void>;
  createDelivery(input: VaultDeliveryCreate): Promise<void>;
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
  now?: () => Date;
  config?: Partial<VaultServiceConfig>;
}

export interface VaultInvoiceProjection {
  role: 'PAYMENT' | 'BOND';
  paymentHash: string;
  invoiceString: string | null;
  amountRusdBaseUnits: string;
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
    amountRusdBaseUnits: invoice.amountRusdBaseUnits.toString(),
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
    bondBps: deal.bondBps,
    bondAmountMinor: deal.bondAmountMinor.toString(),
    bondStatus: deal.bondStatus,
    bondFundingDeadlineAt: iso(deal.bondFundingDeadlineAt),
    deliveryKeyStatus: deal.deliveryKeyStatus,
    deliveryDeadlineAt: deal.deadlineAt.toISOString(),
    paymentInvoice: toProjectionInvoice(invoiceOf(deal, 'PAYMENT')),
    bondInvoice: toProjectionInvoice(invoiceOf(deal, 'BOND')),
    delivery: deal.delivery,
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
  seizeBond(publicId: string): Promise<VaultProjection>;
  payBondToBuyer(publicId: string, buyerInvoice: string): Promise<VaultProjection>;
  revealDeliveryKey(publicId: string): Promise<DeliveryKeyProjection>;
  getVault(publicId: string): Promise<VaultProjection>;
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
  const now = deps.now ?? (() => new Date());
  const config: VaultServiceConfig = {
    paymentWindowSeconds: deps.config?.paymentWindowSeconds ?? DEFAULT_PAYMENT_WINDOW_SECONDS,
    finalExpiryDeltaMs: deps.config?.finalExpiryDeltaMs ?? DEFAULT_FINAL_EXPIRY_DELTA_MS,
    udtTypeScript: deps.config?.udtTypeScript,
  };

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
    const amountBaseUnits = BigInt(usdCentsToRusdBaseUnits(fees.buyerTotalDueCents));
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
      udtTypeScript: config.udtTypeScript,
    });

    await repo.createInvoice(deal.id, {
      role: 'PAYMENT',
      paymentHash: commitment,
      invoiceString: invoice.invoice_address,
      amountRusdBaseUnits: amountBaseUnits,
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
      data: { paymentHash: commitment, amountRusdBaseUnits: amountBaseUnits.toString() },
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
        amountBaseUnits: BigInt(policy.bondAmountRusdBaseUnits),
        description: `Holdly delivery bond · ${deal.publicId}`,
        paymentWindowSeconds: fundingWindowSeconds,
        finalExpiryDeltaMs: policy.holdPolicy.finalExpiryDeltaMs,
        udtTypeScript: config.udtTypeScript,
        encryptionKey: deps.encryption.key,
        keyVersion: deps.encryption.keyVersion,
      },
      gateway,
    );

    await repo.createInvoice(deal.id, {
      role: 'BOND',
      paymentHash: created.paymentHash,
      invoiceString: created.invoiceAddress,
      amountRusdBaseUnits: BigInt(policy.bondAmountRusdBaseUnits),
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
        bondAmountRusdBaseUnits: policy.bondAmountRusdBaseUnits,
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

    const payment = await gateway.sendPayment({ invoice: buyerInvoice.trim() });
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

  return {
    issuePaymentHold,
    requestBondHold,
    submitDelivery,
    release,
    refund,
    seizeBond,
    payBondToBuyer,
    revealDeliveryKey,
    getVault,
  };
}






