import { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Link2,
  Lock,
  PackageCheck,
  Pause,
  Play,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  BUYER_FEE_BPS,
  DEMO_CONVERSION_LABEL,
  TOTAL_CASHOUT_BPS,
  TOTAL_KEEP_RUSD_BPS,
} from '../../features/deals/constants';
import {
  calculateDealFees,
  formatBpsPercent,
  formatUsdFromCents,
} from '../../features/deals/money';
import type { DealState } from '../../features/deals/types';
import { cn } from '../../lib/utils';
import { StateBadge } from './StateBadge';

const EXAMPLE_FEES = calculateDealFees(75_000);
const EXAMPLE_GROSS = formatUsdFromCents(EXAMPLE_FEES.grossUsdCents);
const EXAMPLE_CLIENT_TOTAL = formatUsdFromCents(EXAMPLE_FEES.buyerTotalDueCents);
const EXAMPLE_KEEP_RUSD = formatUsdFromCents(EXAMPLE_FEES.creatorNetAfterEscrowCents);
const EXAMPLE_CASHOUT = formatUsdFromCents(EXAMPLE_FEES.creatorNetAfterCashoutCents);
const BUYER_FEE_PERCENT = formatBpsPercent(BUYER_FEE_BPS);
const KEEP_RUSD_ALL_IN_PERCENT = formatBpsPercent(TOTAL_KEEP_RUSD_BPS);
const CASHOUT_ALL_IN_PERCENT = formatBpsPercent(TOTAL_CASHOUT_BPS);

interface FlowStage {
  id: string;
  number: string;
  title: string;
  summary: string;
  tag: string;
  dealState: DealState;
  chipLabel: string;
  packetText: string;
  packetPosition: number;
  tone: 'violet' | 'amber' | 'cyan' | 'emerald';
}

const FLOW_STAGES: readonly FlowStage[] = [
  {
    id: 'create',
    number: '01',
    title: 'Create and share a deal link',
    summary:
      `Set exact deliverables, a 5-day deadline, and a ${EXAMPLE_GROSS} project price. Share one Holdly link with your client.`,
    tag: 'Creator · Nairobi',
    dealState: 'AWAITING_PAYMENT',
    chipLabel: 'Link ready · demo setup',
    packetText: 'Link issued',
    packetPosition: 24,
    tone: 'violet',
  },
  {
    id: 'lock',
    number: '02',
    title: 'Client payment enters escrow',
    summary:
      `Client checkout totals ${EXAMPLE_CLIENT_TOTAL} (${EXAMPLE_GROSS} + ${BUYER_FEE_PERCENT} fee). The ${EXAMPLE_GROSS} principal is held before work begins.`,
    tag: 'Escrow · Funds locked',
    dealState: 'FUNDS_LOCKED',
    chipLabel: `${EXAMPLE_GROSS} locked · ${BUYER_FEE_PERCENT} client fee`,
    packetText: `${EXAMPLE_GROSS} held`,
    packetPosition: 50,
    tone: 'violet',
  },
  {
    id: 'deliver',
    number: '03',
    title: 'Deliver files & start 48h review',
    summary:
      'Submit your Figma, Drive, or ZIP package. A fixed 48-hour client inspection window opens while funds stay held.',
    tag: 'Review · 48 hours',
    dealState: 'DELIVERED',
    chipLabel: '48h inspection window active',
    packetText: 'Files handed off',
    packetPosition: 54,
    tone: 'cyan',
  },
  {
    id: 'release',
    number: '04',
    title: 'Released on client approval',
    summary:
      `Client approves delivery to release ${EXAMPLE_KEEP_RUSD} in RUSD (${KEEP_RUSD_ALL_IN_PERCENT} all-in), with optional mock M-Pesa cash-out (${EXAMPLE_CASHOUT}).`,
    tag: 'Payout · RUSD or M-Pesa',
    dealState: 'RELEASED',
    chipLabel: `${KEEP_RUSD_ALL_IN_PERCENT} RUSD · ${CASHOUT_ALL_IN_PERCENT} M-Pesa`,
    packetText: `${EXAMPLE_KEEP_RUSD} RUSD`,
    packetPosition: 84,
    tone: 'emerald',
  },
] as const;

const STAGE_DURATION_MS = 4200;

