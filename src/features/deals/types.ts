export const DEAL_STATES = [
  'DRAFT',
  'AWAITING_PAYMENT',
  'FUNDS_LOCKED',
  'DELIVERED',
  'DISPUTED',
  'RELEASED',
  'REFUNDED',
  'EXPIRED',
] as const;

export type DealState = (typeof DEAL_STATES)[number];

export type FiberInvoiceState = 'OPEN' | 'RECEIVED' | 'PAID' | 'CANCELLED' | 'EXPIRED';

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
