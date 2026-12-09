import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus, Search } from 'lucide-react';
import { EmptyState } from '../components/holdly/EmptyState';
import { Money } from '../components/holdly/Money';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import {
  computeDashboardSummary,
  formatShortDate,
  MOCK_DEALS,
} from '../features/deals/mock-data';
import type { Deal, DealState } from '../features/deals/types';
import { cn } from '../lib/utils';

type FilterGroup = 'ALL' | 'ACTIVE' | 'CLOSED';

function getNextActionLabel(state: DealState): string {
  switch (state) {
    case 'DRAFT':
      return 'Review & share';
    case 'AWAITING_PAYMENT':
      return 'View client link';
    case 'AWAITING_BOND':
      return 'Fund delivery bond';
    case 'FUNDS_LOCKED':
      return 'Submit delivery';
    case 'DELIVERED':
      return 'Track 48h review';
    case 'DISPUTED':
      return 'View dispute';
    case 'RELEASED':
      return 'Receipt & cash-out';
    case 'REFUNDED':
    case 'EXPIRED':
      return 'View closed deal';
  }
}

export function DashboardPage() {
  const [filter, setFilter] = useState<FilterGroup>('ALL');
  const [query, setQuery] = useState('');
  const [showEmptyPreview, setShowEmptyPreview] = useState(false);

  // TODO(integration): Fetch authenticated creator deals from PostgreSQL after Gate 0.
  const allDeals: readonly Deal[] = showEmptyPreview ? [] : MOCK_DEALS;
  const summary = useMemo(() => computeDashboardSummary(allDeals), [allDeals]);

  const filteredDeals = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return allDeals.filter((deal) => {
      const matchesFilter =
        filter === 'ALL'
          ? true
          : filter === 'ACTIVE'
            ? ['DRAFT', 'AWAITING_PAYMENT', 'AWAITING_BOND', 'FUNDS_LOCKED', 'DELIVERED', 'DISPUTED'].includes(deal.state)
            : ['RELEASED', 'REFUNDED', 'EXPIRED'].includes(deal.state);

      if (!matchesFilter) return false;
      if (!normalizedQuery) return true;
      return (
        deal.title.toLowerCase().includes(normalizedQuery) ||
        deal.buyer.name.toLowerCase().includes(normalizedQuery) ||
        deal.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [allDeals, filter, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCDCD8] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
            [Creator workspace · Wanjiku Kamau (Nairobi) · UI preview]
          </p>
          <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
            Escrow deals
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowEmptyPreview((prev) => !prev)}
            className="text-xs font-mono-tabular uppercase tracking-[0.04em] px-3.5 h-10 rounded-[2px] border border-[#DCDCD8] bg-white text-[#535353] hover:text-[#111111] hover:border-[#111111] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
          >
            {showEmptyPreview ? 'Show mock deals' : 'Preview empty state'}
          </button>
          <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create demo deal</span>
          </Link>
        </div>
      </div>

      {/* Unified 3-cell Escrow Summary Ledger */}
      <div className="rounded-[2px] bg-white border border-[#111111] holdly-card-shadow grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DCDCD8] overflow-hidden">
        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
            [Held now]
          </p>
          <Money
            amountUsdCents={summary.heldNowUsdCents}
            className="text-3xl leading-tight font-bold text-[#6D28D9]"
          />
          <p className="text-[13px] text-[#535353]">
            {summary.heldCount} {summary.heldCount === 1 ? 'deal' : 'deals'} in escrow or review
          </p>
        </div>

        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
            [Released]
          </p>
          <Money
            amountUsdCents={summary.releasedUsdCents}
            className="text-3xl leading-tight font-bold text-[#059669]"
          />
          <p className="text-[13px] text-[#535353]">
            {summary.releasedCount} {summary.releasedCount === 1 ? 'deal' : 'deals'} released in RUSD (net)
          </p>
        </div>

        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353]">
            [Awaiting payment]
          </p>
          <Money
            amountUsdCents={summary.awaitingPaymentUsdCents}
            className="text-3xl leading-tight font-bold text-[#D97706]"
          />
          <p className="text-[13px] text-[#535353]">
            {summary.awaitingCount} {summary.awaitingCount === 1 ? 'link' : 'links'} open for checkout
          </p>
        </div>
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-[2px] bg-[#EBEBE8] border border-[#DCDCD8] self-start"
          role="group"
          aria-label="Filter deals"
        >
          {(['ALL', 'ACTIVE', 'CLOSED'] as const).map((group) => {
            const active = filter === group;
            const label = group === 'ALL' ? 'All deals' : group === 'ACTIVE' ? 'In progress' : 'Closed';
            return (
              <button
                key={group}
                type="button"
                onClick={() => setFilter(group)}
                aria-pressed={active}
                className={cn(
                  'px-3 py-1.5 rounded-[2px] text-xs font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]',
                  active ? 'bg-[#111111] text-white font-semibold' : 'text-[#535353] hover:text-[#111111]',
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="h-4 w-4 text-[#535353] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by project or client"
            aria-label="Filter deals by project or client"
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Deal list or Empty state */}
      {allDeals.length === 0 ? (
        <EmptyState
          title="No deals yet"
          description="Create your first demo escrow link to preview how payment is held before work starts. Amounts between $300 and $1,000 fit this demo best."
          action={
            <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create demo deal</span>
            </Link>
          }
        />
      ) : filteredDeals.length === 0 ? (
        <EmptyState
          title="No matching deals"
          description="Clear your search query or switch back to All deals."
          action={
            <button
              type="button"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
              }}
              className={buttonClasses('outline', 'sm')}
            >
              Reset filters
            </button>
          }
        />
      ) : (
        <Card className="overflow-hidden border-[#111111]">
          <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-6 py-3 bg-[#111111] border-b border-[#111111] text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#D4D4D4]">
            <div className="col-span-5">Project &amp; Client</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Deadline</div>
            <div className="col-span-1 text-right">Amount</div>
            <div className="col-span-2 text-right">Next action</div>
          </div>
          <div className="divide-y divide-[#DCDCD8]">
            {filteredDeals.map((deal) => (
              <div
                key={deal.id}
                className="p-4 sm:px-6 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start lg:items-center hover:bg-[#F5F5F5] transition-colors"
              >
                <div className="lg:col-span-5 min-w-0 space-y-0.5">
                  <Link
                    to={`/deals/${deal.id}`}
                    className="text-[15px] font-semibold text-[#111111] hover:text-[#6D28D9] hover:underline underline-offset-4 block truncate"
                  >
                    {deal.title}
                  </Link>
                  <p className="text-[13px] text-[#535353] truncate">
                    {deal.buyer.name} · {deal.category}
                  </p>
                </div>

                <div className="lg:col-span-2">
                  <StateBadge state={deal.state} />
                </div>

                <div className="lg:col-span-2 text-[13px] font-mono-tabular text-[#535353]">
                  {formatShortDate(deal.deliveryDeadlineIso)}
                </div>

                <div className="lg:col-span-1 lg:text-right">
                  <Money
                    amountUsdCents={deal.amountUsdCents}
                    className="text-[15px] font-semibold text-[#111111]"
                  />
                </div>

                <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
                  <Link to={`/deals/${deal.id}`} className={buttonClasses('outline', 'sm')}>
                    <span>{getNextActionLabel(deal.state)}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
