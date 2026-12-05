import { DEAL_STATES, type DealState } from '../../features/deals/types';
import { cn } from '../../lib/utils';

interface PreviewStateSwitcherProps {
  currentState: DealState;
  onSelectState: (state: DealState) => void;
  label?: string;
  className?: string;
}

export function PreviewStateSwitcher({
  currentState,
  onSelectState,
  label = 'Preview state',
  className,
}: PreviewStateSwitcherProps) {
  return (
    <div
      className={cn(
        'rounded-[2px] bg-white border border-[#DCDCD8] p-3.5 flex flex-col gap-2.5',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono-tabular uppercase tracking-[0.06em] font-semibold text-[#111111]">
          {label}
        </span>
        <span className="text-xs font-mono-tabular text-[#535353]">
          UI preview — updates URL query only
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Switch preview deal state">
        {DEAL_STATES.map((state) => {
          const active = state === currentState;
          return (
            <button
              key={state}
              type="button"
              onClick={() => onSelectState(state)}
              aria-pressed={active}
              className={cn(
                'min-h-9 px-3 py-1.5 rounded-[2px] text-xs font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]',
                active
                  ? 'bg-[#111111] text-[#F5F5F5] font-medium border border-[#111111]'
                  : 'bg-[#F5F5F5] text-[#535353] hover:bg-[#EBEBE8] border border-[#DCDCD8]',
              )}
            >
              {state}
            </button>
          );
        })}
      </div>
    </div>
  );
}
