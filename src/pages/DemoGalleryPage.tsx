import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Money } from '../components/holdly/Money';
import { StateBadge, getStateDescription } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { formatShortDate, MOCK_DEALS } from '../features/deals/mock-data';

export function DemoGalleryPage() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-4 border-b border-[#CBC3B7] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B45309]">
            UI preview only · noindex
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
            All 9 deal states
          </h1>
          <p className="text-sm text-[#574E47] max-w-2xl">
            Inspect every Holdly lifecycle state with a dedicated mock deal. Open either the client
            status page or the creator workspace in that exact preview state.
          </p>
        </div>
        <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
          Create a demo deal
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {MOCK_DEALS.map((deal) => (
          <Card
            key={deal.id}
            className="flex flex-col justify-between min-w-0 transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#14100E]"
          >
            <CardHeader className="border-b border-dashed border-[#DDD7CE]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <StateBadge state={deal.state} showCode />
                <Money
                  amountUsdCents={deal.amountUsdCents}
                  className="text-lg font-semibold text-[#14100E]"
                />
              </div>
              <CardTitle className="font-display text-xl font-bold mt-3">{deal.title}</CardTitle>
              <CardDescription>{getStateDescription(deal.state)}</CardDescription>
            </CardHeader>

            <CardContent className="pt-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
              <div className="text-xs text-[#574E47] space-y-1 min-w-0">
                <p>
                  <span className="text-[#14100E] font-medium">{deal.creator.name}</span> →{' '}
                  {deal.buyer.name}
                </p>
                <p className="font-mono-tabular">
                  Deadline {formatShortDate(deal.deliveryDeadlineIso)} · {deal.category}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={`/d/${deal.token}/status?preview=${deal.state}`}
                  className={buttonClasses('primary', 'sm')}
                >
                  <span>Client view</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to={`/deals/${deal.id}?preview=${deal.state}`}
                  className={buttonClasses('outline', 'sm')}
                >
                  <span>Creator view</span>
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
