import { REVIEW_WINDOW_HOURS } from './constants';
import { calculateDealFees, usdCentsToRusdBaseUnits } from './money';
import { DEAL_STATES, type Deal, type DealState } from './types';

// TODO(integration): Replace local mock fixtures with PostgreSQL / Prisma queries once Gate 0 closes.
export const MOCK_DEALS: Deal[] = [
  {
    id: 'deal-northstar',
    token: 'tok-northstar-draft',
    title: 'Brand identity for Northstar Studio',
    description:
      'Logo suite, colour palette, typography rules, and a 12-page brand usage guide delivered as Figma + SVG package.',
    category: 'Design',
    state: 'DRAFT',
    amountUsdCents: 75_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(75_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Hannah Lindqvist — Northstar Studio',
      handleOrEmail: 'hannah@northstar.example',
      location: 'London, UK',
    },
    createdAtIso: '2026-11-28T09:00:00Z',
    deliveryDeadlineIso: '2026-12-08T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'OPEN',
    heldTlcExpiryIso: '2026-12-10T17:00:00Z',
    demoInvoiceRef: 'demo_inv_northstar_01',
    demoTxHash: null,
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: null,
    events: [
      {
        id: 'ev-ns-1',
        label: 'Draft created',
        timestampIso: '2026-11-28T09:00:00Z',
        actor: 'creator',
        detail: 'Escrow link drafted for $750.00. Not yet sent to client.',
      },
    ],
    auditLog: [
      {
        id: 'aud-ns-1',
        timestampIso: '2026-11-28T09:00:00Z',
        action: 'DEAL_DRAFTED',
        actor: 'creator:wanjiku',
        note: 'Local preview fixture; no Fiber hold invoice requested.',
      },
    ],
  },
  {
    id: 'deal-fjord',
    token: 'tok-fjord-await',
    title: 'Landing page for Fjord & Co.',
    description:
      'Responsive marketing landing page (desktop + mobile) with custom hero illustrations and clean handoff package.',
    category: 'Web',
    state: 'AWAITING_PAYMENT',
    amountUsdCents: 100_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(100_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Marcus Bennett — Fjord & Co.',
      handleOrEmail: 'marcus@fjordco.example',
      location: 'Toronto, Canada',
    },
    createdAtIso: '2026-11-29T10:15:00Z',
    deliveryDeadlineIso: '2026-12-09T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'OPEN',
    heldTlcExpiryIso: '2026-12-11T17:00:00Z',
    demoInvoiceRef: 'demo_inv_fjord_02',
    demoTxHash: null,
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: null,
    events: [
      {
        id: 'ev-fj-1',
        label: 'Deal link created',
        timestampIso: '2026-11-29T10:15:00Z',
        actor: 'creator',
        detail: 'Prepared $1,000.00 scope with 5-day delivery deadline.',
      },
      {
        id: 'ev-fj-2',
        label: 'Link shared with client',
        timestampIso: '2026-11-29T10:20:00Z',
        actor: 'system',
        detail: 'Waiting for Marcus Bennett to complete checkout.',
      },
    ],
    auditLog: [
      {
        id: 'aud-fj-1',
        timestampIso: '2026-11-29T10:15:00Z',
        action: 'LINK_ISSUED',
        actor: 'system',
        note: 'Simulated invoice state OPEN.',
      },
    ],
  },
  {
    id: 'deal-longway',
    token: 'tok-longway-locked',
    title: 'Podcast cover art for The Long Way',
    description:
      'Square 3000px podcast cover artwork plus 3 episode title card templates in layered source files.',
    category: 'Illustration',
    state: 'FUNDS_LOCKED',
    amountUsdCents: 45_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(45_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Claire Morales — The Long Way',
      handleOrEmail: 'claire@thelongway.example',
      location: 'Austin, USA',
    },
    createdAtIso: '2026-11-30T08:30:00Z',
    deliveryDeadlineIso: '2026-12-06T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'RECEIVED',
    heldTlcExpiryIso: '2026-12-08T17:00:00Z',
    demoInvoiceRef: 'demo_inv_longway_03',
    demoTxHash: 'demo_tx_03a8f2c19b40e712',
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: null,
    events: [
      {
        id: 'ev-lw-1',
        label: 'Deal link created',
        timestampIso: '2026-11-30T08:30:00Z',
        actor: 'creator',
        detail: 'Scope set at $450.00 with 48-hour client review window.',
      },
      {
        id: 'ev-lw-2',
        label: 'Client paid & funds held',
        timestampIso: '2026-11-30T14:12:00Z',
        actor: 'buyer',
        detail: 'Client paid $470.25 (demo); $450.00 principal held until delivery.',
      },
    ],
    auditLog: [
      {
        id: 'aud-lw-1',
        timestampIso: '2026-11-30T14:12:00Z',
        action: 'HOLD_INVOICE_ACCEPTED',
        actor: 'system:demo',
        note: 'Mock Fiber state moved OPEN -> RECEIVED.',
      },
    ],
  },
  {
    id: 'deal-kite',
    token: 'tok-kite-delivered',
    title: 'Social launch kit for Kite Health',
    description:
      '15 social announcement templates, launch carousel, and editable Canva/Figma kit for product launch week.',
    category: 'Design',
    state: 'DELIVERED',
    amountUsdCents: 80_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(80_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Daniel Osei — Kite Health',
      handleOrEmail: 'daniel@kitehealth.example',
      location: 'Amsterdam, Netherlands',
    },
    createdAtIso: '2026-11-26T11:00:00Z',
    deliveryDeadlineIso: '2026-12-03T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'RECEIVED',
    heldTlcExpiryIso: '2026-12-06T17:00:00Z',
    demoInvoiceRef: 'demo_inv_kite_04',
    demoTxHash: 'demo_tx_04e19c88a2b3f001',
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: {
      deliveredAtIso: '2026-12-02T13:45:00Z',
      url: 'https://demo.holdly.test/files/kite-health-launch-kit',
      note: 'Uploaded all 15 templates in PNG + editable Figma source with font license notes.',
      reviewEndsAtIso: '2026-12-04T13:45:00Z',
    },
    disputeReason: null,
    closedReason: null,
    events: [
      {
        id: 'ev-kh-1',
        label: 'Deal link created',
        timestampIso: '2026-11-26T11:00:00Z',
        actor: 'creator',
        detail: 'Project scoped at $800.00.',
      },
      {
        id: 'ev-kh-2',
        label: 'Payment locked (demo)',
        timestampIso: '2026-11-26T16:20:00Z',
        actor: 'buyer',
        detail: 'Client paid $836.00 (demo); $800.00 principal held.',
      },
      {
        id: 'ev-kh-3',
        label: 'Work delivered',
        timestampIso: '2026-12-02T13:45:00Z',
        actor: 'creator',
        detail: 'Delivery link submitted. 48-hour review window started.',
      },
    ],
    auditLog: [
      {
        id: 'aud-kh-1',
        timestampIso: '2026-12-02T13:45:00Z',
        action: 'DELIVERY_SUBMITTED',
        actor: 'creator:wanjiku',
        note: '48-hour review timer active before automatic release check.',
      },
    ],
  },
  {
    id: 'deal-atlas',
    token: 'tok-atlas-disputed',
    title: 'Motion graphics for Atlas Travel',
    description:
      '45-second explainer loop and 3 vertical cutdowns for paid social with clean sound stems.',
    category: 'Video',
    state: 'DISPUTED',
    amountUsdCents: 95_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(95_000),
    creator: {
      name: 'Brian Ochieng',
      handleOrEmail: 'brian@ochiengmotion.example',
      location: 'Kisumu, Kenya',
    },
    buyer: {
      name: 'Sophie Taylor — Atlas Travel',
      handleOrEmail: 'sophie@atlastravel.example',
      location: 'Sydney, Australia',
    },
    createdAtIso: '2026-11-20T09:10:00Z',
    deliveryDeadlineIso: '2026-11-27T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'RECEIVED',
    heldTlcExpiryIso: '2026-12-09T17:00:00Z',
    demoInvoiceRef: 'demo_inv_atlas_05',
    demoTxHash: 'demo_tx_05b77d4109fa220c',
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: {
      deliveredAtIso: '2026-11-26T15:00:00Z',
      url: 'https://demo.holdly.test/files/atlas-motion-cutdowns',
      note: 'Delivered 16:9 master plus 3 vertical exports in ProRes and MP4.',
      reviewEndsAtIso: '2026-11-28T15:00:00Z',
    },
    disputeReason: 'Client requested 9:16 safe-zone caption adjustments on two cutdowns before approval.',
    closedReason: null,
    events: [
      {
        id: 'ev-at-1',
        label: 'Payment locked (demo)',
        timestampIso: '2026-11-20T14:00:00Z',
        actor: 'buyer',
        detail: 'Client paid $992.75 (demo); $950.00 principal held.',
      },
      {
        id: 'ev-at-2',
        label: 'Work delivered',
        timestampIso: '2026-11-26T15:00:00Z',
        actor: 'creator',
        detail: 'Master and vertical exports submitted.',
      },
      {
        id: 'ev-at-3',
        label: 'Dispute opened',
        timestampIso: '2026-11-27T11:30:00Z',
        actor: 'buyer',
        detail: 'Release and refund are paused while the dispute is reviewed (demo).',
      },
    ],
    auditLog: [
      {
        id: 'aud-at-1',
        timestampIso: '2026-11-27T11:30:00Z',
        action: 'DISPUTE_OPENED',
        actor: 'buyer:sophie',
        note: 'Hold invoice settlement paused pending manual review.',
      },
    ],
  },
  {
    id: 'deal-sable',
    token: 'tok-sable-released',
    title: 'Pitch deck for Sable Ventures',
    description:
      '18-slide investor deck redesign, custom market diagrams, and clean Google Slides + PDF exports.',
    category: 'Design',
    state: 'RELEASED',
    amountUsdCents: 60_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(60_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Liam Carter — Sable Ventures',
      handleOrEmail: 'liam@sableventures.example',
      location: 'New York, USA',
    },
    createdAtIso: '2026-11-12T10:00:00Z',
    deliveryDeadlineIso: '2026-11-18T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'PAID',
    heldTlcExpiryIso: '2026-11-21T17:00:00Z',
    demoInvoiceRef: 'demo_inv_sable_06',
    demoTxHash: 'demo_tx_06f49e108d5a4c93',
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: {
      deliveredAtIso: '2026-11-16T16:10:00Z',
      url: 'https://demo.holdly.test/files/sable-pitch-deck-v2',
      note: 'Final 18-slide deck and vector icon pack uploaded.',
      reviewEndsAtIso: '2026-11-18T16:10:00Z',
    },
    disputeReason: null,
    closedReason: 'Approved by client; $582.00 released in RUSD (demo).',
    events: [
      {
        id: 'ev-sb-1',
        label: 'Payment locked (demo)',
        timestampIso: '2026-11-12T15:30:00Z',
        actor: 'buyer',
        detail: 'Client paid $627.00 (demo); $600.00 principal held.',
      },
      {
        id: 'ev-sb-2',
        label: 'Work delivered',
        timestampIso: '2026-11-16T16:10:00Z',
        actor: 'creator',
        detail: 'Deliverables submitted for 48-hour review.',
      },
      {
        id: 'ev-sb-3',
        label: 'Approved & released',
        timestampIso: '2026-11-17T09:45:00Z',
        actor: 'buyer',
        detail: '$582.00 released to creator in RUSD (demo).',
      },
    ],
    auditLog: [
      {
        id: 'aud-sb-1',
        timestampIso: '2026-11-17T09:45:00Z',
        action: 'HOLD_INVOICE_SETTLED',
        actor: 'buyer:liam',
        note: 'Simulated Fiber state PAID; preimage revealed in demo.',
      },
    ],
  },
  {
    id: 'deal-greenline',
    token: 'tok-greenline-refunded',
    title: 'Website redesign for Greenline',
    description:
      '5-page Webflow redesign for climate logistics startup with mobile breakpoints.',
    category: 'Web',
    state: 'REFUNDED',
    amountUsdCents: 90_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(90_000),
    creator: {
      name: 'Amina Hassan',
      handleOrEmail: 'amina@hassanweb.example',
      location: 'Mombasa, Kenya',
    },
    buyer: {
      name: 'Noah Patel — Greenline',
      handleOrEmail: 'noah@greenline.example',
      location: 'Manchester, UK',
    },
    createdAtIso: '2026-11-05T08:00:00Z',
    deliveryDeadlineIso: '2026-11-12T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'CANCELLED',
    heldTlcExpiryIso: '2026-11-14T17:00:00Z',
    demoInvoiceRef: 'demo_inv_greenline_07',
    demoTxHash: 'demo_tx_07c92a5511de8014',
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: 'Hold deadline elapsed without release; the hold was cancelled and the $940.50 full checkout amount returned (demo).',
    events: [
      {
        id: 'ev-gl-1',
        label: 'Payment locked (demo)',
        timestampIso: '2026-11-05T13:20:00Z',
        actor: 'buyer',
        detail: 'Client paid $940.50 (demo); $900.00 principal held.',
      },
      {
        id: 'ev-gl-2',
        label: 'Delivery deadline elapsed',
        timestampIso: '2026-11-12T17:00:00Z',
        actor: 'system',
        detail: 'No delivery submitted before the delivery deadline; the hold remained open through the 48-hour review window.',
      },
      {
        id: 'ev-gl-3',
        label: 'Hold deadline elapsed — full checkout amount returned to client',
        timestampIso: '2026-11-14T16:00:00Z',
        actor: 'system',
        detail: 'The hold deadline passed without release; the $940.50 full checkout amount was returned to the client (demo).',
      },
    ],
    auditLog: [
      {
        id: 'aud-gl-1',
        timestampIso: '2026-11-14T16:00:00Z',
        action: 'HOLD_INVOICE_CANCELLED',
        actor: 'system:expiry-check',
        note: 'Simulated Fiber state CANCELLED; full checkout amount returned to client.',
      },
    ],
  },
  {
    id: 'deal-moss',
    token: 'tok-moss-expired',
    title: 'Illustration set for Moss & Co.',
    description:
      'Set of 6 spot illustrations in SVG and high-res PNG for botanical packaging.',
    category: 'Illustration',
    state: 'EXPIRED',
    amountUsdCents: 30_000,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(30_000),
    creator: {
      name: 'Wanjiku Kamau',
      handleOrEmail: 'wanjiku@kamau.design',
      location: 'Nairobi, Kenya',
    },
    buyer: {
      name: 'Elena Rostova — Moss & Co.',
      handleOrEmail: 'elena@mossco.example',
      location: 'Berlin, Germany',
    },
    createdAtIso: '2026-11-01T09:00:00Z',
    deliveryDeadlineIso: '2026-11-08T17:00:00Z',
    deliveryDays: 5,
    reviewWindowHours: REVIEW_WINDOW_HOURS,
    fiberInvoiceState: 'EXPIRED',
    heldTlcExpiryIso: '2026-11-04T09:00:00Z',
    demoInvoiceRef: 'demo_inv_moss_08',
    demoTxHash: null,
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: 'Payment link expired before the client funded the escrow.',
    events: [
      {
        id: 'ev-ms-1',
        label: 'Deal link created',
        timestampIso: '2026-11-01T09:00:00Z',
        actor: 'creator',
        detail: 'Prepared $300.00 link for Moss & Co.',
      },
      {
        id: 'ev-ms-2',
        label: 'Payment link expired',
        timestampIso: '2026-11-04T09:00:00Z',
        actor: 'system',
        detail: 'Unfunded link closed automatically.',
      },
    ],
    auditLog: [
      {
        id: 'aud-ms-1',
        timestampIso: '2026-11-04T09:00:00Z',
        action: 'INVOICE_EXPIRED',
        actor: 'system:demo',
        note: 'Simulated Fiber state EXPIRED; no funds moved.',
      },
    ],
  },
];

