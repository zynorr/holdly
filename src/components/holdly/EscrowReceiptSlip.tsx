import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { ArrowUpRight, CheckCircle2, Lock, PackageCheck, ShieldCheck } from 'lucide-react';
import {
  BUYER_FEE_BPS,
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
} from '../../features/deals/constants';
import {
  calculateDealFees,
  formatBpsPercent,
  formatUsdFromCents,
} from '../../features/deals/money';
import { cn } from '../../lib/utils';
import { Money } from './Money';
import { StateBadge } from './StateBadge';

export function EscrowReceiptSlip() {
  const [payoutMode, setPayoutMode] = useState<'rusd' | 'mpesa'>('mpesa');
  const fees = calculateDealFees(75_000);
  const grossAmount = formatUsdFromCents(fees.grossUsdCents);
  const buyerFeeAmount = formatUsdFromCents(fees.buyerFeeCents);
  const clientTotal = formatUsdFromCents(fees.buyerTotalDueCents);
  const keepRusdAmount = formatUsdFromCents(fees.creatorNetAfterEscrowCents);
  const cashoutAmount = formatUsdFromCents(fees.creatorNetAfterCashoutCents);
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [-3.5, 3.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [3.5, -3.5]);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    mouseX.set((event.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="w-full relative"
      style={{ perspective: '1100px' }}
    >
      <motion.div
        style={{ rotateX, rotateY }}
        className="rounded-[2px] bg-white border border-[#111111] holdly-card-shadow overflow-hidden"
      >
        {/* Top Receipt Header */}
        <div className="bg-[#111111] text-[#F5F5F5] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-[#111111]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-[2px] bg-[#6D28D9] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#A3A3A3]">
                [Escrow link preview]
              </p>
              <p className="text-sm font-semibold truncate text-white">
                Northstar Studio (UK) → Wanjiku Kamau (KE)
              </p>
            </div>
          </div>
          <span className="font-mono-tabular text-xs border border-white/25 px-2.5 py-1 rounded-[2px] shrink-0 text-[#F5F5F5]">
            #HLD-0750
          </span>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Deal title + status */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#111111]">
                Brand identity for Northstar Studio
              </h2>
              <p className="text-xs font-mono-tabular text-[#535353] mt-1">
                London, UK → Nairobi, Kenya · 5-day delivery · 48h client review
              </p>
            </div>
            <StateBadge state="FUNDS_LOCKED" />
          </div>

          {/* Primary numeric focal block */}
          <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] grid grid-cols-2 divide-x divide-[#DCDCD8]">
            <div className="p-4">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#535353]">
                Escrow hold (demo)
              </p>
              <Money
                amountUsdCents={fees.grossUsdCents}
                className="text-2xl font-bold text-[#111111] mt-1"
              />
            </div>
            <div className="p-4 text-right">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#535353]">
                Client pays (demo)
              </p>
              <Money
                amountUsdCents={fees.buyerTotalDueCents}
                className="text-2xl font-bold text-[#6D28D9] mt-1"
              />
            </div>
          </div>

          {/* Timeline */}
          <ol className="space-y-3 border-t border-dashed border-[#DCDCD8] pt-4 text-sm">
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-[2px] bg-[#F5F3FF] border border-[#DDD6FE] text-[#6D28D9] flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#111111]">Client checkout (demo)</p>
                  <p className="text-xs text-[#535353]">
                    {grossAmount} principal + {buyerFeeAmount} client fee ({formatBpsPercent(BUYER_FEE_BPS)})
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#6D28D9]">{clientTotal}</span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-[2px] bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] flex items-center justify-center shrink-0 mt-0.5">
                <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#111111]">Deliver &amp; 48h review</p>
                  <p className="text-xs text-[#535353]">Files handed off · client inspects for 48 hours</p>
                </div>
                <span className="font-mono-tabular text-xs text-[#535353]">5-day term</span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-[2px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#111111]">Release on approval (demo)</p>
                  <p className="text-xs text-[#535353]">
                    {payoutMode === 'rusd'
                      ? `After ${formatBpsPercent(CREATOR_ESCROW_FEE_BPS)} escrow fee (−${formatUsdFromCents(fees.creatorEscrowFeeCents)})`
                      : `After ${formatBpsPercent(CREATOR_ESCROW_FEE_BPS)} escrow & ${formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} M-Pesa (−${formatUsdFromCents(fees.creatorEscrowFeeCents + fees.creatorCashoutFeeCents)})`}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#059669]">
                  {payoutMode === 'rusd' ? keepRusdAmount : cashoutAmount}
                </span>
              </div>
            </li>
          </ol>

          {/* Interactive Payout Mode Switcher */}
          <div className="border-t border-dashed border-[#DCDCD8] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#535353]">
                Creator payout path (demo)
              </span>
              <div
                className="inline-flex rounded-[2px] bg-[#F5F5F5] p-0.5 border border-[#DCDCD8]"
                role="group"
                aria-label="Preview payout option"
              >
                <button
                  type="button"
                  onClick={() => setPayoutMode('rusd')}
                  aria-pressed={payoutMode === 'rusd'}
                  className={cn(
                    'px-2.5 py-1 rounded-[2px] text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap',
                    payoutMode === 'rusd'
                      ? 'bg-[#111111] text-white font-semibold'
                      : 'text-[#535353] hover:text-[#111111]',
                  )}
                >
                  Keep RUSD ({keepRusdAmount})
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutMode('mpesa')}
                  aria-pressed={payoutMode === 'mpesa'}
                  className={cn(
                    'px-2.5 py-1 rounded-[2px] text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap',
                    payoutMode === 'mpesa'
                      ? 'bg-[#111111] text-white font-semibold'
                      : 'text-[#535353] hover:text-[#111111]',
                  )}
                >
                  Mock M-Pesa ({cashoutAmount})
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-[#535353]">
              <span className="font-mono-tabular">UI preview — no payment was created</span>
              <Link
                to="/demo"
                className="inline-flex items-center gap-1 font-mono-tabular uppercase tracking-[0.04em] text-[#111111] font-semibold hover:text-[#6D28D9] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Explore 9 states</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
