import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Hourglass,
  Lock,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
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
    classes: 'bg-[#EBEBE8] text-[#535353] border-[#C8C8C4]',
  },
  AWAITING_PAYMENT: {
    label: 'Awaiting payment',
    codeLabel: 'AWAITING_PAYMENT',
    icon: Clock,
    classes: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  },
  AWAITING_BOND: {
    label: 'Awaiting bond',
    codeLabel: 'AWAITING_BOND',
    icon: ShieldCheck,
    classes: 'bg-[#FFF7ED] text-[#9A3412] border-[#EA580C]/35',
  },
  FUNDS_LOCKED: {
    label: 'Funds locked',
    codeLabel: 'FUNDS_LOCKED',
    icon: Lock,
    classes: 'bg-[#F5F3FF] text-[#5B21B6] border-[#6D28D9]/35',
  },
  DELIVERED: {
    label: 'Delivered · Review',
    codeLabel: 'DELIVERED',
    icon: PackageCheck,
    classes: 'bg-[#ECFEFF] text-[#0E7490] border-[#0E7490]/35',
  },
  DISPUTED: {
    label: 'Disputed',
    codeLabel: 'DISPUTED',
    icon: AlertTriangle,
    classes: 'bg-[#FEF2F2] text-[#B91C1C] border-[#DC2626]/35',
  },
  RELEASED: {
    label: 'Released',
    codeLabel: 'RELEASED',
    icon: CheckCircle2,
    classes: 'bg-[#ECFDF5] text-[#047857] border-[#059669]/35',
  },
  REFUNDED: {
    label: 'Refunded',
    codeLabel: 'REFUNDED',
    icon: RotateCcw,
    classes: 'bg-[#F5F5F5] text-[#535353] border-[#C8C8C4]',
  },
  EXPIRED: {
    label: 'Expired',
    codeLabel: 'EXPIRED',
    icon: Hourglass,
    classes: 'bg-[#F5F5F5] text-[#737373] border-[#DCDCD8]',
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
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border text-xs font-mono-tabular font-medium whitespace-nowrap shrink-0',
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
      return 'Client funds are held. The creator must fund the delivery bond before work starts.';
    case 'FUNDS_LOCKED':
      return 'Payment and delivery bond are held until the encrypted work is submitted and approved.';
    case 'DELIVERED':
      return 'Encrypted deliverable submitted; the 48-hour client review window is active.';
    case 'DISPUTED':
      return 'Release and refund are paused while the dispute is resolved.';
    case 'RELEASED':
      return 'Approved by the client; the payment was released and the bond returned.';
    case 'REFUNDED':
      return 'Hold cancelled and the full checkout amount returned. A missed deadline also pays the bond to the client.';
    case 'EXPIRED':
      return 'Payment link closed before checkout was completed.';
  }
}
