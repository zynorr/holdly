import { AlertTriangle, Check, CircleDot, Clock, Hourglass, RotateCcw } from 'lucide-react';
import type { DealState } from '../../features/deals/types';
import { cn } from '../../lib/utils';

interface CustodyStepperProps {
  state: DealState;
  /** Adds the creator's delivery-bond step when the deal carries a bond. */
  bondBps?: number;
  className?: string;
}

interface Step {
  key: string;
  label: string;
  caption: string;
}

export function CustodyStepper({ state, bondBps = 0, className }: CustodyStepperProps) {
  const bondRequired = bondBps > 0;

  if (state === 'DISPUTED' || state === 'REFUNDED' || state === 'EXPIRED') {
    const meta =
      state === 'DISPUTED'
        ? {
            icon: AlertTriangle,
            title: 'Dispute pause active — payment and bond remain locked',
            detail: 'Release and refund actions are paused while the dispute is reviewed.',
            tone: 'bg-[#FEE2E2] border-[#DC2626] text-[#991B1B]',
          }
        : state === 'REFUNDED'
          ? {
              icon: RotateCcw,
              title: 'Escrow cancelled — checkout amount returned',
              detail: bondRequired
                ? 'The buyer hold was cancelled. A missed delivery deadline also pays the creator’s bond to the client (demo).'
                : 'The hold was cancelled and the full checkout amount returned to the client (demo).',
              tone: 'bg-[#EFECE6] border-[#14100E] text-[#14100E]',
            }
          : {
              icon: Hourglass,
              title: 'Payment link expired before funding',
              detail: 'No client funds or bond were held on this link.',
              tone: 'bg-[#F8F7F4] border-[#CBC3B7] text-[#574E47]',
            };
    const Icon = meta.icon;

    return (
      <div className={cn('rounded-2xl border-[1.5px] p-4 flex items-start gap-3', meta.tone, className)}>
        <Icon className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">{meta.title}</p>
          <p className="text-xs opacity-90 mt-0.5 leading-relaxed">{meta.detail}</p>
        </div>
      </div>
    );
  }

  const awaitingPayment = state === 'DRAFT' || state === 'AWAITING_PAYMENT';

  const steps: Step[] = [
    awaitingPayment
      ? { key: 'PAYMENT', label: 'Awaiting payment', caption: 'Link open for client checkout' }
      : { key: 'PAYMENT', label: 'Payment held', caption: 'Held before work begins' },
    ...(bondRequired
      ? [
          {
            key: 'BOND',
            label: 'Delivery bond held',
            caption: `${(bondBps / 100).toFixed(0)}% creator performance bond`,
          },
        ]
      : []),
    { key: 'DELIVERED', label: 'Work delivered', caption: 'Encrypted · 48-hour review' },
    {
      key: 'SETTLED',
      label: 'Released on approval',
      caption: bondRequired ? 'Payment to creator · bond returned' : 'Payment to creator (demo)',
    },
  ];

  let completedIndex: number;
  if (awaitingPayment) {
    completedIndex = -1;
  } else if (state === 'AWAITING_BOND') {
    completedIndex = 0;
  } else if (state === 'FUNDS_LOCKED') {
    completedIndex = bondRequired ? 1 : 0;
  } else if (state === 'DELIVERED') {
    completedIndex = bondRequired ? 2 : 1;
  } else {
    completedIndex = steps.length - 1;
  }

  return (
    <div
      className={cn(
        'rounded-2xl bg-white border-[1.5px] border-[#14100E] shadow-[0_3px_0_#14100E] px-5 py-4',
        className,
      )}
    >
      <ol
        className={cn(
          'grid grid-cols-1 gap-4 sm:gap-3',
          steps.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3',
        )}
      >
        {steps.map((step, index) => {
          const isDone = index <= completedIndex;
          const isCurrent = index === completedIndex + 1 && state !== 'RELEASED';

          return (
            <li key={step.key} className="flex items-start gap-3">
              <div
                className={cn(
                  'h-7 w-7 rounded-lg border-[1.5px] flex items-center justify-center shrink-0 mt-0.5',
                  isDone
                    ? 'bg-[#FFC83D] border-[#14100E] text-[#14100E]'
                    : isCurrent
                      ? 'bg-[#FFF0E5] border-[#B33F16] text-[#9A3412]'
                      : 'bg-[#EFECE6] border-[#CBC3B7] text-[#6E645C]',
                )}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : isCurrent ? (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    'text-sm font-semibold leading-snug',
                    isDone || isCurrent ? 'text-[#14100E]' : 'text-[#6E645C]',
                  )}
                >
                  {step.label}
                </p>
                <p className="text-xs text-[#574E47] mt-0.5">{step.caption}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
