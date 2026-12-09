import { Info } from 'lucide-react';
import { TESTNET_DISCLAIMER_SHORT } from '../../features/deals/constants';
import { cn } from '../../lib/utils';

interface TestnetBannerProps {
  className?: string;
  compact?: boolean;
}

export function TestnetBanner({ className, compact = false }: TestnetBannerProps) {
  return (
    <div
      role="region"
      aria-label="Testnet disclaimer"
      className={cn(
        'w-full bg-[#120E0C] text-[#F7F1E8] border-b border-white/10',
        compact ? 'py-2 px-4' : 'py-2 px-4 sm:px-6',
        className,
      )}
    >
      <div className="max-w-7xl mx-auto flex items-start sm:items-center justify-center gap-2 text-xs leading-relaxed">
        <Info className="h-3.5 w-3.5 text-[#FFC83D] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <p className="m-0 font-mono-tabular">{TESTNET_DISCLAIMER_SHORT}</p>
      </div>
    </div>
  );
}