export function EscrowFlow3D() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const prefersReducedMotion = useReducedMotion();
  const stageContainerRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 160, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 160, damping: 24 });

  // Architectural 3D isometric tilt + responsive pointer parallax
  const rotateY = useTransform(smoothX, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [-9, 1]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [8, 0]);

  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % FLOW_STAGES.length);
    }, STAGE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, prefersReducedMotion]);

  const activeStage = FLOW_STAGES[activeIndex] ?? FLOW_STAGES[0]!;

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !stageContainerRef.current) return;
    const rect = stageContainerRef.current.getBoundingClientRect();
    mouseX.set((event.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div className="space-y-8">
      {/* Header + Playback Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#DCDCD8] pb-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
            [02] Interactive 3D escrow flow
          </p>
          <div className="flex items-start gap-2">
            <h2 className="font-condensed uppercase text-4xl sm:text-5xl md:text-[54px] text-[#111111]">
              How a Holdly deal moves
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[#535353] mt-1">
              (04)
            </span>
          </div>
          <p className="text-sm sm:text-[15px] text-[#535353] leading-relaxed">
            Follow a {EXAMPLE_GROSS} creative deal from link creation to client payment, 48-hour review,
            and release on approval.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsPlaying((prev) => !prev)}
          aria-label={isPlaying ? 'Pause workflow animation' : 'Play workflow animation'}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-[2px] border border-[#111111] bg-white text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pause flow</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Play flow</span>
            </>
          )}
        </button>
      </div>

      {/* Main Split: Interactive Stage Selector + 3D Escrow Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left: Step List */}
        <div className="lg:col-span-5 space-y-2.5" role="tablist" aria-label="Escrow workflow stages">
          {FLOW_STAGES.map((stage, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(index)}
                className={cn(
                  'w-full text-left rounded-[2px] border p-4 sm:p-5 transition-colors relative overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]',
                  isActive
                    ? 'bg-white border-[#111111]'
                    : 'bg-[#F5F5F5] border-[#DCDCD8] hover:bg-white hover:border-[#111111]/50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-[2px] border shrink-0 transition-colors',
                        isActive
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#535353] border-[#DCDCD8]',
                      )}
                    >
                      [{stage.number}]
                    </span>
                    <span className="text-[15px] font-semibold text-[#111111] truncate">
                      {stage.title}
                    </span>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#535353] hidden sm:inline whitespace-nowrap shrink-0">
                    {stage.tag}
                  </span>
                </div>

                <p className="text-[13px] leading-relaxed mt-2 text-[#535353]">{stage.summary}</p>

                {/* Active Stage Auto-Progress Track */}
                {isActive ? (
                  <div className="mt-3 h-0.5 w-full bg-[#EBEBE8] overflow-hidden">
                    {isPlaying && !prefersReducedMotion ? (
                      <motion.div
                        key={`progress-${stage.id}-${activeIndex}`}
                        className="h-full bg-[#6D28D9]"
                        initial={{ width: '0%' }}
                        animate={{ width: '100%' }}
                        transition={{ duration: STAGE_DURATION_MS / 1000, ease: 'linear' }}
                      />
                    ) : (
                      <div className="h-full w-full bg-[#6D28D9]" />
                    )}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Right: Interactive 3D Perspective Escrow Stage */}
        <div
          ref={stageContainerRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="lg:col-span-7 relative px-1 py-3 sm:p-4 overflow-visible"
          style={{ perspective: '1300px' }}
        >
          <motion.div
            style={{
              rotateX,
              rotateY,
              transformStyle: 'preserve-3d',
            }}
            className="relative rounded-[2px] bg-[#0E0E0E] border border-[#2A2A2A] p-4 sm:p-7 shadow-[0_28px_60px_-18px_rgba(17,17,17,0.45)]"
          >
            {/* Depth Layer 0: Architectural Backplate Slab */}
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-0 rounded-[2px] bg-[#DCDCD8] border border-[#111111]/25"
              style={{ transform: 'translateZ(-24px) translate(12px, 12px)' }}
            />

            {/* Subtle 3D Ambient Lighting + Architectural Grid Backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[2px] overflow-hidden"
            >
              <div
                className="absolute -top-24 -right-24 h-64 w-64 rounded-full blur-3xl transition-colors duration-500"
                style={{
                  background:
                    activeStage.tone === 'emerald'
                      ? 'rgba(5, 150, 105, 0.25)'
                      : activeStage.tone === 'cyan'
                        ? 'rgba(14, 116, 144, 0.25)'
                        : 'rgba(109, 40, 217, 0.30)',
                }}
              />
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />
            </div>

            {/* Depth Layer 1: Top Header */}
            <div
              className="relative flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-white/15"
              style={{ transform: 'translateZ(18px)' }}
            >
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-[2px] bg-[#6D28D9] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4 text-white" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#C4C4C0]">
                    [Stage {activeStage.number} of 04 · Demo simulation]
                  </p>
                  <p className="text-sm font-semibold text-white">
                    Northstar Studio (Client) → Wanjiku Kamau (Creator)
                  </p>
                </div>
              </div>

              <motion.div
                key={activeStage.chipLabel}
                initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="font-mono-tabular text-xs px-3 py-1.5 rounded-[2px] bg-white/10 border border-white/20 text-[#F5F5F5] whitespace-nowrap"
              >
                {activeStage.chipLabel}
              </motion.div>
            </div>

            {/* Depth Layer 2: 3D Cross-Border Escrow Rail */}
            <div
              className="relative my-4 sm:my-6 rounded-[2px] bg-[#18181B] border border-white/15 px-3.5 sm:px-5 py-4 sm:py-5 shadow-lg shadow-black/30"
              style={{ transform: 'translateZ(28px)' }}
            >
              <div className="grid grid-cols-3 items-center gap-2 relative z-10">
                <div className="flex flex-col items-start gap-1 min-w-0">
                  <span className="text-xs font-mono-tabular text-[#C4C4C0]">CLIENT</span>
                  <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-full">
                    London, UK
                  </span>
                  <span className="text-xs font-mono-tabular text-[#E5E5E5]">{EXAMPLE_CLIENT_TOTAL}</span>
                </div>

                <div className="flex flex-col items-center gap-1 text-center">
                  <motion.div
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : {
                            scale:
                              activeStage.id === 'lock' || activeStage.id === 'deliver'
                                ? [1, 1.07, 1]
                                : 1,
                          }
                    }
                    transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                    className={cn(
                      'h-10 w-10 rounded-[2px] border flex items-center justify-center transition-colors duration-500',
                      activeStage.tone === 'emerald'
                        ? 'bg-[#059669]/25 border-[#34D399]/60 text-[#34D399]'
                        : activeStage.tone === 'cyan'
                          ? 'bg-[#0E7490]/30 border-[#22D3EE]/50 text-[#67E8F9]'
                          : 'bg-[#6D28D9]/35 border-[#A78BFA]/60 text-[#DDD6FE]',
                    )}
                  >
                    {activeStage.tone === 'emerald' ? (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    ) : activeStage.tone === 'cyan' ? (
                      <PackageCheck className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-5 w-5" aria-hidden="true" />
                    )}
                  </motion.div>
                  <span className="text-xs font-mono-tabular text-[#F5F5F5] whitespace-nowrap">
                    ESCROW HOLD
                  </span>
                </div>

                <div className="flex flex-col items-end gap-1 text-right min-w-0">
                  <span className="text-xs font-mono-tabular text-[#C4C4C0]">CREATOR</span>
                  <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-full">
                    Nairobi, KE
                  </span>
                  <span className="text-xs font-mono-tabular text-[#34D399] whitespace-nowrap">
                    {EXAMPLE_KEEP_RUSD}
                  </span>
                </div>
              </div>

              {/* Animated Signal Rail & Moving Value Packet */}
              <div className="relative mt-4 h-7 flex items-center">
                <div className="w-full h-1 bg-white/15 overflow-hidden relative">
                  <motion.div
                    className={cn(
                      'h-full',
                      activeStage.tone === 'emerald'
                        ? 'bg-gradient-to-r from-[#6D28D9] to-[#10B981]'
                        : activeStage.tone === 'cyan'
                          ? 'bg-gradient-to-r from-[#6D28D9] to-[#06B6D4]'
                          : 'bg-[#8B5CF6]',
                    )}
                    animate={{ width: `${activeStage.packetPosition}%` }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 150, damping: 22 }
                    }
                  />
                </div>

                <motion.div
                  className={cn(
                    'absolute -translate-x-1/2 px-2.5 py-0.5 rounded-[2px] text-xs font-mono-tabular font-semibold border shadow-lg whitespace-nowrap',
                    activeStage.tone === 'emerald'
                      ? 'bg-[#059669] border-[#34D399] text-white'
                      : activeStage.tone === 'cyan'
                        ? 'bg-[#0E7490] border-[#22D3EE] text-white'
                        : 'bg-[#6D28D9] border-[#A78BFA] text-white',
                  )}
                  animate={{ left: `${activeStage.packetPosition}%` }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 160, damping: 20 }
                  }
                >
                  {activeStage.packetText}
                </motion.div>
              </div>
            </div>

            {/* Depth Layer 3: Elevated Floating 3D Card Showing Exact Stage Artifact */}
            <div style={{ transform: 'translateZ(46px)' }} className="relative">
              <motion.div
                key={activeStage.id}
                initial={prefersReducedMotion ? false : { opacity: 0.15, y: 10, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-[2px] bg-white text-[#111111] border border-[#DCDCD8] p-4 sm:p-5 shadow-2xl shadow-black/40 space-y-3.5 sm:space-y-4 min-h-[164px] flex flex-col justify-between"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-[#6D28D9]">
                      STEP {activeStage.number}
                    </span>
                    <span className="text-sm font-semibold text-[#111111]">
                      {activeStage.title}
                    </span>
                  </div>
                  <StateBadge state={activeStage.dealState} />
                </div>

                {activeStage.id === 'create' ? (
                  <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[#6D28D9] truncate">
                        <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        https://demo.holdly.test/d/tok-northstar
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#111111] shrink-0">
                        {EXAMPLE_GROSS}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[#535353]">
                      <span>Brand identity · Figma + SVG</span>
                      <span>5-day delivery · 48h review</span>
                    </div>
                  </div>
                ) : null}

                {activeStage.id === 'lock' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-[2px] bg-[#F5F3FF] border border-[#DDD6FE] p-3">
                      <p className="text-[#5B21B6] font-medium">Client checkout (demo)</p>
                      <p className="font-mono-tabular text-lg font-bold text-[#111111] mt-0.5">
                        {EXAMPLE_CLIENT_TOTAL}
                      </p>
                      <p className="text-[#535353] mt-0.5">{EXAMPLE_GROSS} + {BUYER_FEE_PERCENT} fee</p>
                    </div>
                    <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3">
                      <p className="text-[#535353] font-medium">Hold status</p>
                      <p className="text-sm font-semibold text-[#111111] mt-1 inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
                        Held until delivery
                      </p>
                      <p className="text-[#535353] mt-0.5">Refund path if deadline missed</p>
                    </div>
                  </div>
                ) : null}

                {activeStage.id === 'deliver' ? (
                  <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#111111] inline-flex items-center gap-1.5">
                        <PackageCheck className="h-3.5 w-3.5 text-[#0E7490]" aria-hidden="true" />
                        Deliverable package submitted
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-[#B45309] font-semibold">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        47h 59m left
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[#6D28D9] truncate">
                      https://demo.holdly.test/files/northstar-brand-handoff.zip
                    </p>
                    <p className="text-[#535353]">
                      Funds stay held during the 48-hour inspection window.
                    </p>
                  </div>
                ) : null}

                {activeStage.id === 'release' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-[2px] bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                      <p className="text-[#047857] font-medium inline-flex items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                        Keep RUSD ({KEEP_RUSD_ALL_IN_PERCENT} all-in)
                      </p>
                      <p className="font-mono-tabular text-lg font-bold text-[#111111] mt-0.5">
                        {EXAMPLE_KEEP_RUSD}
                      </p>
                    </div>
                    <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3">
                      <p className="text-[#535353] font-medium inline-flex items-center gap-1.5">
                        <Smartphone className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
                        Mock M-Pesa ({CASHOUT_ALL_IN_PERCENT} all-in)
                      </p>
                      <p className="font-mono-tabular text-lg font-bold text-[#111111] mt-0.5">
                        {EXAMPLE_CASHOUT}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#535353] pt-1">
                  <span>UI preview — no payment was created</span>
                  <span className="font-mono-tabular font-medium text-[#111111]">
                     {DEMO_CONVERSION_LABEL}
                  </span>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
