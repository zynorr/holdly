import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Hourglass,
  Lock,
  PackageCheck,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import type { DealState } from '../../features/deals/types';
import { cn } from '../../lib/utils';

interface StateMeta {
  label: string;
  codeLabel: string;
  icon: LucideIcon;
  classes: string;
}

const STATE_META: Record<DealState, StateMeta> = {
  DRAFT: {
    label: 'Draft',
    codeLabel: 'DRAFT',
    icon: FileEdit,
    classes: 'bg-[#EFECE6] text-[#574E47] border-[#CBC3B7]',
  },
  AWAITING_PAYMENT: {
    label: 'Awaiting payment',
    codeLabel: 'AWAITING_PAYMENT',
    icon: Clock,
    classes: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/45',
  },
  AWAITING_BOND: {
    label: 'Awaiting bond',
    codeLabel: 'AWAITING_BOND',
    icon: Hourglass,
    classes: 'bg-[#FFF0E5] text-[#9A3412] border-[#B33F16]/35',
  },
  FUNDS_LOCKED: {
    label: 'Funds locked',
    codeLabel: 'FUNDS_LOCKED',
    icon: Lock,
    classes: 'bg-[#FFF0E5] text-[#9A3412] border-[#B33F16]/35',
  },
  DELIVERED: {
    label: 'Delivered · Review',
    codeLabel: 'DELIVERED',
    icon: PackageCheck,
    classes: 'bg-[#FFF4CC] text-[#713F12] border-[#CA8A04]/45',
  },
  DISPUTED: {
    label: 'Disputed',
    codeLabel: 'DISPUTED',
    icon: AlertTriangle,
    classes: 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]/35',
  },
  RELEASED: {
    label: 'Released',
    codeLabel: 'RELEASED',
    icon: CheckCircle2,
    classes: 'bg-[#E7F6EE] text-[#146C43] border-[#146C43]/35',
  },
  REFUNDED: {
    label: 'Refunded',
    codeLabel: 'REFUNDED',
    icon: RotateCcw,
    classes: 'bg-[#F8F7F4] text-[#574E47] border-[#CBC3B7]',
  },
  EXPIRED: {
    label: 'Expired',
    codeLabel: 'EXPIRED',
    icon: Hourglass,
    classes: 'bg-[#F8F7F4] text-[#6E645C] border-[#DDD7CE]',
  },
};

interface StateBadgeProps {
  state: DealState;
  showCode?: boolean;
  className?: string;
}

export function StateBadge({ state, showCode = false, className }: StateBadgeProps) {
  const meta = STATE_META[state];
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono-tabular font-medium whitespace-nowrap shrink-0',
        meta.classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{showCode ? meta.codeLabel : meta.label}</span>
    </span>
  );
}

export function getStateDescription(state: DealState): string {
  switch (state) {
    case 'DRAFT':
      return 'Prepared by the creator and ready to share with the client.';
    case 'AWAITING_PAYMENT':
      return 'Escrow link is open and waiting for the client to complete checkout.';
    case 'AWAITING_BOND':
      return 'Buyer payment is held; the creator still has to fund the delivery bond.';
    case 'FUNDS_LOCKED':
      return 'Payment and delivery bond are held securely until deliverables are submitted and approved.';
    case 'DELIVERED':
      return 'Deliverables submitted; the 48-hour client review window is active.';
    case 'DISPUTED':
      return 'Under Holdly review — funds stay locked until resolved.';
    case 'RELEASED':
      return 'Approved by the client and released to the creator in RUSD.';
    case 'REFUNDED':
      return 'Hold cancelled and funds returned to the client.';
    case 'EXPIRED':
      return 'Payment link closed before checkout was completed.';
  }
}
