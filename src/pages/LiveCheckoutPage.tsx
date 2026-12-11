import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Hourglass, Lock, Wallet } from 'lucide-react';
import { CopyLink } from '../components/holdly/CopyLink';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { calculateDealFees, formatUsdFromCents } from '../features/deals/money';
import {
  captureBuyerTokenFromHash,
  getPublicDeal,
  getServerFiberMode,
  getVault,
  payHostedInvoice,
  type ApiDeal,
  type ServerFiberMode,
  type VaultProjection,
} from '../lib/api';

const POLL_INTERVAL_MS = 5_000;

function shortHash(value: string): string {
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

function formatIso(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '—';
}

export function LiveCheckoutPage({ token }: { token: string }) {
  const [deal, setDeal] = useState<ApiDeal | null>(null);
  const [vault, setVault] = useState<VaultProjection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [fiberMode, setFiberMode] = useState<ServerFiberMode>('unknown');

  useEffect(() => {
    let cancelled = false;
    void getServerFiberMode().then((mode) => {
      if (!cancelled) setFiberMode(mode);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    captureBuyerTokenFromHash(token);
    let cancelled = false;

    const load = async () => {
      try {
        const [nextDeal, nextVault] = await Promise.all([getPublicDeal(token), getVault(token)]);
        if (cancelled) return;
        setDeal(nextDeal);
        setVault(nextVault);
        setError(null);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Unable to load this checkout.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const interval = window.setInterval(() => {
      void load();
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [token]);

  if (loading && !deal) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <Link to={`/d/${token}`} className={buttonClasses('outline', 'sm')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to deal
        </Link>
        <h1 className="font-display text-3xl font-extrabold text-[#14100E]">Testnet checkout</h1>
        <p className="text-sm text-[#574E47]">Loading the live payment hold…</p>
      </div>
    );
  }

  if (!deal || !vault) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <Link to={`/d/${token}`} className={buttonClasses('outline', 'sm')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to deal
        </Link>
        <h1 className="font-display text-3xl font-extrabold text-[#14100E]">Checkout unavailable</h1>
        <p className="text-sm text-[#574E47]">
          {error ?? 'This buyer link is missing or expired. Ask the creator for a fresh link.'}
        </p>
      </div>
    );
  }

  const fees = calculateDealFees(Number(deal.amountMinor));
  const invoice = vault.paymentInvoice;

  const handleHostedPay = async () => {
    setPaying(true);
    setPayError(null);
    try {
      const result = await payHostedInvoice(token, 'PAYMENT');
      if (result.vault) setVault(result.vault);
    } catch (cause) {
      setPayError(cause instanceof Error ? cause.message : 'The hosted testnet payment failed.');
    } finally {
      setPaying(false);
    }
  };


  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <Link
        to={`/d/${token}`}
        className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to deal overview</span>
      </Link>

      <div className="border-b border-[#CBC3B7] pb-6 space-y-2">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B33F16]">
          Live testnet checkout · no card is charged
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">{deal.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <StateBadge state={vault.status} />
          <span className="text-sm text-[#574E47]">{deal.settlementAsset} settlement · testnet only</span>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b border-dashed border-[#DDD7CE]">
          <CardTitle>Amount due</CardTitle>
          <CardDescription>
            Totals include the buyer fee. The creator receives the net amount after delivery is approved.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-[#574E47]">Total to hold</span>
            <span className="font-display text-2xl font-extrabold text-[#14100E]">
              {formatUsdFromCents(fees.buyerTotalDueCents)}
            </span>
          </div>
          <p className="text-xs font-mono-tabular text-[#574E47]">
            Fiber amount:{' '}
            {invoice ? `${invoice.amountBaseUnits} base units · ${invoice.settlementAsset}` : 'not issued yet'}
          </p>
        </CardContent>
      </Card>

      {!invoice ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex items-center gap-2">
              <Hourglass className="h-5 w-5 text-[#9A5B00]" aria-hidden="true" />
              <CardTitle>Waiting for the creator to prepare the payment hold</CardTitle>
            </div>
            <CardDescription>
              The creator must create the commitment-first Fiber hold before this checkout can issue
              an invoice. This page refreshes automatically.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {invoice.state === 'RECEIVED' || invoice.state === 'PAID' ? (
                  <CheckCircle2 className="h-5 w-5 text-[#146C43]" aria-hidden="true" />
                ) : invoice.state === 'EXPIRED' || invoice.state === 'CANCELLED' ? (
                  <Hourglass className="h-5 w-5 text-[#9A5B00]" aria-hidden="true" />
                ) : (
                  <Clock className="h-5 w-5 text-[#B33F16]" aria-hidden="true" />
                )}
                <CardTitle>Fiber payment hold</CardTitle>
              </div>
              <span className="text-xs font-mono-tabular text-[#574E47]">invoice {invoice.state}</span>
            </div>
            <CardDescription>
              Pay this testnet invoice from a Fiber wallet. This page refreshes from the vault;
              the reconcile worker updates it when the merchant node reports receipt.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <CopyLink url={invoice.invoiceString ?? ''} label="Fiber hold invoice" hint="testnet" />

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-tabular">
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2">
                <dt className="text-[#574E47]">Payment hash</dt>
                <dd className="text-[#14100E] break-all" title={invoice.paymentHash}>
                  {shortHash(invoice.paymentHash)}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2">
                <dt className="text-[#574E47]">Invoice expiry</dt>
                <dd className="text-[#14100E]">{formatIso(invoice.expiresAt)}</dd>
              </div>
            </dl>

            <div className="flex items-start gap-2.5 rounded-xl border border-[#CBC3B7] bg-white p-3 text-sm">
              <Lock className="h-4 w-4 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
              <p className="text-[#574E47] leading-relaxed">
                {invoice.state === 'OPEN'
                  ? 'Waiting for payment. Funds are held by the Fiber hold invoice until the creator delivers and you approve release.'
                  : invoice.state === 'RECEIVED'
                    ? 'Payment received and held. The creator can now fund the delivery bond and submit the encrypted deliverable.'
                    : invoice.state === 'PAID'
                      ? 'Payment settled. The delivery key becomes available after a successful release.'
                      : 'This invoice is no longer payable. Ask the creator to issue a fresh link.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {invoice.state === 'OPEN' ? (
                <button
                  type="button"
                  onClick={handleHostedPay}
                  disabled={paying}
                  className={buttonClasses('primary', 'md')}
                >
                  {paying
                    ? 'Paying…'
                    : fiberMode === 'simulated'
                      ? 'Pay (simulated settlement)'
                      : 'Pay from shared testnet wallet'}
                </button>
              ) : null}
              <Link to={`/d/${token}/status`} className={buttonClasses('outline', 'md')}>
                <Wallet className="h-4 w-4" aria-hidden="true" />
                Open live deal status
              </Link>
            </div>

            {invoice.state === 'OPEN' ? (
              <p className="text-xs text-[#574E47]">
                {fiberMode === 'simulated'
                  ? 'Simulated settlement: this server replaced the Fiber node, so no funds move and no chain is involved. Every other step — holds, delivery, approval, decrypt, receipt — is the production code path.'
                  : 'The shared wallet pays from the demo Fiber buyer node. It holds testnet CKB only — no card, no real money, and the payment stays in escrow until you approve.'}
              </p>
            ) : null}

            {payError ? (
              <p role="alert" className="text-xs text-[#DC2626]">
                {payError}
              </p>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
