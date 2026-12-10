import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Receipt,
} from 'lucide-react';
import { CopyLink } from '../components/holdly/CopyLink';
import { CustodyStepper } from '../components/holdly/CustodyStepper';
import { DealTimeline } from '../components/holdly/DealTimeline';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { Money } from '../components/holdly/Money';
import { PreviewStateSwitcher } from '../components/holdly/PreviewStateSwitcher';
import { StateBadge, getStateDescription } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Textarea } from '../components/ui/input';
import { getDemoAppUrl } from '../features/deals/constants';
import { formatDateTimeUtc, formatShortDate, getDealById, isDealState } from '../features/deals/mock-data';
import { usdCentsToRusdBaseUnits } from '../features/deals/money';
import type { Deal, DealState } from '../features/deals/types';
import {
  getPublicDeal,
  getVault,
  hasCreatorAccess,
  createPaymentHold,
  requestBondHold,
  payHostedInvoice,
  rotateBuyerTokenForDeal,
  submitEncryptedDelivery,
  type ApiDeal,
  type VaultProjection,
} from '../lib/api';
import { encryptFileForDelivery, createDeliveryKey } from '../lib/encryptedDelivery';

function mapLiveDeal(deal: ApiDeal, vault: VaultProjection | null) {
  const amountUsdCents = Number(deal.amountMinor);
  const createdAt = new Date(deal.createdAt);
  const deadline = new Date(vault?.deliveryDeadlineAt ?? deal.deadlineAt);
  const deliveryDays = Math.max(1, Math.round((deadline.getTime() - createdAt.getTime()) / 86_400_000));
  const state = vault?.status ?? deal.status;

  return {
    id: deal.publicId,
    token: deal.publicId,
    title: deal.title,
    description: deal.description,
    category: 'Design' as const,
    state,
    amountUsdCents,
    amountRusdBaseUnits: usdCentsToRusdBaseUnits(amountUsdCents),
    creator: { name: 'Holdly creator', handleOrEmail: deal.creatorId, location: 'Creator workspace' },
    buyer: { name: deal.buyerName, handleOrEmail: deal.buyerEmail, location: deal.buyerEmail },
    createdAtIso: deal.createdAt,
    deliveryDeadlineIso: deadline.toISOString(),
    deliveryDays,
    reviewWindowHours: deal.reviewWindowHours,
    fiberInvoiceState: 'OPEN' as const,
    heldTlcExpiryIso: deadline.toISOString(),
    demoInvoiceRef: 'api-deal',
    demoTxHash: null,
    bondBps: vault?.bondBps ?? deal.bondBps,
    bondAmountUsdCents: Number(vault?.bondAmountMinor ?? deal.bondAmountMinor),
    bondAmountRusdBaseUnits: usdCentsToRusdBaseUnits(Number(vault?.bondAmountMinor ?? deal.bondAmountMinor)),
    bondState: (vault?.bondStatus ?? deal.bondStatus) as Deal['bondState'],
    bondInvoiceState: null,
    bondFundingDeadlineIso: vault?.bondFundingDeadlineAt ?? null,
    deliveryKeyCommitment: vault?.paymentInvoice?.paymentHash ?? null,
    deliveryKeyState: (vault?.deliveryKeyStatus ?? deal.deliveryKeyStatus) as Deal['deliveryKeyState'],
    cashoutCompleted: false,
    cashoutMpesaRef: null,
    delivery: null,
    disputeReason: null,
    closedReason: null,
    events: [],
    auditLog: [],
  } satisfies Deal;
}

