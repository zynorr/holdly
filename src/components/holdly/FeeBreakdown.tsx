import {
  BUYER_FEE_BPS,
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
  DEMO_CONVERSION_LABEL,
} from '../../features/deals/constants';
import { calculateDealFees, formatBpsPercent } from '../../features/deals/money';
import { cn } from '../../lib/utils';
import { Money } from './Money';

interface FeeBreakdownProps {
  grossUsdCents: number;
  mode?: 'full' | 'buyer' | 'creator';
  includeCashout?: boolean;
  showAllocationBar?: boolean;
  /** Buyer-mode total label; settled/refunded screens should not say "due today". */
  buyerTotalLabel?: string;
  className?: string;
}

function LedgerLine({
  label,
  children,
  strong = false,
}: {
  label: string;
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between text-sm">
      <span className={strong ? 'font-semibold text-[#111111]' : 'text-[#535353]'}>{label}</span>
      <span className="ledger-leader" aria-hidden="true" />
      <span className="shrink-0">{children}</span>
    </div>
  );
}

export function FeeBreakdown({
  grossUsdCents,
  mode = 'full',
  includeCashout = true,
  showAllocationBar = false,
  buyerTotalLabel = 'Total due today',
  className,
}: FeeBreakdownProps) {
  const fees = calculateDealFees(grossUsdCents);

  if (mode === 'buyer') {
    return (
      <div className={cn('space-y-3', className)}>
        <LedgerLine label="Project escrow amount">
          <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#111111]" />
        </LedgerLine>
        <LedgerLine label={`Client service fee (${formatBpsPercent(BUYER_FEE_BPS)})`}>
          <Money amountUsdCents={fees.buyerFeeCents} className="text-[#111111]" />
        </LedgerLine>
        <div className="border-t border-dashed border-[#C8C8C4] pt-3">
          <LedgerLine label={buyerTotalLabel} strong>
            <Money amountUsdCents={fees.buyerTotalDueCents} className="text-lg font-bold text-[#6D28D9]" />
          </LedgerLine>
        </div>
      </div>
    );
  }

  if (mode === 'creator') {
    return (
      <div className={cn('space-y-3', className)}>
        <LedgerLine label="Gross project amount">
          <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#111111]" />
        </LedgerLine>
        <LedgerLine label={`Creator escrow fee (${formatBpsPercent(CREATOR_ESCROW_FEE_BPS)})`}>
          <span className="font-mono-tabular text-[#535353]">
            −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
          </span>
        </LedgerLine>
        <div className="border-t border-dashed border-[#C8C8C4] pt-3 space-y-2.5">
          <LedgerLine label="Creator net on approval (RUSD)" strong>
            <Money
              amountUsdCents={fees.creatorNetAfterEscrowCents}
              amountRusdBaseUnits={fees.creatorNetAfterEscrowRusdBaseUnits}
              showRusd
              className="items-end font-semibold text-[#059669]"
            />
          </LedgerLine>
          {includeCashout ? (
            <>
              <LedgerLine label={`Optional M-Pesa cash-out (${formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} of gross)`}>
                <span className="font-mono-tabular text-[#535353]">
                  −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
                </span>
              </LedgerLine>
              <LedgerLine label="Net after M-Pesa cash-out (demo)" strong>
                <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#111111]" />
              </LedgerLine>
            </>
          ) : null}
        </div>
        <p className="text-xs text-[#535353] pt-1">{DEMO_CONVERSION_LABEL}</p>
      </div>
    );
  }

  const creatorNetCents = includeCashout
    ? fees.creatorNetAfterCashoutCents
    : fees.creatorNetAfterEscrowCents;
  const combinedFeesCents = includeCashout
    ? fees.totalFeesWithCashoutCents
    : fees.totalFeesKeepRusdCents;
  const creatorSharePercent =
    fees.buyerTotalDueCents > 0
      ? Math.round((creatorNetCents / fees.buyerTotalDueCents) * 1000) / 10
      : 0;
  const feesSharePercent = Math.max(0, Math.round((100 - creatorSharePercent) * 10) / 10);

  return (
    <div className={cn('space-y-3.5', className)}>
      {showAllocationBar && fees.buyerTotalDueCents > 0 ? (
        <div className="pb-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#535353]">
            <span>
              Creator receives <Money amountUsdCents={creatorNetCents} className="inline font-semibold text-[#111111]" /> net
            </span>
            <span className="font-mono-tabular">
              Combined fees <Money amountUsdCents={combinedFeesCents} className="inline font-medium text-[#111111]" /> ({feesSharePercent}% of checkout total)
            </span>
          </div>
          <div
            className="h-2 w-full bg-[#EBEBE8] overflow-hidden flex border border-[#DCDCD8]"
            aria-hidden="true"
          >
            <div className="h-full bg-[#111111]" style={{ width: `${creatorSharePercent}%` }} />
            <div className="h-full bg-[#6D28D9]" style={{ width: `${feesSharePercent}%` }} />
          </div>
        </div>
      ) : null}

      <LedgerLine label="Project amount (gross)">
        <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#111111]" />
      </LedgerLine>
      <LedgerLine label={`Client service fee (${formatBpsPercent(BUYER_FEE_BPS)})`}>
        <Money amountUsdCents={fees.buyerFeeCents} className="text-[#111111]" />
      </LedgerLine>
      <div className="border-t border-dashed border-[#C8C8C4] pt-3">
        <LedgerLine label="Client pays at checkout" strong>
          <Money amountUsdCents={fees.buyerTotalDueCents} className="font-semibold text-[#111111]" />
        </LedgerLine>
      </div>

      <div className="border-t border-dashed border-[#C8C8C4] pt-3 space-y-2.5">
        <LedgerLine label={`Creator escrow fee (${formatBpsPercent(CREATOR_ESCROW_FEE_BPS)})`}>
          <span className="font-mono-tabular text-[#535353]">
            −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
          </span>
        </LedgerLine>
        <LedgerLine label="Creator receives in RUSD" strong>
          <Money amountUsdCents={fees.creatorNetAfterEscrowCents} className="font-semibold text-[#059669]" />
        </LedgerLine>
        <div className="pt-1">
          <LedgerLine label={`Combined fees (client + escrow, ${fees.keepRusdAllInPercent} of gross)`}>
            <Money amountUsdCents={fees.totalFeesKeepRusdCents} className="text-xs font-medium text-[#111111]" />
          </LedgerLine>
        </div>
      </div>

      {includeCashout ? (
        <div className="border-t border-dashed border-[#C8C8C4] pt-3 space-y-2.5">
          <LedgerLine label={`Optional M-Pesa cash-out (${formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)})`}>
            <span className="font-mono-tabular text-[#535353]">
              −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
            </span>
          </LedgerLine>
          <LedgerLine label="Creator receives after cash-out" strong>
            <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#111111]" />
          </LedgerLine>
          <div className="pt-1">
            <LedgerLine label={`Combined fees (client + escrow + cash-out, ${fees.cashoutAllInPercent} of gross)`}>
              <Money amountUsdCents={fees.totalFeesWithCashoutCents} className="text-xs font-medium text-[#111111]" />
            </LedgerLine>
          </div>
        </div>
      ) : null}

      <p className="text-xs text-[#535353] pt-1">{DEMO_CONVERSION_LABEL}</p>
    </div>
  );
}
