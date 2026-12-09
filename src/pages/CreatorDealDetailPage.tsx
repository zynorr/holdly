import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  KeyRound,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { CopyLink } from '../components/holdly/CopyLink';
import { BondPanel } from '../components/holdly/BondPanel';
import { CustodyStepper } from '../components/holdly/CustodyStepper';
import { DealTimeline } from '../components/holdly/DealTimeline';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { EncryptedDeliveryCard } from '../components/holdly/EncryptedDeliveryCard';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { Money } from '../components/holdly/Money';
import { PreviewStateSwitcher } from '../components/holdly/PreviewStateSwitcher';
import { StateBadge, getStateDescription } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Textarea } from '../components/ui/input';
import { getDemoAppUrl } from '../features/deals/constants';
import { formatDateTimeUtc, formatShortDate, getDealById, isDealState } from '../features/deals/mock-data';
import { formatUsdFromCents } from '../features/deals/money';
import type { DealState } from '../features/deals/types';

export function CreatorDealDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const deal = getDealById(id);

  const previewParam = searchParams.get('preview');
  const activeState: DealState = deal
    ? isDealState(previewParam)
      ? previewParam
      : deal.state
    : 'DRAFT';

  const [deliveryUrl, setDeliveryUrl] = useState(
    deal?.delivery?.url ?? 'https://demo.holdly.test/files/final-handoff-zip',
  );
  const [deliveryNote, setDeliveryNote] = useState(
    deal?.delivery?.note ?? 'Uploaded final layered files and export formats for review.',
  );
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [deliverySubmittedPreview, setDeliverySubmittedPreview] = useState(false);

  if (!deal) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Deal not found</h1>
        <p className="text-sm text-[#535353]">
          This mock deal ID does not match a local fixture. Choose one from the dashboard or demo
          gallery.
        </p>
        <div className="flex gap-3">
          <Link to="/dashboard" className={buttonClasses('primary', 'md')}>
            Go to dashboard
          </Link>
          <Link to="/demo" className={buttonClasses('outline', 'md')}>
            Open demo gallery
          </Link>
        </div>
      </div>
    );
  }

  const shareUrl = `${getDemoAppUrl()}/d/${deal.token}`;

  const handleStateSwitch = (nextState: DealState) => {
    setDeliverySubmittedPreview(false);
    setSearchParams({ preview: nextState });
  };

  const handleDeliverySubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!deliveryUrl.trim().startsWith('http')) {
      setDeliveryError('Enter a valid deliverable URL starting with http:// or https://.');
      return;
    }
    if (deliveryNote.trim().length < 5) {
      setDeliveryError('Add a short delivery note for your client.');
      return;
    }
    setDeliveryError(null);
    setDeliverySubmittedPreview(true);
    // TODO(integration): Persist delivery payload and trigger 48-hour review window via API after Gate 0.
    setSearchParams({ preview: 'DELIVERED' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
        <Link to={`/d/${deal.token}/status?preview=${activeState}`} className={buttonClasses('outline', 'sm')}>
          <span>Preview client view</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Header */}
      <Card className="border-[#111111]">
        <CardContent className="pt-6 flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <StateBadge state={activeState} />
              {isDealState(previewParam) ? (
                <span className="text-xs font-mono-tabular font-medium text-[#D97706]">
                  [Preview override active: {previewParam}]
                </span>
              ) : null}
            </div>
            <h1 className="font-condensed uppercase text-3xl sm:text-4xl text-[#111111]">
              {deal.title}
            </h1>
            <p className="text-sm text-[#535353] max-w-2xl leading-relaxed">{deal.description}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tabular text-[#535353] pt-1">
              <span>Client: {deal.buyer.name}</span>
              <span aria-hidden="true">·</span>
              <span>Delivery deadline: {formatShortDate(deal.deliveryDeadlineIso)}</span>
              <span aria-hidden="true">·</span>
              <span>Review window: {deal.reviewWindowHours} hours</span>
            </div>
          </div>

          <div className="md:text-right shrink-0">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
              Deal principal
            </p>
            <Money
              amountUsdCents={deal.amountUsdCents}
              amountRusdBaseUnits={deal.amountRusdBaseUnits}
              showRusd
              showConversionNote
              className="text-2xl font-bold text-[#111111] mt-0.5 md:items-end"
            />
          </div>
        </CardContent>
      </Card>

      <CustodyStepper state={activeState} bondBps={deal.bondBps} />

      <PreviewStateSwitcher
        currentState={activeState}
        onSelectState={handleStateSwitch}
        label="Switch creator deal preview state"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {activeState === 'DRAFT' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <CardTitle>Ready to share with {deal.buyer.name}</CardTitle>
                <CardDescription>{getStateDescription('DRAFT')}</CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <DemoActionButton
                  variant="secondary"
                  onClick={() => handleStateSwitch('AWAITING_PAYMENT')}
                  demoHint="UI preview — moves preview state to AWAITING_PAYMENT"
                >
                  Mark link as sent (demo)
                </DemoActionButton>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'AWAITING_PAYMENT' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <CardTitle>Waiting for client payment</CardTitle>
                <CardDescription>
                  Share the deal link on the right. The client payment is held before work begins.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                <Link to={`/d/${deal.token}`} className={buttonClasses('outline', 'md')}>
                  Open public deal page
                </Link>
                <DemoActionButton
                  variant="primary"
                  onClick={() => handleStateSwitch(deal.bondBps > 0 ? 'AWAITING_BOND' : 'FUNDS_LOCKED')}
                  demoHint="UI preview — simulates client completing checkout"
                >
                  Simulate client payment (demo)
                </DemoActionButton>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'AWAITING_BOND' ? (
            <Card className="border-[#EA580C]">
              <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#FFF7ED]/60">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-5 w-5 text-[#EA580C] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Client paid — fund the delivery bond</CardTitle>
                    <CardDescription>
                      Lock {(deal.bondBps / 100).toFixed(0)}% ({formatUsdFromCents(deal.bondAmountUsdCents)}) in a
                      second hold invoice. The deal starts once both holds are live.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-1 text-sm">
                  <p className="font-medium text-[#111111]">Why the bond exists</p>
                  <p className="text-xs text-[#535353] leading-relaxed">
                    It is a performance bond, not insurance. Miss the delivery deadline and the bond
                    is paid to the client together with their refund. Deliver and it is returned to
                    you.
                  </p>
                  {deal.bondFundingDeadlineIso ? (
                    <p className="text-xs font-mono-tabular text-[#9A3412] pt-1">
                      Fund by {formatDateTimeUtc(deal.bondFundingDeadlineIso)}.
                    </p>
                  ) : null}
                </div>
                <DemoActionButton
                  variant="secondary"
                  onClick={() => handleStateSwitch('FUNDS_LOCKED')}
                  demoHint="UI preview — simulates the creator funding the bond invoice"
                >
                  Fund {formatUsdFromCents(deal.bondAmountUsdCents)} bond (demo)
                </DemoActionButton>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'FUNDS_LOCKED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Payment + bond locked (demo) — submit encrypted delivery</CardTitle>
                    <CardDescription>
                      Deliver by {formatShortDate(deal.deliveryDeadlineIso)} to start the 48-hour
                      client review window. The client never sees the file before settlement.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="mb-4 rounded-[2px] border border-[#DDD6FE] bg-[#F5F3FF] px-4 py-3 flex items-start gap-2.5">
                  <KeyRound className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
                  <p className="text-xs text-[#5B21B6] leading-relaxed">
                    Your 32-byte delivery key is already committed through the invoice payment hash.
                    Submit the encrypted package and the platform verifies the key before storing it.
                    The buyer receives the key only after release.
                  </p>
                </div>
                <form onSubmit={handleDeliverySubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label htmlFor="delivery-url" className="block text-sm font-medium text-[#111111]">
                      Deliverable link (Figma, Drive, Frame.io, or ZIP URL)
                    </label>
                    <Input
                      id="delivery-url"
                      value={deliveryUrl}
                      onChange={(e) => setDeliveryUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="delivery-note" className="block text-sm font-medium text-[#111111]">
                      Note to client
                    </label>
                    <Textarea
                      id="delivery-note"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                    />
                  </div>
                  {deliveryError ? (
                    <p role="alert" className="text-xs text-[#DC2626]">
                      {deliveryError}
                    </p>
                  ) : null}
                  <DemoActionButton
                    type="submit"
                    variant="secondary"
                    demoHint="UI preview — switches preview to DELIVERED without upload"
                  >
                    Submit delivery (demo)
                  </DemoActionButton>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'DELIVERED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <div className="flex items-start gap-2.5">
                  <Clock className="h-5 w-5 text-[#0E7490] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Waiting for client review</CardTitle>
                    <CardDescription>
                      48-hour review window active · Ends{' '}
                      {formatDateTimeUtc(deal.delivery?.reviewEndsAtIso ?? deal.deliveryDeadlineIso)}.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {deliverySubmittedPreview ? (
                  <p className="text-xs font-medium text-[#059669]">
                    UI preview — delivery form submitted locally. No files or invoices changed.
                  </p>
                ) : null}
                <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-1.5 text-sm">
                  <p className="font-medium text-[#111111]">Submitted deliverable</p>
                  <p className="font-mono-tabular text-xs text-[#6D28D9] break-all">{deliveryUrl}</p>
                  <p className="text-xs text-[#535353]">{deliveryNote}</p>
                </div>
                {deal.delivery ? (
                  <EncryptedDeliveryCard
                    delivery={deal.delivery}
                    deliveryKeyCommitment={deal.deliveryKeyCommitment}
                    deliveryKeyState={deal.deliveryKeyState}
                  />
                ) : null}
                <Link to={`/d/${deal.token}/status?preview=DELIVERED`} className={buttonClasses('outline', 'sm')}>
                  Open client review screen
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'DISPUTED' ? (
            <Card className="border-[#DC2626]">
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Dispute preview — release and refund paused.</CardTitle>
                    <CardDescription>
                      {deal.disputeReason ??
                        'This demo shows the disputed state. In the product flow, a reviewer checks the scope and files before release or refund.'}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 text-sm text-[#535353]">
                No payout or refund action is available until the dispute is resolved.
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'RELEASED' ? (
            <Card className="border-[#059669]">
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#059669] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Release preview — approved</CardTitle>
                    <CardDescription>
                      {deal.closedReason ?? 'Client approved delivery. Net balance credited in RUSD (demo).'}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                <Link
                  to={`/deals/${deal.id}/receipt?preview=${activeState}`}
                  className={buttonClasses('outline', 'md')}
                >
                  <Receipt className="h-4 w-4" aria-hidden="true" />
                  <span>View receipt</span>
                </Link>
                <Link to={`/deals/${deal.id}/cashout`} className={buttonClasses('secondary', 'md')}>
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  <span>Mock M-Pesa cash-out</span>
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'REFUNDED' || activeState === 'EXPIRED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DCDCD8]">
                <CardTitle>Deal closed ({activeState})</CardTitle>
                <CardDescription>
                  {deal.closedReason ?? getStateDescription(activeState)}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                <Link
                  to={`/deals/${deal.id}/receipt?preview=${activeState}`}
                  className={buttonClasses('outline', 'sm')}
                >
                  View closed receipt
                </Link>
                <Link to="/deals/new" className={buttonClasses('ghost', 'sm')}>
                  Create a new demo deal
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {/* Timeline */}
          <Card>
            <CardHeader className="border-b border-dashed border-[#DCDCD8]">
              <CardTitle>Deal timeline</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <DealTimeline events={deal.events} />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-5 space-y-6">
          <BondPanel
            grossUsdCents={deal.amountUsdCents}
            bondBps={deal.bondBps}
            bondState={activeState === 'RELEASED' ? 'RETURNED' : deal.bondState}
            bondInvoiceState={deal.bondInvoiceState}
            bondFundingDeadlineIso={deal.bondFundingDeadlineIso}
            deliveryKeyCommitment={deal.deliveryKeyCommitment}
            deliveryKeyState={activeState === 'RELEASED' ? 'REVEALED' : deal.deliveryKeyState}
          />

          <Card>
            <CardHeader className="border-b border-dashed border-[#DCDCD8]">
              <CardTitle>Client link</CardTitle>
              <CardDescription>UI preview link — does not trigger real payments.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              <CopyLink url={shareUrl} />
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/deals/${deal.id}/receipt?preview=${activeState}`}
                  className={buttonClasses('outline', 'sm')}
                >
                  Receipt
                </Link>
                <Link to={`/deals/${deal.id}/cashout`} className={buttonClasses('outline', 'sm')}>
                  M-Pesa cash-out (demo)
                </Link>
              </div>
            </CardContent>
          </Card>

          {activeState === 'REFUNDED' || activeState === 'EXPIRED' ? (
            <Card className="overflow-hidden border-[#111111]">
              <CardHeader className="bg-[#111111] text-white py-4">
                <CardTitle className="text-white text-base">No creator payout</CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-2 text-xs text-[#535353] leading-relaxed">
                <p>
                  {activeState === 'EXPIRED'
                    ? 'The payment link expired before the client funded the escrow. Nothing was held, released, or charged.'
                    : 'The client checkout amount was returned and the creator received no payout. No escrow fee was charged (demo).'}
                </p>
                <p>
                  A missed delivery deadline also pays the creator’s funded bond to the client; a
                  delivered deal returns the bond to the creator.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden border-[#111111]">
              <CardHeader className="bg-[#111111] text-white py-4">
                <CardTitle className="text-white text-base">Fee breakdown</CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="creator" includeCashout />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