export function CreatorDealDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const mockDeal = getDealById(id);
  const [liveApiDeal, setLiveApiDeal] = useState<ApiDeal | null>(null);
  const [liveDeal, setLiveDeal] = useState<Deal | null>(null);
  const [liveVault, setLiveVault] = useState<VaultProjection | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(() => Boolean(id && !mockDeal));

  useEffect(() => {
    if (!id || mockDeal) return;
    let cancelled = false;
    setLiveLoading(true);
    void (async () => {
      try {
        if (!(await hasCreatorAccess())) {
          if (!cancelled) setLiveError('Sign in with a creator account to load this live deal.');
          return;
        }
        const [apiDeal, vault] = await Promise.all([getPublicDeal(id), getVault(id)]);
        if (cancelled) return;
        setLiveApiDeal(apiDeal);
        setLiveVault(vault);
        setLiveDeal(mapLiveDeal(apiDeal, vault));
      } catch (error) {
        if (!cancelled) setLiveError(error instanceof Error ? error.message : 'Unable to load the live deal.');
      } finally {
        if (!cancelled) setLiveLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, mockDeal]);

  useEffect(() => {
    if (!id || mockDeal || !liveApiDeal) return;
    const interval = window.setInterval(() => {
      void getVault(id)
        .then((vault) => {
          setLiveVault(vault);
          setLiveDeal(mapLiveDeal(liveApiDeal, vault));
        })
        .catch(() => undefined);
    }, 7_000);
    return () => window.clearInterval(interval);
  }, [id, mockDeal, liveApiDeal]);

  const deal = mockDeal ?? liveDeal;
  const isLiveDeal = !mockDeal && Boolean(liveDeal);

  const previewParam = searchParams.get('preview');
  const activeState: DealState = deal
    ? isLiveDeal
      ? deal.state
      : isDealState(previewParam)
      ? previewParam
      : deal.state
    : 'DRAFT';

  const [deliveryUrl, setDeliveryUrl] = useState(
    deal?.delivery?.url ?? 'https://demo.holdly.test/files/final-handoff-zip',
  );
  const [deliveryNote, setDeliveryNote] = useState(
    deal?.delivery?.note ?? 'Uploaded final layered files and export formats for review.',
  );
  const [deliveryFile, setDeliveryFile] = useState<File | null>(null);
  const [deliveryKey, setDeliveryKey] = useState('');
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [deliverySubmittedPreview, setDeliverySubmittedPreview] = useState(false);
  const [deliverySubmitting, setDeliverySubmitting] = useState(false);
  const [buyerShareUrl, setBuyerShareUrl] = useState<string | null>(null);
  const [buyerLinkBusy, setBuyerLinkBusy] = useState(false);
  const [buyerLinkError, setBuyerLinkError] = useState<string | null>(null);
  const [paymentHoldBusy, setPaymentHoldBusy] = useState(false);
  const [paymentHoldError, setPaymentHoldError] = useState<string | null>(null);
  const [preparedKey, setPreparedKey] = useState<{ deliveryKey: string; commitment: string } | null>(null);
  const [bondBusy, setBondBusy] = useState(false);
  const [bondError, setBondError] = useState<string | null>(null);
  const [bondFunding, setBondFunding] = useState(false);
  const [bondPayError, setBondPayError] = useState<string | null>(null);

  if (!deal && liveLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-3">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Loading deal…</h1>
        <p className="text-sm text-[#574E47]">Fetching the live deal and its vault state.</p>
      </div>
    );
  }

  if (!deal) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Deal not found</h1>
        <p className="text-sm text-[#574E47]">
          {liveError ?? 'This deal ID does not match a local fixture or an available API deal.'}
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

  const shareUrl = buyerShareUrl ?? (isLiveDeal ? null : `${getDemoAppUrl()}/d/${deal.token}`);

  const handlePreparePaymentHold = async () => {
    if (!liveApiDeal) return;
    setPaymentHoldBusy(true);
    setPaymentHoldError(null);
    try {
      const material = await createDeliveryKey();
      const vault = await createPaymentHold(liveApiDeal.publicId, material.commitment);
      setLiveVault(vault);
      setLiveDeal(mapLiveDeal(liveApiDeal, vault));
      setPreparedKey(material);
    } catch (error) {
      setPaymentHoldError(error instanceof Error ? error.message : 'Unable to prepare the payment hold.');
    } finally {
      setPaymentHoldBusy(false);
    }
  };

  const handleCreateBondHold = async () => {
    if (!liveApiDeal) return;
    setBondBusy(true);
    setBondError(null);
    try {
      const vault = await requestBondHold(liveApiDeal.publicId);
      setLiveVault(vault);
      setLiveDeal(mapLiveDeal(liveApiDeal, vault));
    } catch (error) {
      setBondError(error instanceof Error ? error.message : 'Unable to create the bond hold.');
    } finally {
      setBondBusy(false);
    }
  };

  const handleFundBondHosted = async () => {
    if (!liveApiDeal) return;
    setBondFunding(true);
    setBondPayError(null);
    try {
      const result = await payHostedInvoice(liveApiDeal.publicId, 'BOND');
      setLiveVault(result.vault);
      setLiveDeal(mapLiveDeal(liveApiDeal, result.vault));
    } catch (error) {
      setBondPayError(error instanceof Error ? error.message : 'The hosted bond payment failed.');
    } finally {
      setBondFunding(false);
    }
  };

  const handleIssueBuyerLink = async () => {
    setBuyerLinkBusy(true);
    setBuyerLinkError(null);
    try {
      const issued = await rotateBuyerTokenForDeal(deal.token);
      setBuyerShareUrl(`${getDemoAppUrl()}/d/${deal.token}#k=${issued.buyerToken}`);
    } catch (error) {
      setBuyerLinkError(error instanceof Error ? error.message : 'Unable to issue a buyer link.');
    } finally {
      setBuyerLinkBusy(false);
    }
  };

  const handleStateSwitch = (nextState: DealState) => {
    setDeliverySubmittedPreview(false);
    setSearchParams({ preview: nextState });
  };

  const handleDeliverySubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isLiveDeal) {
      if (!deliveryFile) {
        setDeliveryError('Choose the file to encrypt and deliver.');
        return;
      }
      if (!deliveryKey.trim()) {
        setDeliveryError('Enter the 32-byte delivery key committed by the payment hold.');
        return;
      }
      if (!liveApiDeal || !liveVault?.paymentInvoice?.paymentHash) {
        setDeliveryError('The live payment commitment is not available yet. Refresh the deal and try again.');
        return;
      }
      if (deliveryNote.trim().length < 5) {
        setDeliveryError('Add a short delivery note for your client.');
        return;
      }

      setDeliveryError(null);
      setDeliverySubmitting(true);
      try {
        const encrypted = await encryptFileForDelivery(
          deliveryFile,
          deliveryKey,
          liveVault.paymentInvoice.paymentHash,
        );
        const vault = await submitEncryptedDelivery(
          id ?? '',
          deliveryKey,
          encrypted.manifest,
          encrypted.ciphertextBase64,
          deliveryNote,
        );
        setLiveVault(vault);
        setLiveDeal(mapLiveDeal(liveApiDeal, vault));
        setDeliveryUrl(`Encrypted locally: ${encrypted.manifest.fileName}`);
        setDeliveryKey('');
        setDeliveryFile(null);
      } catch (error) {
        setDeliveryError(error instanceof Error ? error.message : 'Unable to submit encrypted delivery.');
      } finally {
        setDeliverySubmitting(false);
      }
      return;
    }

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
    // Fixture path only: live deals submit an encrypted delivery through the API.
    setSearchParams({ preview: 'DELIVERED' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
        <Link
          to={`/d/${deal.token}/status?preview=${activeState}`}
          className={buttonClasses('outline', 'sm')}
        >
          <span>{isLiveDeal ? 'Open live deal status' : 'Preview client view'}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Header */}
      <Card>
        <CardContent className="pt-6 flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <StateBadge state={activeState} />
              {isDealState(previewParam) ? (
                <span className="text-xs font-mono-tabular font-medium text-[#92400E]">
                  Preview override active: {previewParam}
                </span>
              ) : null}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14100E]">
              {deal.title}
            </h1>
            <p className="text-sm text-[#574E47] max-w-2xl leading-relaxed">{deal.description}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-tabular text-[#574E47] pt-1">
              <span>Client: {deal.buyer.name}</span>
              <span aria-hidden="true">·</span>
              <span>Delivery deadline: {formatShortDate(deal.deliveryDeadlineIso)}</span>
              <span aria-hidden="true">·</span>
              <span>Review window: {deal.reviewWindowHours} hours</span>
            </div>
          </div>

          <div className="md:text-right shrink-0">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47]">
              Deal principal
            </p>
            <Money
              amountUsdCents={deal.amountUsdCents}
              amountRusdBaseUnits={deal.amountRusdBaseUnits}
              showRusd={!isLiveDeal}
              showConversionNote={!isLiveDeal}
              className="text-2xl font-bold text-[#14100E] mt-0.5 md:items-end"
            />
            {isLiveDeal ? (
              <p className="text-xs font-mono-tabular text-[#574E47] mt-1">Settles in CKB on testnet</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <CustodyStepper state={activeState} />

      {isLiveDeal ? (
        <div className="rounded-xl border border-[#BBD7C5] bg-[#E7F6EE]/70 px-4 py-3 text-xs text-[#146C43]">
          Live API deal loaded. The vault state below is read from the server; preview-state controls and
          mock settlement actions are disabled for this deal.
        </div>
      ) : (
        <PreviewStateSwitcher
          currentState={activeState}
          onSelectState={handleStateSwitch}
          label="Switch creator deal preview state"
        />
      )}

      {isLiveDeal ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <CardTitle>Payment hold</CardTitle>
            <CardDescription>
              {liveVault?.paymentInvoice
                ? 'The commitment-first Fiber hold exists. Share the invoice with the buyer.'
                : 'Generate the delivery key in your browser, commit SHA-256(K) to a Fiber hold invoice, then share the invoice with the buyer.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            {!liveVault?.paymentInvoice ? (
              <button
                type="button"
                className={buttonClasses('primary', 'md')}
                onClick={handlePreparePaymentHold}
                disabled={paymentHoldBusy}
              >
                {paymentHoldBusy ? 'Creating Fiber hold…' : 'Prepare payment hold (testnet)'}
              </button>
            ) : null}

            {paymentHoldError ? (
              <p role="alert" className="text-xs text-[#B42318]">
                {paymentHoldError}
              </p>
            ) : null}

            {preparedKey ? (
              <div className="space-y-2 rounded-xl border border-[#D97706]/40 bg-[#FFF7ED] p-3">
                <p className="text-xs font-semibold text-[#92400E]">
                  Save this delivery key now. It is shown once, decrypts the deliverable, and cannot be
                  recovered by Holdly.
                </p>
                <code className="block break-all rounded-lg bg-white border border-[#CBC3B7] px-2.5 py-2 text-xs font-mono-tabular text-[#14100E]">
                  {preparedKey.deliveryKey}
                </code>
                <p className="text-xs font-mono-tabular text-[#574E47] break-all">
                  commitment: {preparedKey.commitment}
                </p>
              </div>
            ) : null}

            {liveVault?.paymentInvoice?.invoiceString ? (
              <CopyLink
                url={liveVault.paymentInvoice.invoiceString}
                label="Fiber hold invoice"
                hint="share with the buyer"
              />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {isLiveDeal && liveVault && liveVault.bondBps > 0 ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <CardTitle>Delivery bond</CardTitle>
            <CardDescription>
              {liveVault.bondBps / 100}% of the deal is held as a separate Fiber invoice, funded by you.
              It never inflates the buyer total.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2">
                <p className="text-xs text-[#574E47]">Bond amount</p>
                <Money amountUsdCents={deal.bondAmountUsdCents} className="font-semibold text-[#14100E]" />
              </div>
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2">
                <p className="text-xs text-[#574E47]">Funding deadline</p>
                <p className="font-medium text-[#14100E]">
                  {liveVault.bondFundingDeadlineAt
                    ? formatShortDate(liveVault.bondFundingDeadlineAt)
                    : 'Set when the invoice is issued'}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2">
                <p className="text-xs text-[#574E47]">Bond state</p>
                <p className="font-medium text-[#14100E]">{liveVault.bondStatus}</p>
              </div>
            </div>

            {liveVault.status === 'FUNDS_LOCKED' || liveVault.bondStatus === 'FUNDED' ? (
              <p className="rounded-xl border border-[#146C43]/30 bg-[#E7F6EE] px-3 py-2 text-xs text-[#146C43]">
                Bond funded. Both holds are locked; you can submit the encrypted deliverable.
              </p>
            ) : null}

            {!liveVault.bondInvoice &&
            liveVault.paymentInvoice &&
            (liveVault.paymentInvoice.state === 'RECEIVED' || liveVault.paymentInvoice.state === 'PAID') ? (
              <button
                type="button"
                className={buttonClasses('primary', 'md')}
                onClick={handleCreateBondHold}
                disabled={bondBusy}
              >
                {bondBusy ? 'Creating bond invoice…' : 'Create bond hold (testnet)'}
              </button>
            ) : null}

            {!liveVault.bondInvoice &&
            (!liveVault.paymentInvoice ||
              (liveVault.paymentInvoice.state !== 'RECEIVED' && liveVault.paymentInvoice.state !== 'PAID')) ? (
              <p className="text-xs text-[#574E47]">
                The bond invoice becomes available after the buyer&apos;s payment hold is received.
              </p>
            ) : null}

            {bondError ? (
              <p role="alert" className="text-xs text-[#B42318]">
                {bondError}
              </p>
            ) : null}

            {liveVault.bondInvoice?.invoiceString ? (
              <CopyLink url={liveVault.bondInvoice.invoiceString} label="Bond hold invoice" hint="pay from your creator wallet" />
            ) : null}

            {liveVault.bondInvoice?.state === 'OPEN' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  className={buttonClasses('primary', 'md')}
                  onClick={handleFundBondHosted}
                  disabled={bondFunding}
                >
                  {bondFunding ? 'Funding from testnet wallet…' : 'Fund bond from shared testnet wallet'}
                </button>
                <p className="text-xs text-[#574E47]">
                  Pays the bond invoice from the demo Fiber buyer node. Testnet CKB only — your own
                  wallet is not connected.
                </p>
                {bondPayError ? (
                  <p role="alert" className="text-xs text-[#B42318]">
                    {bondPayError}
                  </p>
                ) : null}
              </div>
            ) : null}

            {liveVault.bondInvoice ? (
              <p className="text-xs font-mono-tabular text-[#574E47]">
                invoice {liveVault.bondInvoice.state} · amount {liveVault.bondInvoice.amountBaseUnits} base units
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {activeState === 'DRAFT' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <CardTitle>Ready to share with {deal.buyer.name}</CardTitle>
                <CardDescription>{getStateDescription('DRAFT')}</CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {isLiveDeal ? (
                  <p className="text-sm text-[#574E47]">
                    Prepare the Fiber payment hold above first, then share the buyer link on the
                    right. The buyer cannot pay until the invoice exists.
                  </p>
                ) : (
                  <DemoActionButton
                    variant="primary"
                    onClick={() => handleStateSwitch('AWAITING_PAYMENT')}
                    demoHint="UI preview — moves preview state to AWAITING_PAYMENT"
                  >
                    Mark link as sent (demo)
                  </DemoActionButton>
                )}
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'AWAITING_PAYMENT' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <CardTitle>Waiting for client payment</CardTitle>
                <CardDescription>
                  Share the deal link on the right. Funds lock before work begins.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                <Link to={`/d/${deal.token}`} className={buttonClasses('outline', 'md')}>
                  Open public deal page
                </Link>
                {isLiveDeal ? (
                  <p className="text-sm text-[#574E47] self-center">
                    Waiting for the buyer to pay the Fiber invoice. The vault refreshes from the worker.
                  </p>
                ) : (
                  <DemoActionButton
                    variant="primary"
                    onClick={() => handleStateSwitch('FUNDS_LOCKED')}
                    demoHint="UI preview — simulates client completing checkout"
                  >
                    Simulate client payment (demo)
                  </DemoActionButton>
                )}
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'AWAITING_BOND' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#FFF0E5]/70 rounded-t-2xl">
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Delivery bond awaiting funding</CardTitle>
                    <CardDescription>
                      The buyer payment is held. Fund the separate performance bond within the funding
                      window to move to FUNDS_LOCKED and start delivery.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                {isLiveDeal ? (
                  <p className="text-sm text-[#574E47]">
                    The bond invoice is shown above. Fund it from your Fiber wallet; the worker moves
                    this deal to FUNDS_LOCKED once the bond is received.
                  </p>
                ) : (
                  <DemoActionButton
                    variant="primary"
                    onClick={() => handleStateSwitch('FUNDS_LOCKED')}
                    demoHint="UI preview — simulates creator funding the bond"
                  >
                    Simulate bond funding (demo)
                  </DemoActionButton>
                )}
                <Link to={`/d/${deal.token}`} className={buttonClasses('outline', 'sm')}>
                  Open public deal page
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'FUNDS_LOCKED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <div className="flex items-start gap-2.5">
                  <Lock className="h-5 w-5 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Payment secured — submit delivery</CardTitle>
                    <CardDescription>
                      Deliver by {formatShortDate(deal.deliveryDeadlineIso)} to start the 48-hour
                      client review window.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5">
                {isLiveDeal ? (
                  <div className="space-y-1.5 rounded-xl border border-[#BBD7C5] bg-[#E7F6EE]/70 px-4 py-3 text-xs text-[#146C43]">
                    <p>
                      The file is encrypted locally with AES-256-GCM. Raw plaintext bytes are not sent to
                      the API; the encrypted artifact, verified manifest, and encrypted delivery key are submitted.
                    </p>
                    <p className="text-[#574E47]">
                      One delivery per deal; replacement is not supported. Files up to 10 MiB are accepted.
                    </p>
                  </div>
                ) : null}
                <form onSubmit={handleDeliverySubmit} className="space-y-4" noValidate>
                  {isLiveDeal ? (
                    <>
                      <div className="space-y-1.5">
                        <label htmlFor="delivery-file" className="block text-sm font-medium text-[#14100E]">
                          Encrypted delivery file
                        </label>
                        <Input
                          id="delivery-file"
                          type="file"
                          onChange={(event) => setDeliveryFile(event.target.files?.[0] ?? null)}
                          className="h-auto py-2.5"
                        />
                        {deliveryFile ? (
                          <p className="text-xs text-[#574E47]">Selected: {deliveryFile.name}</p>
                        ) : null}
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="delivery-key" className="block text-sm font-medium text-[#14100E]">
                          Committed delivery key (32-byte hex)
                        </label>
                        <Input
                          id="delivery-key"
                          type="password"
                          value={deliveryKey}
                          onChange={(event) => setDeliveryKey(event.target.value)}
                          placeholder="0x…64 hex characters"
                          autoComplete="off"
                        />
                        <p className="text-xs text-[#574E47]">Never share or persist this key outside the delivery flow.</p>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <label htmlFor="delivery-url" className="block text-sm font-medium text-[#14100E]">
                        Deliverable link (Figma, Drive, Frame.io, or ZIP URL)
                      </label>
                      <Input
                        id="delivery-url"
                        value={deliveryUrl}
                        onChange={(e) => setDeliveryUrl(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label htmlFor="delivery-note" className="block text-sm font-medium text-[#14100E]">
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
                    variant="primary"
                    disabled={deliverySubmitting}
                    demoHint={isLiveDeal ? 'Encrypts locally and submits the delivery manifest to the API' : 'UI preview — switches preview to DELIVERED without upload'}
                  >
                    {deliverySubmitting ? 'Encrypting and submitting…' : isLiveDeal ? 'Submit encrypted delivery' : 'Submit delivery (preview)'}
                  </DemoActionButton>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'DELIVERED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <div className="flex items-start gap-2.5">
                  <Clock className="h-5 w-5 text-[#9A5B00] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Waiting for client review</CardTitle>
                    <CardDescription>
                      Review window ends{' '}
                      {formatDateTimeUtc(deal.delivery?.reviewEndsAtIso ?? deal.deliveryDeadlineIso)}.
                      After that the payment releases automatically unless the client approves, opens
                      a dispute, or an operator intervenes.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {deliverySubmittedPreview ? (
                  <p className="text-xs font-medium text-[#146C43]">
                    Preview only — delivery form state changed locally. No files or invoices changed.
                  </p>
                ) : null}
                <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1.5 text-sm">
                  <p className="font-medium text-[#14100E]">
                    {isLiveDeal ? 'Submitted encrypted deliverable' : 'Submitted deliverable'}
                  </p>
                  <p className="font-mono-tabular text-xs text-[#B33F16] break-all">{deliveryUrl}</p>
                  <p className="text-xs text-[#574E47]">{deliveryNote}</p>
                </div>
                <Link
                  to={`/d/${deal.token}/status?preview=DELIVERED`}
                  className={buttonClasses('outline', 'sm')}
                >
                  Open client review screen
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'DISPUTED' ? (
            <Card className="border-[#DC2626]">
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Holdly is reviewing — funds stay locked.</CardTitle>
                    <CardDescription>
                      {deal.disputeReason ??
                        'Client opened a review dispute. Funds remain held while scope notes are checked.'}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 text-sm text-[#574E47]">
                No payout or refund action can occur until review is closed.
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'RELEASED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#E7F6EE]/70 rounded-t-2xl">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#146C43] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <CardTitle>Funds released on approval</CardTitle>
                    <CardDescription>
                      {deal.closedReason ??
                        (isLiveDeal
                          ? 'Client approved delivery. Settlement ran on CKB testnet.'
                          : 'Client approved delivery. Net balance credited in the demo settlement asset.')}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                {isLiveDeal ? (
                  <p className="text-sm text-[#574E47]">Printable receipts are available for fixture previews only.</p>
                ) : (
                  <>
                    <Link to={`/deals/${deal.id}/receipt`} className={buttonClasses('outline', 'md')}>
                      <Receipt className="h-4 w-4" aria-hidden="true" />
                      <span>View receipt preview</span>
                    </Link>
                  </>
                )}
              </CardContent>
            </Card>
          ) : null}

          {activeState === 'REFUNDED' || activeState === 'EXPIRED' ? (
            <Card>
              <CardHeader className="border-b border-dashed border-[#DDD7CE]">
                <CardTitle>Deal closed ({activeState})</CardTitle>
                <CardDescription>
                  {deal.closedReason ?? getStateDescription(activeState)}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 flex flex-wrap gap-3">
                {isLiveDeal ? (
                  <p className="text-sm text-[#574E47]">Receipt printing is not available for live deals yet.</p>
                ) : (
                  <Link to={`/deals/${deal.id}/receipt`} className={buttonClasses('outline', 'sm')}>
                    View closed receipt preview
                  </Link>
                )}
                <Link to="/deals/new" className={buttonClasses('ghost', 'sm')}>
                  Create a new deal
                </Link>
              </CardContent>
            </Card>
          ) : null}

          {/* Timeline */}
          <Card>
            <CardHeader className="border-b border-dashed border-[#DDD7CE]">
              <CardTitle>Deal timeline</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <DealTimeline events={deal.events} />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="border-b border-dashed border-[#DDD7CE]">
              <CardTitle>Client link</CardTitle>
              <CardDescription>
                {isLiveDeal ? 'Live buyer link — testnet checkout is connected. Share the capability link below.' : 'Local fixture link — no payment action is connected.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              {shareUrl ? (
                <CopyLink url={shareUrl} />
              ) : (
                <p className="text-xs text-[#574E47] leading-relaxed">
                  No buyer link has been issued in this session. Use{' '}
                  <span className="font-medium text-[#14100E]">Issue / rotate buyer link</span> below,
                  then share the generated link. A link without the capability cannot open the buyer
                  view.
                </p>
              )}
              {isLiveDeal ? (
                <div className="space-y-2 rounded-xl border border-dashed border-[#CBC3B7] bg-[#F8F7F4] p-3">
                  <button
                    type="button"
                    className={buttonClasses('outline', 'sm')}
                    onClick={handleIssueBuyerLink}
                    disabled={buyerLinkBusy}
                  >
                    {buyerLinkBusy ? 'Issuing buyer link…' : 'Issue / rotate buyer link'}
                  </button>
                  <p className="text-xs text-[#574E47] leading-relaxed">
                    Buyer access is embedded after <code>#</code> and shown only once. Issuing a new link
                    immediately invalidates the previous one.
                  </p>
                  {buyerLinkError ? (
                    <p role="alert" className="text-xs text-[#B42318]">
                      {buyerLinkError}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {!isLiveDeal ? (
                  <Link to={`/deals/${deal.id}/receipt`} className={buttonClasses('outline', 'sm')}>
                    Receipt preview
                  </Link>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="bg-[#1C1714] text-white py-4 border-b-[1.5px] border-[#14100E]">
              <CardTitle className="text-white text-base">Fee breakdown</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="creator" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
