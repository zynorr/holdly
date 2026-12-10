import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, Clock, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { CustodyStepper } from '../components/holdly/CustodyStepper';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { formatShortDate, getDealByToken } from '../features/deals/mock-data';
import { calculateDealFees, formatUsdFromCents } from '../features/deals/money';
import { getPublicDeal, captureBuyerTokenFromHash, type ApiDeal } from '../lib/api';

function mapApiDeal(deal: ApiDeal) {
  const amountUsdCents = Number(deal.amountMinor);
  const createdAt = new Date(deal.createdAt);
  const deadline = new Date(deal.deadlineAt);
  const deliveryDays = Math.max(1, Math.round((deadline.getTime() - createdAt.getTime()) / 86_400_000));

  return {
    token: deal.publicId,
    title: deal.title,
    description: deal.description,
    amountUsdCents,
    state: deal.status,
    creator: { name: 'Creator', location: 'Identity unavailable in API preview' },
    buyer: { name: deal.buyerName, location: deal.buyerEmail },
    deliveryDeadlineIso: deal.deadlineAt,
    deliveryDays,
    reviewWindowHours: deal.reviewWindowHours,
  };
}

export function PublicDealPage() {
  const { token } = useParams();
  const mockDeal = getDealByToken(token);
  const [apiDeal, setApiDeal] = useState<ApiDeal | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || mockDeal) return;
    // The buyer capability travels in the fragment so it never reaches server logs.
    captureBuyerTokenFromHash(token);
    let cancelled = false;
    getPublicDeal(token)
      .then((result) => {
        if (!cancelled) setApiDeal(result);
      })
      .catch((error: unknown) => {
        if (!cancelled) setApiError(error instanceof Error ? error.message : 'Unable to load this deal.');
      });
    return () => {
      cancelled = true;
    };
  }, [mockDeal, token]);

  const deal = mockDeal ?? (apiDeal ? mapApiDeal(apiDeal) : undefined);
  const isLiveDraft = !mockDeal && Boolean(apiDeal);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Deal link not found</h1>
        <p className="text-sm text-[#574E47]">
          {apiError ?? 'This deal link could not be found.'}
        </p>
        <Link to="/" className={buttonClasses('primary', 'md')}>
          Return to overview
        </Link>
      </div>
    );
  }

  const fees = calculateDealFees(deal.amountUsdCents);
  const formattedTotalDue = formatUsdFromCents(fees.buyerTotalDueCents);
  const showLiveCheckout = isLiveDraft && deal.state === 'AWAITING_PAYMENT';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Transaction Briefing Header */}
      <div className="space-y-3 border-b border-[#CBC3B7] pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B33F16]">
            {isLiveDraft ? 'Live API deal' : `Payment request from ${deal.creator.name} (${deal.creator.location})`}
          </span>
          <StateBadge state={deal.state} />
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
          {deal.title}
        </h1>
        <p className="text-sm font-mono-tabular text-[#574E47]">
          Prepared for {deal.buyer.name} ({deal.buyer.location}) ·{' '}
          {mockDeal
            ? 'Fixture preview — no payment was created'
            : `Live API deal · ${deal.state}`}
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
                    The window starts when the work is delivered. If the buyer neither approves nor
                    disputes, the payment releases to the creator when it ends.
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
                {isLiveDraft ? (
                  <>
                    <Link
                      to={showLiveCheckout ? `/d/${deal.token}/pay` : `/d/${deal.token}/status`}
                      className={buttonClasses('primary', 'lg', 'w-full')}
                    >
                      {showLiveCheckout ? 'Open testnet checkout' : 'Open live deal status'}
                    </Link>
                    <p className="text-xs font-mono-tabular text-center text-[#574E47]">
                      {showLiveCheckout
                        ? 'Fiber hold invoice · CKB testnet only'
                        : 'View the live vault state for this deal'}
                    </p>
                  </>
                ) : (
                  <>
                    <Link to={`/d/${deal.token}/pay`} className={buttonClasses('primary', 'lg', 'w-full')}>
                      Open checkout preview · {formattedTotalDue}
                    </Link>
                    <p className="text-xs font-mono-tabular text-center text-[#574E47]">
                      Fixture preview only — no payment will be charged
                    </p>
                  </>
                )}
              </div>

              <div className="border-t border-dashed border-[#DDD7CE] pt-4 text-xs text-[#574E47] space-y-2">
                <p>
                  Terms summary: funds held until delivery, 48-hour inspection, and release on
                  approval.
                </p>
              </div>
            </CardContent>
          </Card>

          {!isLiveDraft ? (
            <div className="text-center">
              <Link to={`/d/${deal.token}/status`} className="text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline">
                Open client status preview
              </Link>
            </div>
          ) : (
            <div className="text-center">
              <Link to={`/d/${deal.token}/status`} className="text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline">
                Open live deal status
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
