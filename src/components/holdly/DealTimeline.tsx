import { CheckCircle2, Clock, ShieldCheck, User } from 'lucide-react';
import { formatDateTimeUtc } from '../../features/deals/mock-data';
import type { DealTimelineEvent } from '../../features/deals/types';
import { cn } from '../../lib/utils';

interface DealTimelineProps {
  events: readonly DealTimelineEvent[];
  className?: string;
}

export function DealTimeline({ events, className }: DealTimelineProps) {
  return (
    <ol className={cn('space-y-4', className)}>
      {events.map((event, index) => {
        const isLast = index === events.length - 1;
        const ActorIcon =
          event.actor === 'system' ? ShieldCheck : event.actor === 'buyer' ? CheckCircle2 : User;

        return (
          <li key={event.id} className="relative flex gap-3.5">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'h-7 w-7 rounded-lg border-[1.5px] flex items-center justify-center shrink-0',
                  isLast
                    ? 'bg-[#FFC83D] border-[#14100E] text-[#14100E]'
                    : 'bg-[#F8F7F4] border-[#CBC3B7] text-[#574E47]',
                )}
              >
                <ActorIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              {!isLast ? <div className="w-px flex-1 bg-[#DDD7CE] mt-1.5" aria-hidden="true" /> : null}
            </div>
            <div className="pb-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-[#14100E]">{event.label}</p>
                <span className="text-xs font-mono-tabular text-[#574E47] inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatDateTimeUtc(event.timestampIso)}
                </span>
              </div>
              <p className="text-sm text-[#574E47] mt-0.5 leading-relaxed">{event.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
