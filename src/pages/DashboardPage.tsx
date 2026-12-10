import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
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
import { getCreatorDeals, type CreatorDealSummary } from '../lib/api';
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
      return 'Await client review';
    case 'DISPUTED':
      return 'View dispute';
    case 'RELEASED':
      return 'Receipt & settlement';
    case 'REFUNDED':
    case 'EXPIRED':
      return 'View closed deal';
  }
}

export function DashboardPage() {
  const [filter, setFilter] = useState<FilterGroup>('ALL');
  const [query, setQuery] = useState('');
  const [showEmptyPreview, setShowEmptyPreview] = useState(false);
  const [liveDeals, setLiveDeals] = useState<CreatorDealSummary[]>([]);
  const [liveState, setLiveState] = useState<'checking' | 'ready' | 'signed-out'>('checking');
  const prefersReducedMotion = useReducedMotion();
  const liveMode = liveState === 'ready';

  useEffect(() => {
    let cancelled = false;
    getCreatorDeals()
      .then((deals) => {
        if (cancelled) return;
        setLiveDeals(deals);
        setLiveState('ready');
      })
      .catch(() => {
        if (!cancelled) setLiveState('signed-out');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fixture deals drive the summary; live API deals render separately above.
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDD7CE] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47]">
            {liveMode ? 'Creator workspace · CKB testnet' : 'Creator workspace · local fixture preview'}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
            Escrow deals
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!liveMode ? (
            <button
              type="button"
              onClick={() => setShowEmptyPreview((prev) => !prev)}
              className={buttonClasses('outline', 'sm')}
            >
              {showEmptyPreview ? 'Show fixture deals' : 'Preview empty state'}
            </button>
          ) : null}
          <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create deal</span>
          </Link>
        </div>
      </div>

      {/* Live API deals */}
      {liveState === 'ready' ? (
        <Card className="overflow-hidden">
          <div className="px-6 py-3.5 bg-[#1C1714] border-b-[1.5px] border-[#14100E] flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#FFC83D]">
              Live testnet deals · {liveDeals.length}
            </p>
            <p className="text-xs font-mono-tabular text-[#D8CEC2]">API-backed · CKB testnet</p>
          </div>
          {liveDeals.length === 0 ? (
            <div className="px-6 py-6 space-y-3">
              <p className="text-sm font-medium text-[#14100E]">No live deals yet</p>
              <p className="text-xs text-[#574E47]">
                Your first deal is saved to the testnet database and gets a shareable buyer link.
              </p>
              <Link to="/deals/new" className={buttonClasses('primary', 'sm')}>
                Create your first deal
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#DDD7CE]">
              {liveDeals.map((deal) => (
                <Link
                  key={deal.id}
                  to={`/deals/${deal.publicId}`}
                  className="px-4 sm:px-6 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-4 items-start lg:items-center hover:bg-[#F8F7F4] transition-colors"
                >
                  <div className="lg:col-span-6 min-w-0">
                    <p className="text-[15px] font-semibold text-[#14100E] truncate">{deal.title}</p>
                    <p className="text-xs text-[#574E47] font-mono-tabular truncate">
                      {deal.publicId} · {deal.buyerName ?? 'Client'}
                    </p>
                  </div>
                  <div className="lg:col-span-3">
                    <StateBadge state={deal.status} />
                  </div>
                  <div className="lg:col-span-2 text-xs font-mono-tabular text-[#574E47]">
                    {formatShortDate(deal.deadlineAt)}
                  </div>
                  <div className="lg:col-span-1 lg:text-right">
                    <Money amountUsdCents={Number(deal.amountMinor)} className="text-sm font-semibold text-[#14100E]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {!liveMode ? (
        <>
          {/* Unified 3-cell Vault Summary Ledger */}
          <div className="holdly-card grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DDD7CE] overflow-hidden">
        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47]">
            Held now · fixture data
          </p>
          <Money
            amountUsdCents={summary.heldNowUsdCents}
            className="text-3xl leading-tight font-bold text-[#B33F16]"
          />
          <p className="text-[13px] text-[#574E47]">
            {summary.heldCount} {summary.heldCount === 1 ? 'deal' : 'deals'} in escrow or review
          </p>
        </div>

        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47]">
            Released · fixture data
          </p>
          <Money
            amountUsdCents={summary.releasedUsdCents}
            className="text-3xl leading-tight font-bold text-[#146C43]"
          />
          <p className="text-[13px] text-[#574E47]">
            {summary.releasedCount} {summary.releasedCount === 1 ? 'deal' : 'deals'} shown as released in the preview
          </p>
        </div>

        <div className="p-6 space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47]">
            Awaiting payment · fixture data
          </p>
          <Money
            amountUsdCents={summary.awaitingPaymentUsdCents}
            className="text-3xl leading-tight font-bold text-[#B45309]"
          />
          <p className="text-[13px] text-[#574E47]">
            {summary.awaitingCount} {summary.awaitingCount === 1 ? 'link' : 'links'} shown open for checkout
          </p>
        </div>
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full bg-[#EFECE6] border border-[#CBC3B7] self-start"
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
                  'relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]',
                  active
                    ? 'text-[#FFC83D] font-semibold'
                    : 'text-[#574E47] hover:text-[#14100E]',
                )}
              >
                {active ? (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'dashboard-filter-pill'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#1C1714]"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="h-4 w-4 text-[#574E47] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by project or client"
            aria-label="Filter deals by project or client"
            className="pl-10 h-10 text-xs rounded-full"
          />
        </div>
      </div>

      {/* Deal list or Empty state */}
      {allDeals.length === 0 ? (
        <EmptyState
          title="No deals yet"
          description="Create a deal to define the project scope, amount, deadline, and delivery terms."
          action={
            <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create deal</span>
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
        <Card className="overflow-hidden">
          <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-6 py-3.5 bg-[#1C1714] border-b-[1.5px] border-[#14100E] text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#FFC83D]">
            <div className="col-span-5">Project &amp; Client</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Deadline</div>
            <div className="col-span-1 text-right">Amount</div>
            <div className="col-span-2 text-right">Next action</div>
          </div>
          <div className="divide-y divide-[#DDD7CE]">
            {filteredDeals.map((deal) => (
              <div
                key={deal.id}
                className="p-4 sm:px-6 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start lg:items-center hover:bg-[#F8F7F4] transition-colors"
              >
                <div className="lg:col-span-5 min-w-0 space-y-0.5">
                  <Link
                    to={`/deals/${deal.id}`}
                    className="text-[15px] font-semibold text-[#14100E] hover:text-[#B33F16] hover:underline underline-offset-4 block truncate"
                  >
                    {deal.title}
                  </Link>
                  <p className="text-[13px] text-[#574E47] truncate">
                    {deal.buyer.name} · {deal.category}
                  </p>
                </div>

                <div className="lg:col-span-2">
                  <StateBadge state={deal.state} />
                </div>

                <div className="lg:col-span-2 text-[13px] font-mono-tabular text-[#574E47]">
                  {formatShortDate(deal.deliveryDeadlineIso)}
                </div>

                <div className="lg:col-span-1 lg:text-right">
                  <Money
                    amountUsdCents={deal.amountUsdCents}
                    className="text-[15px] font-semibold text-[#14100E]"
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
        </>
      ) : (
        <p className="text-xs text-[#574E47]">
          Fixture deal states are in the{' '}
          <Link to="/demo" className="underline underline-offset-4 hover:text-[#14100E]">
            demo gallery
          </Link>
          . Live deals above are persisted in the testnet database.
        </p>
      )}
    </div>
  );
}
