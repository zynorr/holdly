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
        className="rounded-[2px] bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]"
      >
        <ShieldAlert className="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Admin preview only:</strong> Static inspection table showing mock Fiber hold-invoice
          states, held-TLC expiries, and audit entries. No Fiber RPC or database is connected.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCDCD8] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
            [System inspection · Static fixture table]
          </p>
          <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
            Admin &amp; hold-invoice inspector
          </h1>
          <p className="text-sm text-[#535353] mt-1">
            Inspect simulated deal states alongside mock Fiber invoice states before API wiring.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled
            title="Not available in this preview."
            aria-describedby="reconcile-gate-note"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Reconcile</span>
          </Button>
          <span id="reconcile-gate-note" className="text-xs font-mono-tabular text-[#535353]">
            Not wired in this demo.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-8 overflow-hidden border-[#111111]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <CardTitle>Deals &amp; mock Fiber states</CardTitle>
            <CardDescription>Select a row to inspect its simulated audit log.</CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#111111] bg-[#111111] text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#D4D4D4]">
                  <th className="py-3 px-4 font-medium">Deal</th>
                  <th className="py-3 px-4 font-medium">Deal state</th>
                  <th className="py-3 px-4 font-medium">Mock Fiber invoice</th>
                  <th className="py-3 px-4 font-medium">Bond hold</th>
                  <th className="py-3 px-4 font-medium">Held-TLC expiry</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCDCD8]">
                {MOCK_DEALS.map((deal) => {
                  const isSelected = deal.id === selectedDeal.id;
                  return (
                    <tr
                      key={deal.id}
                      className={cn(
                        'transition-colors',
                        isSelected ? 'bg-[#F5F3FF]/70' : 'hover:bg-[#F5F5F5]',
                      )}
                    >
                      <td className="py-3 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => setSelectedDeal(deal)}
                          className="text-left font-medium text-[#111111] hover:text-[#6D28D9] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] rounded-[2px]"
                        >
                          {deal.title}
                        </button>
                        <p className="text-xs font-mono-tabular text-[#535353] mt-0.5">
                          {deal.demoInvoiceRef}
                        </p>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <StateBadge state={deal.state} showCode />
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#111111]">
                        {deal.fiberInvoiceState}
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs">
                        <span className="text-[#111111]">{deal.bondInvoiceState ?? '—'}</span>
                        {deal.bondBps > 0 ? (
                          <p className="text-[#535353] mt-0.5">{deal.bondState}</p>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 align-top font-mono-tabular text-xs text-[#535353] whitespace-nowrap">
                        {formatDateTimeUtc(deal.heldTlcExpiryIso)}
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <Money amountUsdCents={deal.amountUsdCents} className="text-sm font-medium text-[#111111]" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-4 border-[#111111]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <CardTitle>Mock audit log</CardTitle>
            <CardDescription>{selectedDeal.title}</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="space-y-3">
              {selectedDeal.auditLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-semibold text-[#111111]">
                      {entry.action}
                    </span>
                    <span className="font-mono-tabular text-[#535353]">{entry.actor}</span>
                  </div>
                  <p className="text-[#535353]">{entry.note}</p>
                  <p className="font-mono-tabular text-xs text-[#535353]">
                    {formatDateTimeUtc(entry.timestampIso)}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-2 flex flex-wrap gap-3 text-xs font-mono-tabular">
              <Link to={`/deals/${selectedDeal.id}`} className="text-[#6D28D9] font-medium hover:underline">
                Creator deal view
              </Link>
              <Link
                to={`/d/${selectedDeal.token}/status`}
                className="text-[#6D28D9] font-medium hover:underline"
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
