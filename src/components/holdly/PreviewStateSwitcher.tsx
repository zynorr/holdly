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
        'rounded-2xl bg-white border-[1.5px] border-[#14100E] p-4 flex flex-col gap-3',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono-tabular uppercase tracking-[0.06em] font-semibold text-[#14100E]">
          {label}
        </span>
        <span className="text-xs font-mono-tabular text-[#574E47]">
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
                'min-h-9 px-3 py-1.5 rounded-full text-xs font-mono-tabular transition-[background-color,color,border-color,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]',
                active
                  ? 'bg-[#1C1714] text-[#FFC83D] font-semibold border border-[#14100E]'
                  : 'bg-[#F8F7F4] text-[#574E47] hover:bg-[#EFECE6] hover:text-[#14100E] border border-[#CBC3B7]',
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