export function isDealState(value: string | null | undefined): value is DealState {
  if (!value) return false;
  return (DEAL_STATES as readonly string[]).includes(value);
}

export function getDealById(id: string | undefined): Deal | undefined {
  if (!id) return undefined;
  return MOCK_DEALS.find((deal) => deal.id === id);
}

export function getDealByToken(token: string | undefined): Deal | undefined {
  if (!token) return undefined;
  return MOCK_DEALS.find((deal) => deal.token === token);
}

export interface DashboardSummary {
  heldNowUsdCents: number;
  releasedUsdCents: number;
  awaitingPaymentUsdCents: number;
  heldCount: number;
  releasedCount: number;
  awaitingCount: number;
}

export function computeDashboardSummary(deals: readonly Deal[]): DashboardSummary {
  let heldNowUsdCents = 0;
  let releasedUsdCents = 0;
  let awaitingPaymentUsdCents = 0;
  let heldCount = 0;
  let releasedCount = 0;
  let awaitingCount = 0;

  for (const deal of deals) {
    if (deal.state === 'FUNDS_LOCKED' || deal.state === 'DELIVERED' || deal.state === 'DISPUTED') {
      heldNowUsdCents += deal.amountUsdCents;
      heldCount += 1;
    } else if (deal.state === 'RELEASED') {
      const fees = calculateDealFees(deal.amountUsdCents);
      releasedUsdCents += fees.creatorNetAfterEscrowCents;
      releasedCount += 1;
    } else if (deal.state === 'AWAITING_PAYMENT') {
      awaitingPaymentUsdCents += deal.amountUsdCents;
      awaitingCount += 1;
    }
  }

  return {
    heldNowUsdCents,
    releasedUsdCents,
    awaitingPaymentUsdCents,
    heldCount,
    releasedCount,
    awaitingCount,
  };
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTimeUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  })} UTC`;
}
