import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { Button, buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { DEMO_CONVERSION_LABEL } from '../features/deals/constants';
import { formatDateTimeUtc, getDealById, isDealState } from '../features/deals/mock-data';
import { calculateDealFees } from '../features/deals/money';
import { buildLiveReceipt, type LiveReceiptModel } from '../features/deals/receipt';
import type { Deal } from '../features/deals/types';
import { getPublicDeal, getVault, captureBuyerTokenFromHash, type ApiDeal, type VaultProjection } from '../lib/api';

function ReceiptRow({
  label,
  children,
  strong = false,
}: {
  label: string;
  children: ReactNode;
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

function shortHash(value: string | null): string {
  if (!value) return '—';
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} kB`;
  return `${bytes} B`;
}

export function ReceiptPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const fixtureDeal = getDealById(id);

  const [liveDeal, setLiveDeal] = useState<ApiDeal | null>(null);
  const [liveVault, setLiveVault] = useState<VaultProjection | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => Boolean(id && !fixtureDeal));

  useEffect(() => {
    if (!id || fixtureDeal) return;
    // A buyer can open this receipt with /deals/<id>/receipt#k=<token>.
    captureBuyerTokenFromHash(id);
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const [deal, vault] = await Promise.all([getPublicDeal(id), getVault(id)]);
        if (cancelled) return;
        setLiveDeal(deal);
        setLiveVault(vault);
        setLiveError(null);
      } catch (error) {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : '';
          setLiveError(
            message.includes('No deal found')
              ? 'No deal matches this receipt link.'
              : message || 'Unable to load this receipt.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, fixtureDeal]);

  if (!fixtureDeal) {
    if (loading) {
      return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-3">
          <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Loading receipt…</h1>
          <p className="text-sm text-[#574E47]">Reading the deal and its live vault state.</p>
        </div>
      );
    }

    if (liveError || !liveDeal || !liveVault) {
      return (
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
          <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Receipt not found</h1>
          <p className="text-sm text-[#574E47]">
            {liveError ?? 'This receipt does not match a fixture or a live deal you can access.'}
          </p>
          <div className="flex flex-wrap gap-3">
            {id ? (
              <Link to={`/deals/${id}`} className={buttonClasses('primary', 'md')}>
                Back to deal
              </Link>
            ) : null}
            <Link to="/dashboard" className={buttonClasses('outline', 'md')}>
              Back to dashboard
            </Link>
          </div>
        </div>
      );
    }

    return <LiveReceiptView receipt={buildLiveReceipt(liveDeal, liveVault)} />;
  }

  return <FixtureReceipt deal={fixtureDeal} preview={searchParams.get('preview')} />;
}

function LiveReceiptView({ receipt }: { receipt: LiveReceiptModel }) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/deals/${receipt.publicId}`}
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
              Holdly escrow receipt
            </span>
          </div>
          <span className="font-mono-tabular text-xs border border-white/25 bg-white/10 px-2.5 py-1 rounded-lg text-[#FFC83D]">
            {receipt.publicId}
          </span>
        </div>

        <CardHeader className="border-b border-dashed border-[#CBC3B7] bg-[#F8F7F4]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14100E]">
                {receipt.title}
              </h1>
              <p className="text-xs font-mono-tabular text-[#574E47] mt-1">
                Deal created {formatDateTimeUtc(receipt.createdAt)} · delivery deadline{' '}
                {formatDateTimeUtc(receipt.deadlineAt)}
              </p>
            </div>
            <StateBadge state={receipt.status} />
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Creator
              </p>
              <p className="font-semibold text-[#14100E]">Deal owner</p>
              <p className="text-xs text-[#574E47]">Session-authenticated creator account</p>
            </div>
            <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-4 space-y-1">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Client
              </p>
              <p className="font-semibold text-[#14100E]">{receipt.buyerName}</p>
              <p className="text-xs text-[#574E47] break-all">{receipt.buyerEmail}</p>
            </div>
          </div>

          <div className="space-y-3 border-t border-dashed border-[#CBC3B7] pt-5">
            <ReceiptRow label="Project gross amount">
              <Money amountUsdCents={receipt.grossCents} className="font-medium text-[#14100E]" />
            </ReceiptRow>
            <ReceiptRow label="Client service fee (4.5%)">
              <Money amountUsdCents={receipt.buyerFeeCents} className="text-[#14100E]" />
            </ReceiptRow>
            <ReceiptRow label="Client total due" strong>
              <Money amountUsdCents={receipt.buyerTotalCents} className="font-semibold text-[#14100E]" />
            </ReceiptRow>
          </div>

          <div className="space-y-3 border-t border-dashed border-[#CBC3B7] pt-5">
            <ReceiptRow label="Creator escrow fee (3.0%)">
              <span className="font-mono-tabular text-[#574E47]">
                −<Money amountUsdCents={receipt.creatorEscrowFeeCents} className="inline" />
              </span>
            </ReceiptRow>
            <ReceiptRow label="Creator net after escrow fee" strong>
              <Money
                amountUsdCents={receipt.creatorNetCents}
                className="items-end font-semibold text-[#146C43]"
              />
            </ReceiptRow>
            <ReceiptRow label="Delivery bond">
              <Money amountUsdCents={receipt.bondCents} className="text-[#14100E]" />{' '}
              <span className="font-mono-tabular text-xs text-[#574E47]">· {receipt.bondStatus}</span>
            </ReceiptRow>
          </div>


          <div className="border-t border-dashed border-[#CBC3B7] pt-5 space-y-3">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
              Fiber records · {receipt.settlementAsset} testnet
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-tabular">
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2 space-y-1">
                <p className="text-[#574E47]">Payment invoice</p>
                <p className="text-[#14100E]">
                  {receipt.payment ? receipt.payment.state : 'not issued'}
                </p>
                <p className="text-[#574E47] break-all">
                  {receipt.payment ? `${receipt.payment.amountBaseUnits} base units` : '—'}
                </p>
                <p className="text-[#574E47]" title={receipt.payment?.paymentHash ?? undefined}>
                  hash {shortHash(receipt.payment?.paymentHash ?? null)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] px-3 py-2 space-y-1">
                <p className="text-[#574E47]">Bond invoice</p>
                <p className="text-[#14100E]">{receipt.bond ? receipt.bond.state : 'not issued'}</p>
                <p className="text-[#574E47] break-all">
                  {receipt.bond ? `${receipt.bond.amountBaseUnits} base units` : '—'}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#574E47]">
              A bond invoice in <span className="font-mono-tabular">CANCELLED</span> returns the
              creator&apos;s bond; <span className="font-mono-tabular">PAID</span> means it was settled
              (for example, seized and paid to the buyer).
            </p>
          </div>

          {receipt.delivery ? (
            <div className="border-t border-dashed border-[#CBC3B7] pt-5 space-y-2">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Encrypted delivery
              </p>
              <p className="font-medium text-[#14100E] break-all">
                {receipt.delivery.fileName ?? 'Unnamed file'} ·{' '}
                {formatBytes(receipt.delivery.sizeBytes)}
              </p>
              <p className="font-mono-tabular text-xs text-[#574E47] break-all">
                ciphertext {shortHash(receipt.delivery.ciphertextHash)} · plaintext{' '}
                {shortHash(receipt.delivery.plaintextHash)}
              </p>
            </div>
          ) : null}

          <p className="border-t border-dashed border-[#CBC3B7] pt-5 text-xs text-[#574E47]">
            Generated from the live deal and vault state. CKB testnet only — no real money moves.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}


function FixtureReceipt({ deal, preview }: { deal: Deal; preview: string | null }) {
  const displayState = isDealState(preview) ? preview : deal.state;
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
            <ReceiptRow label="Creator net after escrow fee" strong>
              <Money
                amountUsdCents={fees.creatorNetAfterEscrowCents}
                className="items-end font-semibold text-[#146C43]"
              />
            </ReceiptRow>
          </div>

          <div className="border-t border-dashed border-[#CBC3B7] pt-5 space-y-2">
            <p className="text-xs font-medium text-[#14100E]">Demo transaction hash — not on-chain.</p>
            <p className="font-mono-tabular text-xs text-[#574E47] break-all bg-[#F8F7F4] border border-[#CBC3B7] rounded-xl px-3.5 py-2.5">
              {demoTxHash}
            </p>
            <p className="text-xs text-[#574E47] pt-1">
              {DEMO_CONVERSION_LABEL} · Preview transaction only
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
