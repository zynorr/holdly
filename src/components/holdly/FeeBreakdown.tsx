import { DEMO_CONVERSION_LABEL } from '../../features/deals/constants';
import { calculateDealFees } from '../../features/deals/money';
import { cn } from '../../lib/utils';
import { Money } from './Money';

interface FeeBreakdownProps {
  grossUsdCents: number;
  mode?: 'full' | 'buyer' | 'creator';
  includeCashout?: boolean;
  showAllocationBar?: boolean;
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
      <span className={strong ? 'font-semibold text-[#14100E]' : 'text-[#574E47]'}>{label}</span>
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
  className,
}: FeeBreakdownProps) {
  const fees = calculateDealFees(grossUsdCents);

  if (mode === 'buyer') {
    return (
      <div className={cn('space-y-3', className)}>
        <LedgerLine label="Project escrow amount">
          <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#14100E]" />
        </LedgerLine>
        <LedgerLine label="Client service fee (4.5%)">
          <Money amountUsdCents={fees.buyerFeeCents} className="text-[#14100E]" />
        </LedgerLine>
        <div className="border-t border-dashed border-[#CBC3B7] pt-3">
          <LedgerLine label="Total due today" strong>
            <Money amountUsdCents={fees.buyerTotalDueCents} className="text-lg font-bold text-[#B33F16]" />
          </LedgerLine>
        </div>
      </div>
    );
  }

  if (mode === 'creator') {
    return (
      <div className={cn('space-y-3', className)}>
        <LedgerLine label="Gross project amount">
          <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#14100E]" />
        </LedgerLine>
        <LedgerLine label="Creator escrow fee (3.0%)">
          <span className="font-mono-tabular text-[#574E47]">
            −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
          </span>
        </LedgerLine>
        <div className="border-t border-dashed border-[#CBC3B7] pt-3 space-y-2.5">
          <LedgerLine label="Released on approval (RUSD)" strong>
            <Money
              amountUsdCents={fees.creatorNetAfterEscrowCents}
              amountRusdBaseUnits={fees.creatorNetAfterEscrowRusdBaseUnits}
              showRusd
              className="items-end font-semibold text-[#146C43]"
            />
          </LedgerLine>
          {includeCashout ? (
            <>
              <LedgerLine label="Optional M-Pesa cash-out (2.0% of gross)">
                <span className="font-mono-tabular text-[#574E47]">
                  −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
                </span>
              </LedgerLine>
              <LedgerLine label="Net after M-Pesa cash-out (demo)" strong>
                <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#14100E]" />
              </LedgerLine>
            </>
          ) : null}
        </div>
        <p className="text-xs text-[#574E47] pt-1">{DEMO_CONVERSION_LABEL}</p>
      </div>
    );
  }

  const creatorSharePercent =
    fees.buyerTotalDueCents > 0
      ? Math.round((fees.creatorNetAfterCashoutCents / fees.buyerTotalDueCents) * 1000) / 10
      : 0;
  const feesSharePercent = Math.max(0, Math.round((100 - creatorSharePercent) * 10) / 10);

  return (
    <div className={cn('space-y-3.5', className)}>
      {showAllocationBar && fees.buyerTotalDueCents > 0 ? (
        <div className="pb-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#574E47]">
            <span>
              Creator receives{' '}
              <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="inline font-semibold text-[#14100E]" />{' '}
              net
            </span>
            <span className="font-mono-tabular">
              Combined fees{' '}
              <Money amountUsdCents={fees.totalFeesWithCashoutCents} className="inline font-medium text-[#14100E]" />{' '}
              (9.5% of gross)
            </span>
          </div>
          <div
            className="h-2.5 w-full rounded-full bg-[#EFECE6] overflow-hidden flex border border-[#14100E]"
            aria-hidden="true"
          >
            <div
              className="h-full bg-[#1C1714] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${creatorSharePercent}%` }}
            />
            <div
              className="h-full bg-[#FFC83D] transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ width: `${feesSharePercent}%` }}
            />
          </div>
        </div>
      ) : null}

      <LedgerLine label="Project amount (gross)">
        <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#14100E]" />
      </LedgerLine>
      <LedgerLine label="Client service fee (4.5%)">
        <Money amountUsdCents={fees.buyerFeeCents} className="text-[#14100E]" />
      </LedgerLine>
      <div className="border-t border-dashed border-[#CBC3B7] pt-3">
        <LedgerLine label="Client pays at checkout" strong>
          <Money amountUsdCents={fees.buyerTotalDueCents} className="font-semibold text-[#14100E]" />
        </LedgerLine>
      </div>

      <div className="border-t border-dashed border-[#CBC3B7] pt-3 space-y-2.5">
        <LedgerLine label="Creator escrow fee (3.0%)">
          <span className="font-mono-tabular text-[#574E47]">
            −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
          </span>
        </LedgerLine>
        <LedgerLine label="Creator receives in RUSD (7.5% all-in)" strong>
          <Money amountUsdCents={fees.creatorNetAfterEscrowCents} className="font-semibold text-[#146C43]" />
        </LedgerLine>
      </div>

      {includeCashout ? (
        <div className="border-t border-dashed border-[#CBC3B7] pt-3 space-y-2.5">
          <LedgerLine label="Optional M-Pesa cash-out (2.0%)">
            <span className="font-mono-tabular text-[#574E47]">
              −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
            </span>
          </LedgerLine>
          <LedgerLine label="Creator receives after cash-out (9.5% all-in)" strong>
            <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#14100E]" />
          </LedgerLine>
          <div className="pt-1">
            <LedgerLine label="Combined fees (client + escrow + cash-out)">
              <Money amountUsdCents={fees.totalFeesWithCashoutCents} className="text-xs font-medium text-[#14100E]" />
            </LedgerLine>
          </div>
        </div>
      ) : null}

      <p className="text-xs text-[#574E47] pt-1">{DEMO_CONVERSION_LABEL}</p>
    </div>
  );
}
