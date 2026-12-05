import { cn } from '../../lib/utils';

interface HoldlyLogoProps {
  className?: string;
  markClassName?: string;
  dark?: boolean;
}

/**
 * Architectural Holdly monogram: stark brutalist split-H escrow pillars
 * with a central violet lock node, paired with clean display wordmark.
 */
export function HoldlyLogo({ className, markClassName, dark = false }: HoldlyLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none whitespace-nowrap', className)}>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('h-7 w-7 shrink-0', markClassName)}
        aria-hidden="true"
      >
        <rect
          width="32"
          height="32"
          fill={dark ? '#F5F5F5' : '#111111'}
        />
        <path
          d="M7 7H11.5V14H14V18H11.5V25H7V7Z"
          fill={dark ? '#111111' : '#F5F5F5'}
        />
        <path
          d="M25 25H20.5V18H18V14H20.5V7H25V25Z"
          fill={dark ? '#111111' : '#F5F5F5'}
        />
        <rect
          x="13.5"
          y="13.5"
          width="5"
          height="5"
          fill="#6D28D9"
        />
      </svg>
      <span
        className={cn(
          'font-display text-lg font-bold tracking-[-0.03em] uppercase',
          dark ? 'text-[#F5F5F5]' : 'text-[#111111]',
        )}
      >
        Holdly
      </span>
    </span>
  );
}
