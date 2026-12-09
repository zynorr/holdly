import { cn } from '../../lib/utils';

interface HoldlyLogoProps {
  className?: string;
  dark?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Custom Holdly expressive brush-script wordmark.
 */
export function HoldlyLogo({ className, dark = false, size = 'md' }: HoldlyLogoProps) {
  const strokeColor = dark ? '#FFFFFF' : '#14100E';
  const dotColor = '#FFC83D';

  return (
    <span className={cn('inline-flex items-center select-none whitespace-nowrap', className)}>
      <svg
        viewBox="0 0 132 38"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(size === 'sm' ? 'h-7 w-auto' : 'h-8 sm:h-9 w-auto')}
        aria-hidden="true"
      >
        {/* Expressive flowing H */}
        <path
          d="M12.5 8.5C10.5 16.5 8.2 24.5 7 30.5M23.5 7.5C21.2 15.5 19.2 23.8 18.2 30.5M8.8 19.8C13.5 18.8 19 18.3 23.2 18.4"
          stroke={strokeColor}
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* o */}
        <path
          d="M33.2 18.5C29.5 18.5 26.8 21.8 26.8 25.4C26.8 28.4 29 30.3 32 30.3C35.8 30.3 38.6 27 38.6 23.4C38.6 20.4 36.4 18.5 33.2 18.5Z"
          stroke={strokeColor}
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* l */}
        <path
          d="M47.2 8.2C44.8 16.4 43 24.4 43 28.1C43 29.7 44.2 30.5 46.1 29.8"
          stroke={strokeColor}
          strokeWidth="4.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* d */}
        <path
          d="M61.2 20.1C59.8 18.8 57.6 18.3 55.6 18.8C52.1 19.6 50.1 23 50.4 26.4C50.7 29.3 52.8 30.5 55.5 29.9C58.1 29.3 60.4 26.5 61.5 22.8L65 9.2L60.8 28.8C60.5 30 61.6 30.4 63.3 29.5"
          stroke={strokeColor}
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* l */}
        <path
          d="M73.5 8.5C71.1 16.7 69.3 24.4 69.3 28.1C69.3 29.7 70.6 30.5 72.5 29.8"
          stroke={strokeColor}
          strokeWidth="4.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* y */}
        <path
          d="M78.4 19.3C77.5 23.4 76.6 27.6 78.6 29.2C80.5 30.6 83.8 28.7 86.2 24.6L88.3 19.1L84.4 33.2C83.6 36.1 80.3 36.8 77.7 35.1"
          stroke={strokeColor}
          strokeWidth="3.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Marigold gold escrow lock accent dot */}
        <circle cx="96.5" cy="27.2" r="3.4" fill={dotColor} stroke={strokeColor} strokeWidth="1.5" />
      </svg>
      <span className="sr-only">Holdly</span>
    </span>
  );
}

/**
 * Monumental cropped bottom wordmark for the footer silhouette.
 */
export function HoldlyFooterMonument() {
  return (
    <div className="w-full overflow-hidden pt-4 select-none pointer-events-none" aria-hidden="true">
      <svg
        viewBox="0 0 1200 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto block translate-y-3"
      >
        <text
          x="50%"
          y="206"
          textAnchor="middle"
          fill="#14100E"
          style={{
            fontFamily: '"Outfit", sans-serif',
            fontWeight: 800,
            fontStyle: 'italic',
            fontSize: '258px',
            letterSpacing: '-0.055em',
          }}
        >
          Holdly
        </text>
      </svg>
    </div>
  );
}
