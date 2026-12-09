import { DEMO_CONVERSION_LABEL } from '../../features/deals/constants';
import { formatRusdFromBaseUnits, formatUsdFromCents, usdCentsToRusdBaseUnits } from '../../features/deals/money';
import { cn } from '../../lib/utils';

interface MoneyProps {
  amountUsdCents: number;
  amountRusdBaseUnits?: string;
  showRusd?: boolean;
  showConversionNote?: boolean;
  className?: string;
  rusdClassName?: string;
}

export function Money({
  amountUsdCents,
  amountRusdBaseUnits,
  showRusd = false,
  showConversionNote = false,
  className,
  rusdClassName,
}: MoneyProps) {
  const formattedUsd = formatUsdFromCents(amountUsdCents);
  const resolvedRusdUnits = amountRusdBaseUnits ?? usdCentsToRusdBaseUnits(amountUsdCents);

  return (
    <span className={cn('inline-flex flex-col', className)}>
      <span className="font-mono-tabular tracking-tight">{formattedUsd}</span>
      {showRusd ? (
        <span className={cn('text-xs font-mono-tabular text-[#574E47]', rusdClassName)}>
          {formatRusdFromBaseUnits(resolvedRusdUnits)}
          {showConversionNote ? ` · ${DEMO_CONVERSION_LABEL}` : ''}
        </span>
      ) : null}
    </span>
  );
}
