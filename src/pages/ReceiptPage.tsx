import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { Button, buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { DEMO_CONVERSION_LABEL, TESTNET_DISCLAIMER } from '../features/deals/constants';
import { formatDateTimeUtc, getDealById, isDealState } from '../features/deals/mock-data';
import { calculateDealFees } from '../features/deals/money';

function ReceiptRow({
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

export function ReceiptPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const deal = getDealById(id);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Receipt not found</h1>
        <Link to="/dashboard" className={buttonClasses('primary', 'md')}>
          Back to dashboard
        </Link>
      </div>
    );
  }

  const previewParam = searchParams.get('preview');
  const displayState = isDealState(previewParam) ? previewParam : deal.state;
  const fees = calculateDealFees(deal.amountUsdCents);
  const demoTxHash = deal.demoTxHash ?? `demo_tx_${deal.id.replace('deal-', '')}_preview_0000`;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/deals/${deal.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to deal</span>
        </Link>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print receipt</span>
        </Button>
      </div>

      <Card className="print-receipt overflow-hidden">
        <div className="bg-[#1C1714] text-white px-6 py-4 flex items-center justify-between gap-4 border-b-[1.5px] border-[#14100E]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#FFC83D]" aria-hidden="true" />
            <span className="font-mono-tabular text-xs uppercase tracking-wider text-[#F7F1E8]">
              Holdly Escrow Receipt
            </span>
          </div>
          <span className="font-mono-tabular text-xs border border-white/25 bg-white/10 px-2.5 py-1 rounded-lg text-[#FFC83D]">
            {deal.demoInvoiceRef}
          </span>
        </div>

        <CardHeader className="border-b border-dashed border-[#CBC3B7] bg-[#F8F7F4]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14100E]">
                {deal.title}
              </h1>
              <p className="text-xs font-mono-tabular text-[#574E47] mt-1">
                Issued {formatDateTimeUtc(deal.createdAtIso)}
              </p>
            </div>
            <StateBadge state={displayState} />
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6 text-sm">
          {/* Parties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Creator
              </p>
              <p className="font-semibold text-[#14100E]">{deal.creator.name}</p>
              <p className="text-xs text-[#574E47]">
                {deal.creator.handleOrEmail} · {deal.creator.location}
              </p>
            </div>
            <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Client
              </p>
              <p className="font-semibold text-[#14100E]">{deal.buyer.name}</p>
              <p className="text-xs text-[#574E47]">
                {deal.buyer.handleOrEmail} · {deal.buyer.location}
              </p>
            </div>
          </div>

          {/* Monetary lines */}
          <div className="space-y-3 border-t border-dashed border-[#CBC3B7] pt-5">
            <ReceiptRow label="Project gross amount">
              <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#14100E]" />
            </ReceiptRow>
            <ReceiptRow label="Client service fee (4.5%)">
              <Money amountUsdCents={fees.buyerFeeCents} className="text-[#14100E]" />
            </ReceiptRow>
            <ReceiptRow label="Client total paid (demo)" strong>
              <Money amountUsdCents={fees.buyerTotalDueCents} className="font-semibold text-[#14100E]" />
            </ReceiptRow>
          </div>

          <div className="space-y-3 border-t border-dashed border-[#CBC3B7] pt-5">
            <ReceiptRow label="Creator escrow fee (3.0%)">
              <span className="font-mono-tabular text-[#574E47]">
                −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
              </span>
            </ReceiptRow>
            <ReceiptRow label="Creator net in RUSD" strong>
              <Money
                amountUsdCents={fees.creatorNetAfterEscrowCents}
                amountRusdBaseUnits={fees.creatorNetAfterEscrowRusdBaseUnits}
                showRusd
                className="items-end font-semibold text-[#146C43]"
              />
            </ReceiptRow>
            {deal.cashoutCompleted ? (
              <>
                <ReceiptRow label="M-Pesa cash-out fee (2.0%)">
                  <span className="font-mono-tabular text-[#574E47]">
                    −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
                  </span>
                </ReceiptRow>
                <ReceiptRow label="Creator net after M-Pesa cash-out" strong>
                  <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#14100E]" />
                </ReceiptRow>
              </>
            ) : (
              <ReceiptRow label="Optional M-Pesa cash-out (if selected: 2.0% fee)">
                <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="text-xs text-[#574E47]" />
              </ReceiptRow>
            )}
          </div>

          {/* Demo transaction hash */}
          <div className="border-t border-dashed border-[#CBC3B7] pt-5 space-y-2">
            <p className="text-xs font-medium text-[#14100E]">Demo transaction hash — not on-chain.</p>
            <p className="font-mono-tabular text-xs text-[#574E47] break-all bg-[#F8F7F4] border border-[#CBC3B7] rounded-xl px-3.5 py-2.5">
              {demoTxHash}
            </p>
            <p className="text-xs text-[#574E47] pt-1">
              {DEMO_CONVERSION_LABEL} · {TESTNET_DISCLAIMER}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
