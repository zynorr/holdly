import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { Button, buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import {
  BUYER_FEE_BPS,
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
  DEMO_CONVERSION_LABEL,
  TESTNET_DISCLAIMER,
} from '../features/deals/constants';
import { formatDateTimeUtc, getDealById, isDealState } from '../features/deals/mock-data';
import { calculateDealFees, formatBpsPercent } from '../features/deals/money';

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
      <span className={strong ? 'font-semibold text-[#111111]' : 'text-[#535353]'}>{label}</span>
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
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Receipt not found</h1>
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
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to deal</span>
        </Link>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print demo receipt</span>
        </Button>
      </div>

      <Card className="print-receipt overflow-hidden border-[#111111]">
        <div className="bg-[#111111] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
            <span className="font-mono-tabular text-xs uppercase tracking-wider text-[#F5F5F5]">
              [Holdly demo receipt]
            </span>
          </div>
          <span className="font-mono-tabular text-xs border border-white/25 px-2.5 py-1 rounded-[2px] text-[#F5F5F5]">
            {deal.demoInvoiceRef}
          </span>
        </div>

        <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#F5F5F5]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-condensed uppercase text-3xl sm:text-4xl text-[#111111]">
                {deal.title}
              </h1>
              <p className="text-xs font-mono-tabular text-[#535353] mt-1">
                Issued {formatDateTimeUtc(deal.createdAtIso)}
              </p>
              <p className="text-xs font-mono-tabular font-medium text-[#B45309] mt-1">
                UI preview — no payment was created.
              </p>
            </div>
            <StateBadge state={displayState} />
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6 text-sm">
          {/* Parties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#535353]">
                [Creator]
              </p>
              <p className="font-semibold text-[#111111]">{deal.creator.name}</p>
              <p className="text-xs text-[#535353]">
                {deal.creator.handleOrEmail} · {deal.creator.location}
              </p>
            </div>
            <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#535353]">
                [Client]
              </p>
              <p className="font-semibold text-[#111111]">{deal.buyer.name}</p>
              <p className="text-xs text-[#535353]">
                {deal.buyer.handleOrEmail} · {deal.buyer.location}
              </p>
            </div>
          </div>

          {/* Monetary lines */}
          <div className="space-y-3 border-t border-dashed border-[#DCDCD8] pt-5">
            <ReceiptRow label="Project gross amount">
              <Money amountUsdCents={fees.grossUsdCents} className="font-medium text-[#111111]" />
            </ReceiptRow>
            <ReceiptRow label={`Client service fee (${formatBpsPercent(BUYER_FEE_BPS)})`}>
              <Money amountUsdCents={fees.buyerFeeCents} className="text-[#111111]" />
            </ReceiptRow>
            <ReceiptRow label="Client total paid (demo)" strong>
              <Money amountUsdCents={fees.buyerTotalDueCents} className="font-semibold text-[#111111]" />
            </ReceiptRow>
            {deal.bondBps > 0 ? (
              <ReceiptRow
                label={`Creator delivery bond (${(deal.bondBps / 100).toFixed(0)}%, funded separately)`}
              >
                <Money amountUsdCents={deal.bondAmountUsdCents} className="text-[#5B21B6]" />
              </ReceiptRow>
            ) : null}
            {deal.bondBps > 0 ? (
              <p className="text-xs text-[#535353] leading-relaxed pt-1">
                The delivery bond is not part of the client total. It is returned to the creator on
                approval and paid to the client if the delivery deadline is missed.
              </p>
            ) : null}
          </div>

          <div className="space-y-3 border-t border-dashed border-[#DCDCD8] pt-5">
            <ReceiptRow label={`Creator escrow fee (${formatBpsPercent(CREATOR_ESCROW_FEE_BPS)})`}>
              <span className="font-mono-tabular text-[#535353]">
                −<Money amountUsdCents={fees.creatorEscrowFeeCents} className="inline" />
              </span>
            </ReceiptRow>
            <ReceiptRow label="Creator net in RUSD (demo)" strong>
              <Money
                amountUsdCents={fees.creatorNetAfterEscrowCents}
                amountRusdBaseUnits={fees.creatorNetAfterEscrowRusdBaseUnits}
                showRusd
                className="items-end font-semibold text-[#059669]"
              />
            </ReceiptRow>
            {deal.cashoutCompleted ? (
              <>
                <ReceiptRow label={`M-Pesa cash-out fee (${formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)})`}>
                  <span className="font-mono-tabular text-[#535353]">
                    −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
                  </span>
                </ReceiptRow>
                <ReceiptRow label="Creator net after M-Pesa cash-out" strong>
                  <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#111111]" />
                </ReceiptRow>
              </>
            ) : (
              <ReceiptRow label={`Optional M-Pesa cash-out (if selected: ${formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} fee)`}>
                <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="text-xs text-[#535353]" />
              </ReceiptRow>
            )}
          </div>

          {/* Demo transaction hash */}
          <div className="border-t border-dashed border-[#DCDCD8] pt-5 space-y-2">
            <p className="text-xs font-medium text-[#111111]">Demo transaction hash — not on-chain.</p>
            <p className="font-mono-tabular text-xs text-[#535353] break-all bg-[#F5F5F5] border border-[#DCDCD8] rounded-[2px] px-3 py-2.5">
              {demoTxHash}
            </p>
            <p className="text-xs text-[#535353] pt-1">
              {DEMO_CONVERSION_LABEL} · {TESTNET_DISCLAIMER}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
