import { Link, useParams } from 'react-router-dom';
import { Calendar, Clock, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { CustodyStepper } from '../components/holdly/CustodyStepper';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { TESTNET_DISCLAIMER } from '../features/deals/constants';
import { formatShortDate, getDealByToken } from '../features/deals/mock-data';
import { calculateDealFees, formatUsdFromCents } from '../features/deals/money';

export function PublicDealPage() {
  const { token } = useParams();
  const deal = getDealByToken(token);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Deal link not found</h1>
        <p className="text-sm text-[#574E47]">
          This preview token does not match one of the 9 mock deals.
        </p>
        <Link to="/demo" className={buttonClasses('primary', 'md')}>
          Open demo state gallery
        </Link>
      </div>
    );
  }

  const fees = calculateDealFees(deal.amountUsdCents);
  const formattedTotalDue = formatUsdFromCents(fees.buyerTotalDueCents);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Transaction Briefing Header */}
      <div className="space-y-3 border-b border-[#CBC3B7] pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B33F16]">
            Payment request from {deal.creator.name} ({deal.creator.location})
          </span>
          <StateBadge state={deal.state} />
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
          {deal.title}
        </h1>
        <p className="text-sm font-mono-tabular text-[#574E47]">
          Prepared for {deal.buyer.name} ({deal.buyer.location}) · UI preview — no payment was created
        </p>
      </div>

      {/* Custody Milestone Stepper */}
      <CustodyStepper state={deal.state} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Scope & Protection */}
        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader className="border-b border-dashed border-[#DDD7CE]">
              <CardTitle>Project scope &amp; schedule</CardTitle>
              <CardDescription>Review deliverables before funding the escrow link.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <p className="text-sm text-[#14100E] leading-relaxed">{deal.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <Calendar className="h-4 w-4 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-[#574E47]">Delivery deadline</p>
                    <p className="font-medium text-[#14100E]">
                      {formatShortDate(deal.deliveryDeadlineIso)} ({deal.deliveryDays} days)
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-[#574E47]">Client review window</p>
                    <p className="font-medium text-[#14100E]">{deal.reviewWindowHours} hours after delivery</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-dashed border-[#DDD7CE]">
              <CardTitle>How your payment is protected</CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-lg bg-[#FFF0E5] border border-[#F5C7A9] text-[#B33F16] flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#14100E]">Funds held until delivery</p>
                  <p className="text-[13px] text-[#574E47] mt-0.5 leading-relaxed">
                    Your payment stays locked in escrow until {deal.creator.name} submits the agreed
                    deliverables.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-lg bg-[#E7F6EE] border border-[#146C43]/30 text-[#146C43] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#14100E]">48-hour review window</p>
                  <p className="text-[13px] text-[#574E47] mt-0.5 leading-relaxed">
                    Inspect the files for 48 hours after delivery before approving release or opening
                    a dispute.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-lg bg-[#F8F7F4] border border-[#CBC3B7] text-[#574E47] flex items-center justify-center shrink-0">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#14100E]">Refund if not delivered by the deadline</p>
                  <p className="text-[13px] text-[#574E47] mt-0.5 leading-relaxed">
                    If work is not delivered by {formatShortDate(deal.deliveryDeadlineIso)}, the hold
                    cancels and funds return to you.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Elevated Payment Slip & CTA */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="bg-[#1C1714] text-white py-5 border-b-[1.5px] border-[#14100E]">
              <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#FFC83D]">
                Escrow payment brief
              </p>
              <CardTitle className="text-white mt-0.5">Amount due</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />

              <div className="space-y-2 pt-2">
                <Link
                  to={`/d/${deal.token}/pay`}
                  className={buttonClasses('primary', 'lg', 'w-full')}
                >
                  Pay {formattedTotalDue} (demo)
                </Link>
                <p className="text-xs font-mono-tabular text-center text-[#574E47]">
                  UI preview — no payment will be charged
                </p>
              </div>

              <div className="border-t border-dashed border-[#DDD7CE] pt-4 text-xs text-[#574E47] space-y-2">
                <p>
                  Terms summary: funds held until delivery, 48-hour inspection, and release on
                  approval.
                </p>
                <p>{TESTNET_DISCLAIMER}</p>
              </div>
            </CardContent>
          </Card>

          <div className="text-center">
            <Link to={`/d/${deal.token}/status`} className="text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline">
              Already funded? View client status preview
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
