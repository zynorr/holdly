import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { formatDateTimeUtc, MOCK_DEALS } from '../features/deals/mock-data';
import type { Deal } from '../features/deals/types';
import { cn } from '../lib/utils';

export function AdminPage() {
  const [selectedDeal, setSelectedDeal] = useState<Deal>(MOCK_DEALS[2] ?? MOCK_DEALS[0]!);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div
        role="region"
        aria-label="Admin preview banner"
        className="rounded-xl bg-[#FEF3C7] border-[1.5px] border-[#D97706] px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]"
      >
        <ShieldAlert className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Admin preview only:</strong> Static inspection table showing mock Fiber hold-invoice
          states, held-TLC expiries, and audit entries. No Fiber RPC or database is connected.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBC3B7] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
            System inspection · Static fixture table
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
            Admin &amp; hold-invoice inspector
          </h1>
          <p className="text-sm text-[#574E47] mt-1">
            Inspect simulated deal states alongside mock Fiber invoice states before Gate 0 wiring.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled
            title="Enabled after Gate 0."
            aria-describedby="reconcile-gate-note"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Reconcile</span>
          </Button>
          <span id="reconcile-gate-note" className="text-xs font-mono-tabular text-[#574E47]">
            Enabled after Gate 0.
          </span>
        </div>
      </div>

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
