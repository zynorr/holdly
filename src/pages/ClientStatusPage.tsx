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
  ShieldCheck,
} from 'lucide-react';
import { BondPanel } from '../components/holdly/BondPanel';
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
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Deal status not found</h1>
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
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to deal request</span>
        </Link>
        <Link
          to={`/deals/${deal.id}?preview=${activeState}`}
          className="text-xs font-mono-tabular font-medium text-[#6D28D9] hover:underline"
        >
          View creator perspective
        </Link>
      </div>

      <div className="space-y-1.5 border-b border-[#DCDCD8] pb-6">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#6D28D9]">
          [Escrow status · {deal.creator.name} → {deal.buyer.name}]
        </p>
        <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
          {deal.title}
        </h1>
      </div>

      {/* Preview banner */}
      <div
        role="status"
        className="rounded-[2px] bg-[#FFFBEB] border border-[#FDE68A] px-4 py-2.5 text-xs font-mono-tabular text-[#92400E] flex flex-wrap items-center justify-between gap-2"
      >
        <span className="font-medium">Preview state — not a real deal ({activeState})</span>
        <span>UI preview — no payment was created</span>
      </div>

      <CustodyStepper state={activeState} bondBps={deal.bondBps} />

      <PreviewStateSwitcher
        currentState={activeState}
        onSelectState={setPreviewState}
        label="Preview client deal state"
      />

      {/* State-specific primary card */}
      {activeState === 'DRAFT' || activeState === 'AWAITING_PAYMENT' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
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
            <p className="text-sm text-[#535353]">
              Funds are not held yet. Proceed to mock checkout to preview how payment locking works.
            </p>
            <Link to={`/d/${deal.token}/pay`} className={buttonClasses('primary', 'md')}>
              Go to mock checkout
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'AWAITING_BOND' ? (
        <Card className="border-[#EA580C]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#FFF7ED]/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#EA580C] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>
                    Client payment is held. {deal.creator.name} must fund the delivery bond.
                  </CardTitle>
                  <CardDescription>
                    A second hold invoice locks {(deal.bondBps / 100).toFixed(0)}% of the deal as a
                    performance bond. Work starts once both holds are live.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="AWAITING_BOND" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4">
              <div>
                <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
                  Client payment held (demo)
                </p>
                <Money
                  amountUsdCents={fees.buyerTotalDueCents}
                  className="text-lg font-semibold text-[#5B21B6]"
                />
              </div>
              <div className="text-right">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
                  Bond still required
                </p>
                <Money
                  amountUsdCents={deal.bondAmountUsdCents}
                  className="text-lg font-semibold text-[#9A3412]"
                />
              </div>
            </div>
            {deal.bondBps > 0 ? (
              <DemoActionButton
                variant="outline"
                onClick={() => setPreviewState('FUNDS_LOCKED')}
                demoHint="UI preview — fast-forwards to both holds funded"
              >
                Simulate creator bond funding (demo)
              </DemoActionButton>
            ) : (
              <p className="text-sm text-[#535353]">
                This preview has no bond configured, so the deal locks after payment.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'FUNDS_LOCKED' ? (
        <Card className="border-[#111111]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#F5F3FF]/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Lock className="h-5 w-5 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>
                    Payment and bond locked (demo). {deal.creator.name} has until{' '}
                    {formatShortDate(deal.deliveryDeadlineIso)} to deliver.
                  </CardTitle>
                  <CardDescription>
                    The creator cannot walk away with the client’s payment without also losing the
                    bond. Deliverables stay encrypted until release.
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="FUNDS_LOCKED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4">
              <span className="text-[#535353]">Client payment held (demo)</span>
              <Money amountUsdCents={fees.buyerTotalDueCents} className="text-lg font-semibold text-[#6D28D9]" />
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

      {activeState === 'DELIVERED' ? (
        <Card className="border-[#111111]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#F5F3FF]/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <PackageCheck className="h-5 w-5 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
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
              <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-1.5 text-sm">
                <p className="font-medium text-[#111111]">Encrypted deliverable (mock)</p>
                <p className="font-mono-tabular text-xs text-[#6D28D9] break-all">
                  https://demo.holdly.test/files/deliverable-handoff
                </p>
                <p className="text-xs text-[#535353]">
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
                Approve &amp; release (demo)
              </DemoActionButton>
              <DemoActionButton
                variant="outline"
                size="lg"
                onClick={() => setPreviewState('DISPUTED')}
                demoHint="UI preview — updates URL to ?preview=DISPUTED"
              >
                Open dispute (demo)
              </DemoActionButton>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'RELEASED' ? (
        <Card className="border-[#059669]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#ECFDF5]/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-[#059669] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Release preview — deal complete</CardTitle>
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
            <FeeBreakdown
              grossUsdCents={deal.amountUsdCents}
              mode="buyer"
              buyerTotalLabel="Client total paid (demo)"
            />

            <div className="border-t border-dashed border-[#DCDCD8] pt-4 space-y-1.5">
              <p className="text-xs font-medium text-[#111111]">Demo transaction hash — not on-chain.</p>
              <p className="font-mono-tabular text-xs text-[#535353] break-all bg-[#F5F5F5] border border-[#DCDCD8] rounded-[2px] px-3 py-2">
                {demoTxHash}
              </p>
            </div>

            <Link to={`/deals/${deal.id}/receipt?preview=RELEASED`} className={buttonClasses('outline', 'md')}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>Open printable demo receipt</span>
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'DISPUTED' ? (
        <Card className="border-[#DC2626]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#FEF2F2]/60">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Dispute preview — release paused</CardTitle>
                  <CardDescription>
                    {deal.disputeReason ??
                      'This preview shows the dispute state. Release and refund actions are paused until the dispute is resolved.'}
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="DISPUTED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 text-sm text-[#535353]">
            Both parties can view the deal timeline below while the dispute is active.
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'REFUNDED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <RotateCcw className="h-5 w-5 text-[#535353] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <CardTitle>Refund preview — full checkout amount returned to client</CardTitle>
                  <CardDescription>
                    {deal.closedReason ?? 'Hold deadline elapsed without release; the hold was cancelled and the full checkout amount returned (demo).'}
                  </CardDescription>
                </div>
              </div>
              <StateBadge state="REFUNDED" />
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <FeeBreakdown
              grossUsdCents={deal.amountUsdCents}
              mode="buyer"
              buyerTotalLabel="Client total refunded (demo)"
            />
            <Link to={`/deals/${deal.id}/receipt?preview=REFUNDED`} className={buttonClasses('outline', 'sm')}>
              View refund receipt
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {activeState === 'EXPIRED' ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Hourglass className="h-5 w-5 text-[#535353] mt-0.5 shrink-0" aria-hidden="true" />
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
          <CardContent className="pt-5 flex items-center gap-2 text-xs text-[#535353]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Original deadline: {formatShortDate(deal.deliveryDeadlineIso)}</span>
          </CardContent>
        </Card>
      ) : null}

      {activeState !== 'DRAFT' && activeState !== 'AWAITING_PAYMENT' && activeState !== 'EXPIRED' ? (
        <BondPanel
          grossUsdCents={deal.amountUsdCents}
          bondBps={deal.bondBps}
          bondState={activeState === 'RELEASED' ? 'RETURNED' : deal.bondState}
          bondInvoiceState={deal.bondInvoiceState}
          bondFundingDeadlineIso={deal.bondFundingDeadlineIso}
          deliveryKeyCommitment={deal.deliveryKeyCommitment}
          deliveryKeyState={activeState === 'RELEASED' ? 'REVEALED' : deal.deliveryKeyState}
        />
      ) : null}

      {/* Timeline */}
      <Card>
        <CardHeader className="border-b border-dashed border-[#DCDCD8]">
          <CardTitle>Activity timeline</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <DealTimeline events={deal.events} />
        </CardContent>
      </Card>
    </div>
  );
}
