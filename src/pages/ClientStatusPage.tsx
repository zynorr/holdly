import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Hourglass,
  Lock,
  PackageCheck,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { CustodyStepper } from '../components/holdly/CustodyStepper';
import { DealTimeline } from '../components/holdly/DealTimeline';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { EncryptedDeliveryCard } from '../components/holdly/EncryptedDeliveryCard';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { Money } from '../components/holdly/Money';
import { PreviewStateSwitcher } from '../components/holdly/PreviewStateSwitcher';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { formatShortDate, getDealByToken, isDealState } from '../features/deals/mock-data';
import { calculateDealFees } from '../features/deals/money';
import type { DealState } from '../features/deals/types';

export function ClientStatusPage() {
  const { token } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const deal = getDealByToken(token);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Deal status not found</h1>
        <Link to="/demo" className={buttonClasses('primary', 'md')}>
          Open demo state gallery
        </Link>
      </div>
    );
  }

  const previewParam = searchParams.get('preview');
  const activeState: DealState = isDealState(previewParam) ? previewParam : deal.state;
  const fees = calculateDealFees(deal.amountUsdCents);
  const demoTxHash = deal.demoTxHash ?? `demo_tx_${deal.id.replace('deal-', '')}_preview_0000`;

  const setPreviewState = (nextState: DealState) => {
    setSearchParams({ preview: nextState });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/d/${deal.token}`}
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to deal request</span>
        </Link>
        <Link
          to={`/deals/${deal.id}?preview=${activeState}`}
          className="text-xs font-mono-tabular font-medium text-[#B33F16] hover:underline"
        >
          View creator perspective
        </Link>
      </div>

      <div className="space-y-1.5 border-b border-[#CBC3B7] pb-6">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B33F16]">
          Escrow status · {deal.creator.name} → {deal.buyer.name}
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
          {deal.title}
        </h1>
      </div>

      {/* Preview banner */}
      <div
        role="status"
        className="rounded-xl bg-[#FEF3C7] border border-[#D97706] px-4 py-2.5 text-xs font-mono-tabular text-[#92400E] flex flex-wrap items-center justify-between gap-2"
      >
        <span className="font-medium">Preview state — not a real deal ({activeState})</span>
        <span>UI preview — no payment was created</span>
      </div>

      <CustodyStepper state={activeState} />

      <PreviewStateSwitcher
        currentState={activeState}
        onSelectState={setPreviewState}
        label="Preview client deal state"
      />

      {/* State-specific primary card */}
      {activeState === 'DRAFT' || activeState === 'AWAITING_PAYMENT' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle>Waiting for client payment</CardTitle>
                <CardDescription>
                  {deal.title} · Prepared by {deal.creator.name}
                </CardDescription>
              </div>
              <StateBadge state={activeState} />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <p className="text-sm text-[#574E47]">
              Funds are not held yet. Proceed to mock checkout to preview how payment locking works.
            </p>
            <Link to={`/d/${deal.token}/pay`} className={buttonClasses('primary', 'md')}>
              Go to mock checkout
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'FUNDS_LOCKED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#FFF0E5]/70 rounded-t-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>
                    Payment secured. {deal.creator.name} has until{' '}
                    {formatShortDate(deal.deliveryDeadlineIso)} to deliver.
                  </CardTitle>
                  <CardDescription>
                    Your escrow funds remain held until deliverables are uploaded and you review them.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="FUNDS_LOCKED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4">
              <span className="text-[#574E47]">Held in escrow (demo)</span>
              <Money amountUsdCents={deal.amountUsdCents} className="text-lg font-semibold text-[#B33F16]" />
            </div>
            <DemoActionButton
              variant="outline"
              onClick={() => setPreviewState('DELIVERED')}
              demoHint="UI preview — fast-forwards to DELIVERED review state"
            >
              Simulate creator delivery (demo)
            </DemoActionButton>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'AWAITING_BOND' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#FFF0E5]/70 rounded-t-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-[#9A3412] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>
                    Client payment is held. {deal.creator.name} must fund the delivery bond.
                  </CardTitle>
                  <CardDescription>
                    A second hold invoice locks {(deal.bondBps / 100).toFixed(0)}% of the deal as a
                    performance bond. The buyer hold covers the checkout total; the bond is funded
                    separately and never inflates it.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="AWAITING_BOND" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4">
              <span className="text-[#574E47]">Buyer escrow held (demo)</span>
              <Money amountUsdCents={fees.buyerTotalDueCents} className="text-lg font-semibold text-[#B33F16]" />
            </div>
            <DemoActionButton
              variant="outline"
              onClick={() => setPreviewState('FUNDS_LOCKED')}
              demoHint="UI preview — fast-forwards to FUNDS_LOCKED once the creator funds the bond"
            >
              Simulate creator bond funding (demo)
            </DemoActionButton>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'DELIVERED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#FFF4CC]/60 rounded-t-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <PackageCheck className="h-5 w-5 text-[#9A5B00] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Work delivered. You have 48 hours to review.</CardTitle>
                  <CardDescription>
                    Inspect the deliverable link below, then approve release or open a dispute.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="DELIVERED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            {deal.delivery ? (
              <EncryptedDeliveryCard
                delivery={deal.delivery}
                deliveryKeyCommitment={deal.deliveryKeyCommitment}
                deliveryKeyState={deal.deliveryKeyState}
              />
            ) : (
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1.5 text-sm">
                <p className="font-medium text-[#14100E]">Deliverable package (mock)</p>
                <p className="font-mono-tabular text-xs text-[#B33F16] break-all">
                  https://demo.holdly.test/files/deliverable-handoff
                </p>
                <p className="text-xs text-[#574E47]">
                  Uploaded final files and source exports for 48-hour inspection.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-start gap-4">
              <DemoActionButton
                variant="primary"
                size="lg"
                onClick={() => setPreviewState('RELEASED')}
                demoHint="UI preview — updates URL to ?preview=RELEASED"
              >
                Approve &amp; release
              </DemoActionButton>
              <DemoActionButton
                variant="outline"
                size="lg"
                onClick={() => setPreviewState('DISPUTED')}
                demoHint="UI preview — updates URL to ?preview=DISPUTED"
              >
                Open dispute
              </DemoActionButton>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'RELEASED' ? (
        <Card className="border-[#146C43]">
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#E7F6EE]/70 rounded-t-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-[#146C43] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Payment released — deal complete</CardTitle>
                  <CardDescription>
                    Approved by {deal.buyer.name}. {deal.creator.name} received{' '}
                    <Money amountUsdCents={fees.creatorNetAfterEscrowCents} className="inline font-medium" />{' '}
                    in RUSD (demo).
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="RELEASED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />

            <div className="border-t border-dashed border-[#DDD7CE] pt-4 space-y-1.5">
              <p className="text-xs font-medium text-[#14100E]">Demo transaction hash — not on-chain.</p>
              <p className="font-mono-tabular text-xs text-[#574E47] break-all bg-[#F8F7F4] border border-[#CBC3B7] rounded-xl px-3 py-2">
                {demoTxHash}
              </p>
            </div>

            <Link to={`/deals/${deal.id}/receipt?preview=RELEASED`} className={buttonClasses('outline', 'md')}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>Open printable receipt</span>
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'DISPUTED' ? (
        <Card className="border-[#DC2626]">
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#FEE2E2]/65 rounded-t-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Dispute under review — funds stay locked</CardTitle>
                  <CardDescription>
                    {deal.disputeReason ??
                      'Holdly is reviewing the project scope and submitted files. No release or refund actions are available during review.'}
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="DISPUTED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 text-sm text-[#574E47]">
            Both parties can view the deal timeline below while review is active.
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'REFUNDED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <RotateCcw className="h-5 w-5 text-[#574E47] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Refund receipt — funds returned to client</CardTitle>
                  <CardDescription>
                    {deal.closedReason ?? 'Delivery deadline elapsed; held funds were returned (demo).'}
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="REFUNDED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />
            <Link to={`/deals/${deal.id}/receipt?preview=REFUNDED`} className={buttonClasses('outline', 'sm')}>
              View refund receipt
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'EXPIRED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Hourglass className="h-5 w-5 text-[#574E47] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Link closed — payment window expired</CardTitle>
                  <CardDescription>
                    This deal link expired before checkout was completed. Ask {deal.creator.name} for
                    a fresh Holdly link to restart.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="EXPIRED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 flex items-center gap-2 text-xs text-[#574E47]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Original deadline: {formatShortDate(deal.deliveryDeadlineIso)}</span>
          </CardContent>
        </Card>
      ) : null}

      {/* Timeline */}
      <Card>
        <CardHeader className="border-b border-dashed border-[#DDD7CE]">
          <CardTitle>Activity timeline</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <DealTimeline events={deal.events} />
        </CardContent>
      </Card>
    </div>
  );
}
