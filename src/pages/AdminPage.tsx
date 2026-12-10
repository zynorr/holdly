import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Wrench } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Textarea } from '../components/ui/input';
import { formatDateTimeUtc, MOCK_DEALS } from '../features/deals/mock-data';
import type { Deal } from '../features/deals/types';
import {
  listOpenDisputes,
  payBondToBuyerAsOperator,
  refundDealAsOperator,
  releaseDealAsOperator,
  resolveDisputeAsOperator,
  seizeBondAsOperator,
  type OpenDisputeSummary,
} from '../lib/api';
import { cn } from '../lib/utils';

export function AdminPage() {
  const [selectedDeal, setSelectedDeal] = useState<Deal>(MOCK_DEALS[2] ?? MOCK_DEALS[0]!);
  const [operatorToken, setOperatorToken] = useState('');
  const [publicId, setPublicId] = useState('');
  const [buyerInvoice, setBuyerInvoice] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [disputes, setDisputes] = useState<OpenDisputeSummary[]>([]);
  const [disputesBusy, setDisputesBusy] = useState(false);
  const [disputesError, setDisputesError] = useState<string | null>(null);

  const run = async (label: string, action: () => Promise<{ status: string; bondStatus: string }>) => {
    if (!operatorToken.trim() || !publicId.trim()) {
      setError('Enter the operator token and a deal public ID.');
      return;
    }
    if (!window.confirm(`${label} for ${publicId}? This changes testnet vault state.`)) return;
    setBusy(true);
    setError(null);
    setOutcome(null);
    try {
      const vault = await action();
      setOutcome(`${label} complete · deal ${vault.status} · bond ${vault.bondStatus}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `${label} failed.`);
    } finally {
      setBusy(false);
    }
  };

  const loadDisputes = async () => {
    if (!operatorToken.trim()) {
      setDisputesError('Enter the operator token first.');
      return;
    }
    setDisputesBusy(true);
    setDisputesError(null);
    try {
      setDisputes(await listOpenDisputes(operatorToken.trim()));
    } catch (cause) {
      setDisputesError(cause instanceof Error ? cause.message : 'Unable to load disputes.');
    } finally {
      setDisputesBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div
        role="region"
        aria-label="Admin preview banner"
        className="rounded-xl bg-[#FEF3C7] border-[1.5px] border-[#D97706] px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]"
      >
        <ShieldAlert className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Testnet operator console:</strong> the actions below call the live API with the operator
          token from your environment. The table further down remains a static fixture inspector.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBC3B7] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
            System inspection · Static fixture table
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
            Operator console &amp; fixture inspector
          </h1>
          <p className="text-sm text-[#574E47] mt-1">
            The table below is a static fixture inspector. Use the operator console above for live
            testnet actions.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <span className="text-xs font-mono-tabular text-[#574E47]">
            Reconciliation runs in the worker process.
          </span>
        </div>
      </div>
      <Card>
        <CardHeader className="border-b border-dashed border-[#DDD7CE]">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[#B33F16]" aria-hidden="true" />
            <CardTitle>Operator actions</CardTitle>
          </div>
          <CardDescription>
            Refund, release, seize, pay a seized bond, or resolve a dispute. The token stays in this tab
            and is never stored by the app.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="operator-token" className="block text-sm font-medium text-[#14100E]">
                Operator token
              </label>
              <Input
                id="operator-token"
                type="password"
                value={operatorToken}
                onChange={(event) => setOperatorToken(event.target.value)}
                autoComplete="off"
                placeholder="x-holdly-operator-token"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="operator-deal" className="block text-sm font-medium text-[#14100E]">
                Deal public ID
              </label>
              <Input
                id="operator-deal"
                value={publicId}
                onChange={(event) => setPublicId(event.target.value.toUpperCase())}
                placeholder="e.g. CKB1DOLLAR01"
                className="font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClasses('outline', 'sm')}
              disabled={busy}
              onClick={() => void run('Release', () => releaseDealAsOperator(publicId.trim(), operatorToken.trim()))}
            >
              Release payment
            </button>
            <button
              type="button"
              className={buttonClasses('outline', 'sm')}
              disabled={busy}
              onClick={() => void run('Refund', () => refundDealAsOperator(publicId.trim(), operatorToken.trim()))}
            >
              Refund buyer
            </button>
            <button
              type="button"
              className={buttonClasses('outline', 'sm')}
              disabled={busy}
              onClick={() => void run('Seize bond', () => seizeBondAsOperator(publicId.trim(), operatorToken.trim()))}
            >
              Seize bond
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="operator-invoice" className="block text-sm font-medium text-[#14100E]">
              Buyer payout invoice (seized bond)
            </label>
            <Textarea
              id="operator-invoice"
              value={buyerInvoice}
              onChange={(event) => setBuyerInvoice(event.target.value)}
              rows={2}
              placeholder="Fiber invoice for the buyer's payout"
              className="font-mono-tabular text-xs"
            />
            <button
              type="button"
              className={buttonClasses('outline', 'sm')}
              disabled={busy || !buyerInvoice.trim()}
              onClick={() =>
                void run('Bond payout', () =>
                  payBondToBuyerAsOperator(publicId.trim(), buyerInvoice.trim(), operatorToken.trim()),
                )
              }
            >
              Pay seized bond to buyer
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="operator-note" className="block text-sm font-medium text-[#14100E]">
              Dispute resolution note
            </label>
            <Input
              id="operator-note"
              value={resolutionNote}
              onChange={(event) => setResolutionNote(event.target.value)}
              placeholder="Optional note recorded with the resolution"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {(['release', 'refund'] as const).map((resolution) => (
                <button
                  key={resolution}
                  type="button"
                  className={buttonClasses('outline', 'sm')}
                  disabled={busy}
                  onClick={() =>
                    void run(`Resolve dispute (${resolution})`, () =>
                      resolveDisputeAsOperator(publicId.trim(), resolution, resolutionNote, operatorToken.trim()),
                    )
                  }
                >
                  Resolve dispute → {resolution}
                </button>
              ))}
            </div>
          </div>

          {outcome ? (
            <p role="status" className="rounded-xl border border-[#146C43]/30 bg-[#E7F6EE] px-3 py-2 text-xs text-[#146C43]">
              {outcome}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B42318]">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-dashed border-[#DDD7CE]">
          <CardTitle>Open disputes</CardTitle>
          <CardDescription>
            Unresolved cases, newest last. Select one to load its public ID into the actions above.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={buttonClasses('outline', 'sm')}
              onClick={() => void loadDisputes()}
              disabled={disputesBusy}
            >
              {disputesBusy ? 'Loading…' : 'Refresh open disputes'}
            </button>
            <span className="text-xs font-mono-tabular text-[#574E47]">{disputes.length} open</span>
          </div>

          {disputesError ? (
            <p role="alert" className="text-xs text-[#B42318]">
              {disputesError}
            </p>
          ) : null}

          {disputes.length === 0 ? (
            <p className="text-xs text-[#574E47]">
              No disputes loaded. Enter the operator token and refresh.
            </p>
          ) : (
            <div className="divide-y divide-[#DDD7CE]">
              {disputes.map((dispute) => (
                <div key={dispute.publicId} className="py-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#14100E]">
                      {dispute.title || dispute.publicId}{' '}
                      <span className="font-mono-tabular text-xs text-[#574E47]">{dispute.publicId}</span>
                    </p>
                    <button
                      type="button"
                      className={buttonClasses('outline', 'sm')}
                      onClick={() => setPublicId(dispute.publicId)}
                    >
                      Use in actions
                    </button>
                  </div>
                  <p className="text-xs text-[#574E47]">{dispute.reason ?? 'No reason provided.'}</p>
                  {dispute.evidence ? (
                    <p className="text-xs text-[#574E47] break-all">Evidence: {dispute.evidence}</p>
                  ) : null}
                  <p className="text-xs font-mono-tabular text-[#8A7F76]">
                    {formatDateTimeUtc(dispute.createdAt)} · {dispute.dealStatus}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8 overflow-hidden">
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <CardTitle>Deals &amp; mock Fiber states</CardTitle>
            <CardDescription>Select a row to inspect its simulated audit log.</CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-[1.5px] border-[#14100E] bg-[#1C1714] text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#FFC83D]">
                  <th className="py-3 px-4 font-medium">Deal</th>
                  <th className="py-3 px-4 font-medium">Deal state</th>
                  <th className="py-3 px-4 font-medium">Mock Fiber invoice</th>
                  <th className="py-3 px-4 font-medium">Bond hold</th>
                  <th className="py-3 px-4 font-medium">Held-TLC expiry</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD7CE]">
                {MOCK_DEALS.map((deal) => {
                  const isSelected = deal.id === selectedDeal.id;
                  return (
                    <tr
                      key={deal.id}
                      className={cn(
                        'transition-colors',
                        isSelected ? 'bg-[#FFF0E5]/70' : 'hover:bg-[#F8F7F4]',
                      )}
                    >
                      <td className="py-3 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => setSelectedDeal(deal)}
                          className="text-left font-medium text-[#14100E] hover:text-[#B33F16] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E] rounded"
                        >
                          {deal.title}
                        </button>
                        <p className="text-xs font-mono-tabular text-[#574E47] mt-0.5">
                          {deal.demoInvoiceRef}
                        </p>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <StateBadge state={deal.state} showCode />
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#14100E]">
                        {deal.fiberInvoiceState}
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#14100E]">
                        {deal.bondBps > 0 ? (deal.bondInvoiceState ?? '—') : '—'}
                        {deal.bondBps > 0 ? (
                          <span className="block text-[#574E47] mt-0.5">{deal.bondState}</span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#574E47] whitespace-nowrap">
                        {formatDateTimeUtc(deal.heldTlcExpiryIso)}
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <Money amountUsdCents={deal.amountUsdCents} className="text-sm font-medium text-[#14100E]" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <CardTitle>Mock audit log</CardTitle>
            <CardDescription>{selectedDeal.title}</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="space-y-3">
              {selectedDeal.auditLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-semibold text-[#14100E]">
                      {entry.action}
                    </span>
                    <span className="font-mono-tabular text-[#574E47]">{entry.actor}</span>
                  </div>
                  <p className="text-[#574E47]">{entry.note}</p>
                  <p className="font-mono-tabular text-xs text-[#574E47]">
                    {formatDateTimeUtc(entry.timestampIso)}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-mono-tabular">
              <Link to={`/deals/${selectedDeal.id}`} className="text-[#B33F16] font-medium hover:underline">
                Creator deal view
              </Link>
              <Link
                to={`/d/${selectedDeal.token}/status`}
                className="text-[#B33F16] font-medium hover:underline"
              >
                Client status view
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
