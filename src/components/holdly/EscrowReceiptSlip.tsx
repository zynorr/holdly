import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUpRight, CheckCircle2, Lock, PackageCheck, ShieldCheck } from 'lucide-react';
import { calculateDealFees } from '../../features/deals/money';
import { cn } from '../../lib/utils';
import { Money } from './Money';
import { StateBadge } from './StateBadge';

export function EscrowReceiptSlip() {
  const [payoutMode, setPayoutMode] = useState<'rusd' | 'mpesa'>('mpesa');
  const fees = calculateDealFees(75_000);
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 130, damping: 20, mass: 0.75 });
  const smoothY = useSpring(mouseY, { stiffness: 130, damping: 20, mass: 0.75 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [-3, 3]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [3, -3]);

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
        className="rounded-2xl bg-white border-2 border-[#14100E] shadow-[0_6px_0_#14100E] overflow-hidden"
      >
        {/* Top Vault Header */}
        <div className="bg-[#1C1714] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-4 border-b-[1.5px] border-[#14100E]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#FFC83D] border border-[#14100E] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4.5 w-4.5 text-[#14100E]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#D8CEC2]">
                Escrow link preview
              </p>
              <p className="text-sm font-semibold truncate text-white">
                Northstar Studio (UK) → Wanjiku Kamau (KE)
              </p>
            </div>
          </div>
          <span className="font-mono-tabular text-xs border border-white/25 bg-white/10 px-2.5 py-1 rounded-lg shrink-0 text-[#FFC83D]">
            #HLD-0750
          </span>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Deal title + status */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-[#14100E]">
                Brand identity for Northstar Studio
              </h3>
              <p className="text-xs font-mono-tabular text-[#574E47] mt-1">
                London, UK → Nairobi, Kenya · 5-day delivery · 48h client review
              </p>
            </div>
            <StateBadge state="FUNDS_LOCKED" />
          </div>

          {/* Primary numeric focal block */}
          <div className="rounded-xl bg-[#F8F7F4] border-[1.5px] border-[#14100E] grid grid-cols-2 divide-x divide-[#14100E]/15">
            <div className="p-4">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Held in escrow
              </p>
              <Money
                amountUsdCents={fees.grossUsdCents}
                className="text-2xl font-bold text-[#14100E] mt-1"
              />
            </div>
            <div className="p-4 text-right">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Client pays (demo)
              </p>
              <Money
                amountUsdCents={fees.buyerTotalDueCents}
                className="text-2xl font-bold text-[#B33F16] mt-1"
              />
            </div>
          </div>

          {/* Timeline */}
          <ol className="space-y-3 border-t border-dashed border-[#CBC3B7] pt-4 text-sm">
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-lg bg-[#FFF0E5] border border-[#B33F16]/30 text-[#B33F16] flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#14100E]">Payment secured</p>
                  <p className="text-xs text-[#574E47]">
                    $750.00 project + $33.75 client fee (4.5%)
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#B33F16]">
                  $783.75
                </span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-lg bg-[#FFF4CC] border border-[#B45309]/30 text-[#B45309] flex items-center justify-center shrink-0 mt-0.5">
                <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#14100E]">Deliver &amp; 48h review</p>
                  <p className="text-xs text-[#574E47]">
                    Files handed off · client inspects for 48 hours
                  </p>
                </div>
                <span className="font-mono-tabular text-xs text-[#574E47]">5-day term</span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-6 w-6 rounded-lg bg-[#E7F6EE] border border-[#146C43]/30 text-[#146C43] flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="flex-1 flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-medium text-[#14100E]">Released on approval</p>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.p
                      key={payoutMode}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      className="text-xs text-[#574E47]"
                    >
                      {payoutMode === 'rusd'
                        ? 'After 3.0% escrow fee (−$22.50)'
                        : 'After 3.0% escrow & 2.0% M-Pesa (−$37.50)'}
                    </motion.p>
                  </AnimatePresence>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={payoutMode}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="font-mono-tabular text-sm font-bold text-[#146C43]"
                  >
                    {payoutMode === 'rusd' ? '$727.50' : '$712.50'}
                  </motion.span>
                </AnimatePresence>
              </div>
            </li>
          </ol>

          {/* Interactive Payout Mode Switcher */}
          <div className="border-t border-dashed border-[#CBC3B7] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#574E47]">
                Creator payout path
              </span>
              <div
                className="inline-flex rounded-full bg-[#EFECE6] p-0.5 border border-[#14100E]/20"
                role="group"
                aria-label="Preview payout option"
              >
                <button
                  type="button"
                  onClick={() => setPayoutMode('rusd')}
                  aria-pressed={payoutMode === 'rusd'}
                  className={cn(
                    'relative px-3 py-1 rounded-full text-xs font-mono-tabular transition-colors duration-150 cursor-pointer whitespace-nowrap',
                    payoutMode === 'rusd'
                      ? 'text-[#FFC83D] font-semibold'
                      : 'text-[#574E47] hover:text-[#14100E]',
                  )}
                >
                  {payoutMode === 'rusd' ? (
                    <motion.span
                      layoutId="receipt-payout-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#1C1714]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">Keep RUSD ($727.50)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutMode('mpesa')}
                  aria-pressed={payoutMode === 'mpesa'}
                  className={cn(
                    'relative px-3 py-1 rounded-full text-xs font-mono-tabular transition-colors duration-150 cursor-pointer whitespace-nowrap',
                    payoutMode === 'mpesa'
                      ? 'text-[#FFC83D] font-semibold'
                      : 'text-[#574E47] hover:text-[#14100E]',
                  )}
                >
                  {payoutMode === 'mpesa' ? (
                    <motion.span
                      layoutId="receipt-payout-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#1C1714]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">M-Pesa ($712.50)</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-[#574E47]">
              <span className="font-mono-tabular">UI preview — no payment was created</span>
              <Link
                to="/demo"
                className="inline-flex items-center gap-1 font-mono-tabular text-[#14100E] font-semibold hover:text-[#B33F16] hover:underline whitespace-nowrap shrink-0"
              >
                <span>Explore 8 states</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
