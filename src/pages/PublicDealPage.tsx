import { Link, useParams } from 'react-router-dom';
import { Calendar, Clock, KeyRound, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { BondPanel } from '../components/holdly/BondPanel';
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
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Deal link not found</h1>
        <p className="text-sm text-[#535353]">
          This preview token does not match one of the mock deals.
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
      <div className="space-y-3 border-b border-[#DCDCD8] pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#6D28D9]">
            [Payment request from {deal.creator.name} ({deal.creator.location})]
          </span>
          <StateBadge state={deal.state} />
        </div>
        <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
          {deal.title}
        </h1>
        <p className="text-sm font-mono-tabular text-[#535353]">
          Prepared for {deal.buyer.name} ({deal.buyer.location}) · UI preview — no payment was created
        </p>
      </div>

      {/* Escrow Milestone Stepper */}
      <CustodyStepper state={deal.state} bondBps={deal.bondBps} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Scope & Escrow */}
        <div className="lg:col-span-7 space-y-6">
          <Card>
            <CardHeader className="border-b border-dashed border-[#DCDCD8]">
              <CardTitle>Project scope &amp; schedule</CardTitle>
              <CardDescription>Review deliverables before paying the vault link (demo).</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <p className="text-sm text-[#111111] leading-relaxed">{deal.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <Calendar className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-[#535353]">Delivery deadline</p>
                    <p className="font-medium text-[#111111]">
                      {formatShortDate(deal.deliveryDeadlineIso)} ({deal.deliveryDays} days)
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-[#535353]">Client review window</p>
                    <p className="font-medium text-[#111111]">{deal.reviewWindowHours} hours after delivery</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-dashed border-[#DCDCD8]">
              <CardTitle>How the vault works</CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-[2px] bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#111111]">Funds held until delivery</p>
                  <p className="text-[13px] text-[#535353] mt-0.5 leading-relaxed">
                    Your payment is held until {deal.creator.name} submits the agreed
                    deliverables.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-[2px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#111111]">48-hour review window</p>
                  <p className="text-[13px] text-[#535353] mt-0.5 leading-relaxed">
                    Inspect the files for 48 hours after delivery before approving release or opening
                    a dispute.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-[2px] bg-[#FFF7ED] border border-[#FED7AA] text-[#EA580C] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#111111]">
                    Creator posts a {(deal.bondBps / 100).toFixed(0)}% delivery bond
                  </p>
                  <p className="text-[13px] text-[#535353] mt-0.5 leading-relaxed">
                    {deal.creator.name} funds a separate {formatUsdFromCents(deal.bondAmountUsdCents)} hold
                    invoice. It is not added to your total, and it is lost if the delivery deadline is
                    missed.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-[2px] bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#111111]">Encrypted until settlement</p>
                  <p className="text-[13px] text-[#535353] mt-0.5 leading-relaxed">
                    The deliverable is encrypted with the invoice preimage. You receive that key only
                    after the payment settles, and you can verify it against the commitment first.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="h-8 w-8 rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] text-[#535353] flex items-center justify-center shrink-0">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-[#111111]">Refund path if the hold deadline passes</p>
                  <p className="text-[13px] text-[#535353] mt-0.5 leading-relaxed">
                    If the hold deadline passes without release, the refund path starts and the
                    full checkout amount returns to you. A missed delivery deadline also pays the
                    creator&rsquo;s funded bond to you (demo).
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Elevated Payment Slip & CTA */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="overflow-hidden border-[#111111]">
            <CardHeader className="bg-[#111111] text-white py-5">
              <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#A3A3A3]">
                [Vault payment brief]
              </p>
              <CardTitle className="text-white mt-0.5">Amount due</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />
              {deal.bondBps > 0 ? (
                <p className="text-xs text-[#535353] border-t border-dashed border-[#DCDCD8] pt-3">
                  The {formatUsdFromCents(deal.bondAmountUsdCents)} creator bond is funded
                  separately and is not part of this total.
                </p>
              ) : null}

              <div className="space-y-2 pt-2">
                <Link
                  to={`/d/${deal.token}/pay`}
                  className={buttonClasses('primary', 'lg', 'w-full')}
                >
                  Pay {formattedTotalDue} (demo)
                </Link>
                <p className="text-xs font-mono-tabular text-center text-[#535353]">
                  UI preview — no payment was created. Bond is funded by the creator separately.
                </p>
              </div>

              <div className="border-t border-dashed border-[#DCDCD8] pt-4 text-xs text-[#535353] space-y-2">
                <p>
                  Terms summary: payment held until delivery, a separate creator performance bond,
                  48-hour inspection, release on approval, and a refund-plus-bond path for a missed
                  delivery deadline.
                </p>
                <p>{TESTNET_DISCLAIMER}</p>
              </div>
            </CardContent>
          </Card>

          <BondPanel
            grossUsdCents={deal.amountUsdCents}
            bondBps={deal.bondBps}
            bondState={deal.bondState}
            bondInvoiceState={deal.bondInvoiceState}
            bondFundingDeadlineIso={deal.bondFundingDeadlineIso}
            deliveryKeyCommitment={deal.deliveryKeyCommitment}
            deliveryKeyState={deal.deliveryKeyState}
          />

          <div className="text-center">
            <Link to={`/d/${deal.token}/status`} className="text-xs font-mono-tabular font-medium text-[#6D28D9] hover:underline">
              Preview the client status screen
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
