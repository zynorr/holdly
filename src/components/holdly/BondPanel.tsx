import { KeyRound, ShieldCheck, Lock, AlertTriangle, RotateCcw } from 'lucide-react';
import { calculateVaultTotals } from '../../features/deals/bond';
import { formatUsdFromCents } from '../../features/deals/money';
import type {
  BondState,
  DeliveryKeyState,
  FiberInvoiceState,
} from '../../features/deals/types';
import { cn } from '../../lib/utils';
import { Money } from './Money';

interface BondPanelProps {
  grossUsdCents: number;
  bondBps: number;
  bondState: BondState;
  bondInvoiceState: FiberInvoiceState | null;
  bondFundingDeadlineIso: string | null;
  deliveryKeyCommitment: string | null;
  deliveryKeyState: DeliveryKeyState;
  className?: string;
}

const BOND_META: Record<BondState, { label: string; classes: string; icon: typeof Lock }> = {
  NONE: {
    label: 'No bond',
    classes: 'bg-[#EBEBE8] text-[#535353] border-[#C8C8C4]',
    icon: ShieldCheck,
  },
  AWAITING_FUNDING: {
    label: 'Awaiting funding',
    classes: 'bg-[#FFF7ED] text-[#9A3412] border-[#EA580C]/35',
    icon: AlertTriangle,
  },
  FUNDED: {
    label: 'Bond held',
    classes: 'bg-[#F5F3FF] text-[#5B21B6] border-[#6D28D9]/35',
    icon: Lock,
  },
  RETURNED: {
    label: 'Returned to creator',
    classes: 'bg-[#ECFDF5] text-[#047857] border-[#059669]/35',
    icon: RotateCcw,
  },
  SEIZED: {
    label: 'Seized · payout pending',
    classes: 'bg-[#FEF2F2] text-[#B91C1C] border-[#DC2626]/35',
    icon: AlertTriangle,
  },
  SEIZURE_PAID: {
    label: 'Seized · paid to client',
    classes: 'bg-[#FEF2F2] text-[#B91C1C] border-[#DC2626]/35',
    icon: RotateCcw,
  },
};

const KEY_META: Record<DeliveryKeyState, { label: string; detail: string; classes: string }> = {
  PENDING: {
    label: 'Key pending',
    detail: 'The key is submitted at delivery. Delivery cannot settle until it is.',
    classes: 'text-[#92400E]',
  },
  COMMITTED: {
    label: 'Key verified',
    detail: 'The submitted key hashes to the invoice commitment and is stored encrypted.',
    classes: 'text-[#5B21B6]',
  },
  REVEALED: {
    label: 'Key revealed',
    detail: 'Settlement succeeded; the buyer can verify and decrypt the deliverable.',
    classes: 'text-[#047857]',
  },
};

function formatDeadline(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  });
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

export function BondPanel({
  grossUsdCents,
  bondBps,
  bondState,
  bondInvoiceState,
  bondFundingDeadlineIso,
  deliveryKeyCommitment,
  deliveryKeyState,
  className,
}: BondPanelProps) {
  const totals = calculateVaultTotals(grossUsdCents, bondBps);
  const bondMeta =
    bondBps > 0 && bondState === 'NONE'
      ? {
          label: 'Not funded yet',
          classes: 'bg-[#F5F5F5] text-[#535353] border-[#DCDCD8]',
          icon: ShieldCheck,
        }
      : BOND_META[bondState];
  const BondIcon = bondMeta.icon;
  const keyMeta = KEY_META[deliveryKeyState];

  return (
    <section
      className={cn(
        'rounded-[2px] bg-white border border-[#DCDCD8] holdly-card-shadow',
        className,
      )}
      aria-label="Holdly Vault terms"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#DCDCD8] px-5 py-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#111111] mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
              Holdly Vault
            </p>
            <h2 className="text-sm font-semibold text-[#111111] mt-0.5">
              {totals.bondRequired
                ? `Delivery bond · ${(bondBps / 100).toFixed(0)}% of the deal`
                : 'No delivery bond on this deal'}
            </h2>
          </div>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-xs font-mono-tabular font-medium',
            bondMeta.classes,
          )}
        >
          <BondIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {bondMeta.label}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#DCDCD8]">
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
            Buyer checkout
          </p>
          <p className="mt-1 text-lg font-semibold text-[#111111]">
            <Money amountUsdCents={totals.buyerTotalDueCents} />
          </p>
          <p className="mt-1 text-xs text-[#535353]">Bond is not added to this amount.</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
            Creator bond, held separately
          </p>
          <p className="mt-1 text-lg font-semibold text-[#5B21B6]">
            <Money amountUsdCents={totals.bondAmountCents} />
          </p>
          <p className="mt-1 text-xs text-[#535353]">
            {bondInvoiceState ? `Bond invoice ${bondInvoiceState}` : 'Second Fiber hold invoice'}
          </p>
        </div>
      </div>

      {totals.bondRequired ? (
        <div className="border-t border-dashed border-[#DCDCD8] px-5 py-3 text-xs text-[#535353] flex flex-wrap items-center justify-between gap-2">
          <span>
            {bondState === 'SEIZURE_PAID' || bondState === 'SEIZED' ? (
              <>
                Deadline missed — the client received{' '}
                <strong className="text-[#B91C1C]">
                  {formatUsdFromCents(totals.buyerRefundPlusBondCents)}
                </strong>{' '}
                back in total: the checkout refund plus the seized bond.
              </>
            ) : bondState === 'RETURNED' ? (
              <>
                The{' '}
                <strong className="text-[#047857]">
                  {formatUsdFromCents(totals.bondAmountCents)}
                </strong>{' '}
                bond was returned to the creator; no seizure payout applied.
              </>
            ) : (
              <>
                If the creator misses the delivery deadline with no delivery, the client receives{' '}
                <strong className="text-[#B91C1C]">
                  {formatUsdFromCents(totals.buyerRefundPlusBondCents)}
                </strong>{' '}
                back in total.
              </>
            )}
          </span>
          {bondState === 'AWAITING_FUNDING' && bondFundingDeadlineIso ? (
            <span className="font-mono-tabular text-[#9A3412]">
              Fund by {formatDeadline(bondFundingDeadlineIso)} UTC
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="border-t border-dashed border-[#DCDCD8] px-5 py-4 space-y-2">
        <div className="flex items-start gap-2.5">
          <KeyRound className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-[#111111]">Deliverable key commitment</p>
              <span className={cn('text-xs font-mono-tabular font-medium', keyMeta.classes)}>
                {keyMeta.label}
              </span>
            </div>
            {deliveryKeyCommitment ? (
              <p
                className="mt-0.5 font-mono-tabular text-xs text-[#535353] break-all"
                title={deliveryKeyCommitment}
              >
                {shortHash(deliveryKeyCommitment)}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-[#737373]">
                Set when the escrow link is created.
              </p>
            )}
            <p className="mt-1 text-xs text-[#535353] leading-relaxed">{keyMeta.detail}</p>
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-[#737373] border-t border-dashed border-[#DCDCD8] pt-2">
          The Fiber invoice commits to SHA-256 of a 32-byte key. That same key decrypts the
          AES-256-GCM deliverable. The client receives it only after settlement; the bond is a
          performance bond, not insurance.
        </p>
      </div>
    </section>
  );
}
