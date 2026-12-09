import { Check, CircleDot, Clock, AlertTriangle, RotateCcw, Hourglass } from 'lucide-react';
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
            tone: 'bg-[#FEF2F2] border-[#DC2626]/40 text-[#B91C1C]',
          }
        : state === 'REFUNDED'
          ? {
              icon: RotateCcw,
              title: 'Escrow cancelled — checkout amount returned',
              detail: bondRequired
                ? 'The buyer hold was cancelled. A missed delivery deadline also pays the creator’s bond to the client (demo).'
                : 'The hold was cancelled and the full checkout amount returned to the client (demo).',
              tone: 'bg-[#EBEBE8] border-[#C8C8C4] text-[#111111]',
            }
          : {
              icon: Hourglass,
              title: 'Payment link expired before funding',
              detail: 'No client funds or bond were held on this link.',
              tone: 'bg-[#F5F5F5] border-[#DCDCD8] text-[#535353]',
            };
    const Icon = meta.icon;

    return (
      <div className={cn('rounded-[2px] border p-4 flex items-start gap-3', meta.tone, className)}>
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
        'rounded-[2px] bg-white border border-[#DCDCD8] px-5 py-4 holdly-card-shadow',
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
                  'h-7 w-7 rounded-[2px] border flex items-center justify-center shrink-0 mt-0.5',
                  isDone
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : isCurrent
                      ? 'bg-[#FFFBEB] border-[#D97706] text-[#B45309]'
                      : 'bg-[#EBEBE8] border-[#DCDCD8] text-[#737373]',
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
                    isDone || isCurrent ? 'text-[#111111]' : 'text-[#737373]',
                  )}
                >
                  {step.label}
                </p>
                <p className="text-xs text-[#535353] mt-0.5">{step.caption}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
