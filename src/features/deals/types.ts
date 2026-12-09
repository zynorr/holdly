export const DEAL_STATES = [
  'DRAFT',
  'AWAITING_PAYMENT',
  'AWAITING_BOND',
  'FUNDS_LOCKED',
  'DELIVERED',
  'DISPUTED',
  'RELEASED',
  'REFUNDED',
  'EXPIRED',
] as const;

export type DealState = (typeof DEAL_STATES)[number];

export type FiberInvoiceState = 'OPEN' | 'RECEIVED' | 'PAID' | 'CANCELLED' | 'EXPIRED';

/**
 * The creator's delivery bond is a second hold invoice, funded separately from
 * the buyer's payment (docs/vault.md §3). `SEIZED` means the bond has been
 * settled to the merchant node; paying the buyer is a separate Fiber payment,
 * so it has its own terminal state.
 */
export type BondState =
  | 'NONE'
  | 'AWAITING_FUNDING'
  | 'FUNDED'
  | 'RETURNED'
  | 'SEIZED'
  | 'SEIZURE_PAID';

/**
 * The buyer's decryption key is the Fiber preimage. The creator commits to it
 * up front through the invoice payment hash, then reveals it at delivery.
 */
export type DeliveryKeyState = 'PENDING' | 'COMMITTED' | 'REVEALED';

export interface DealParty {
  name: string;
  handleOrEmail: string;
  location: string;
}

export interface DealTimelineEvent {
  id: string;
  label: string;
  timestampIso: string;
  actor: 'creator' | 'buyer' | 'system';
  detail: string;
}

export interface DealDelivery {
  deliveredAtIso: string;
  url: string;
  note: string;
  reviewEndsAtIso: string;
  /** Encrypted artifact metadata, committed before the buyer sees any bytes. */
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  encrypted: boolean;
  ciphertextHash: string;
  plaintextHash: string;
}

export interface DealAuditEntry {
  id: string;
  timestampIso: string;
  action: string;
  actor: string;
  note: string;
}

export interface Deal {
  id: string;
  token: string;
  title: string;
  description: string;
  category: 'Design' | 'Illustration' | 'Video' | 'Web';
  state: DealState;
  amountUsdCents: number;
  amountRusdBaseUnits: string;
  creator: DealParty;
  buyer: DealParty;
  createdAtIso: string;
  deliveryDeadlineIso: string;
  deliveryDays: number;
  reviewWindowHours: number;
  fiberInvoiceState: FiberInvoiceState;
  heldTlcExpiryIso: string;
  demoInvoiceRef: string;
  demoTxHash: string | null;
  /** Delivery bond, held separately from the buyer's payment (0 bps = none). */
  bondBps: number;
  bondAmountUsdCents: number;
  bondAmountRusdBaseUnits: string;
  bondState: BondState;
  bondInvoiceState: FiberInvoiceState | null;
  bondFundingDeadlineIso: string | null;
  /** SHA-256 of the creator's 32-byte delivery key (the payment hash). */
  deliveryKeyCommitment: string | null;
  deliveryKeyState: DeliveryKeyState;
  cashoutCompleted: boolean;
  cashoutMpesaRef: string | null;
  delivery: DealDelivery | null;
  disputeReason: string | null;
  closedReason: string | null;
  events: DealTimelineEvent[];
  auditLog: DealAuditEntry[];
}

export interface FeeBreakdownValues {
  grossUsdCents: number;
  grossRusdBaseUnits: string;
  buyerFeeCents: number;
  buyerTotalDueCents: number;
  buyerTotalDueRusdBaseUnits: string;
  creatorEscrowFeeCents: number;
  creatorNetAfterEscrowCents: number;
  creatorNetAfterEscrowRusdBaseUnits: string;
  creatorCashoutFeeCents: number;
  creatorNetAfterCashoutCents: number;
  totalFeesKeepRusdCents: number;
  totalFeesWithCashoutCents: number;
  keepRusdAllInPercent: string;
  cashoutAllInPercent: string;
}
