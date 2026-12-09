import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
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
import { cn } from '../../lib/utils';
import { StateBadge } from './StateBadge';
import type { DealState } from '../../features/deals/types';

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
  tone: 'copper' | 'amber' | 'gold';
}

const FLOW_STAGES: readonly FlowStage[] = [
  {
    id: 'create',
    number: '01',
    title: 'Create and share a deal link',
    summary:
      'Set exact deliverables, a 5-day deadline, and a $750.00 project price. Share one Holdly link with your client.',
    tag: 'Creator · Nairobi',
    dealState: 'AWAITING_PAYMENT',
    chipLabel: 'Link ready · 60 sec setup',
    packetText: 'Link issued',
    packetPosition: 24,
    tone: 'copper',
  },
  {
    id: 'lock',
    number: '02',
    title: 'Client funds the escrow vault',
    summary:
      'Your client pays $783.75 at checkout ($750.00 + 4.5% client fee). $750.00 stays locked before work begins.',
    tag: 'Vault · Funds locked',
    dealState: 'FUNDS_LOCKED',
    chipLabel: '$750.00 locked · 4.5% client fee',
    packetText: '$750.00 held',
    packetPosition: 50,
    tone: 'copper',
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
    tone: 'amber',
  },
  {
    id: 'release',
    number: '04',
    title: 'Released on client approval',
    summary:
      'Client approves delivery to release $727.50 in RUSD (7.5% all-in), with optional mock M-Pesa cash-out ($712.50).',
    tag: 'Payout · RUSD or M-Pesa',
    dealState: 'RELEASED',
    chipLabel: '7.5% RUSD · 9.5% M-Pesa',
    packetText: '$727.50 RUSD',
    packetPosition: 84,
    tone: 'gold',
  },
] as const;

const STAGE_DURATION_MS = 4200;

export function EscrowFlow3D() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const stageContainerRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 20, mass: 0.75 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 20, mass: 0.75 });

  const rotateY = useTransform(smoothX, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [-7, 2.5]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], prefersReducedMotion ? [0, 0] : [6, -1]);

  useEffect(() => {
    if (!isPlaying || isHoverPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % FLOW_STAGES.length);
    }, STAGE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHoverPaused, prefersReducedMotion]);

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
    setIsHoverPaused(false);
  };

  return (
    <div className="space-y-8">
      {/* Header + Playback Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#DDD7CE] pb-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
            02. Interactive 3D custody workflow
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#14100E] text-balance">
            How Holdly moves money
          </h2>
          <p className="text-sm sm:text-[15px] text-[#574E47] leading-relaxed">
            Follow a $750.00 creative project from deal link creation to client deposit lock,
            48-hour file review, and payout release.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsPlaying((prev) => !prev)}
          aria-label={isPlaying ? 'Pause workflow animation' : 'Play workflow animation'}
          className="inline-flex items-center gap-2 h-10 px-5 rounded-full border-2 border-[#14100E] bg-[#FFC83D] shadow-[0_3px_0_#14100E] text-xs font-semibold text-[#14100E] hover:bg-[#F2B718] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-[0_1px_0_#14100E] transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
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

      {/* Main Split: Interactive Stage Selector + 3D Espresso Vault Stage */}
      <div
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        onMouseEnter={() => setIsHoverPaused(true)}
        onMouseLeave={() => setIsHoverPaused(false)}
      >
        {/* Left: Step List */}
        <div className="lg:col-span-5 space-y-3" role="tablist" aria-label="Escrow workflow stages">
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
                  'w-full text-left rounded-2xl border-[1.5px] p-4 sm:p-5 transition-[transform,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] relative overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]',
                  isActive
                    ? 'bg-white border-[#14100E] shadow-[0_4px_0_#14100E] -translate-y-0.5'
                    : 'bg-[#F8F7F4] border-[#DDD7CE] hover:bg-white hover:border-[#14100E]/50 hover:-translate-y-0.5',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-lg border shrink-0 transition-colors duration-200',
                        isActive
                          ? 'bg-[#FFC83D] text-[#14100E] border-[#14100E]'
                          : 'bg-white text-[#574E47] border-[#CBC3B7]',
                      )}
                    >
                      {stage.number}
                    </span>
                    <span className="text-[15px] font-semibold text-[#14100E] truncate">
                      {stage.title}
                    </span>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#574E47] hidden sm:inline whitespace-nowrap shrink-0">
                    {stage.tag}
                  </span>
                </div>

                <p className="text-[13px] leading-relaxed mt-2 text-[#574E47]">{stage.summary}</p>

                {isActive ? (
                  <div className="mt-3 h-1 w-full rounded-full bg-[#EFECE6] overflow-hidden">
                    {isPlaying && !isHoverPaused && !prefersReducedMotion ? (
                      <motion.div
                        key={`progress-${stage.id}-${activeIndex}`}
                        className="h-full w-full bg-[#B33F16] rounded-full origin-left"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: STAGE_DURATION_MS / 1000, ease: 'linear' }}
                      />
                    ) : (
                      <div className="h-full w-full bg-[#B33F16] rounded-full" />
                    )}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Right: Interactive 3D Perspective Espresso Noir Vault Stage */}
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
            className="relative rounded-[24px] bg-[#1C1714] border-2 border-[#14100E] p-4 sm:p-7 shadow-[0_24px_48px_-14px_rgba(20,16,14,0.42)]"
          >
            {/* Depth Layer 0: Marigold Gold Backplate Accent Slab */}
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute inset-0 rounded-[24px] bg-[#FFC83D] border-2 border-[#14100E]"
              style={{ transform: 'translateZ(-22px) translate(10px, 10px)' }}
            />

            {/* Subtle Glow Backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[24px] overflow-hidden"
            >
              <div
                className="absolute -top-24 -right-24 h-64 w-64 rounded-full blur-3xl transition-colors duration-500"
                style={{
                  background:
                    activeStage.tone === 'gold'
                      ? 'rgba(255, 200, 61, 0.28)'
                      : activeStage.tone === 'amber'
                        ? 'rgba(255, 159, 104, 0.28)'
                        : 'rgba(179, 63, 22, 0.36)',
                }}
              />
            </div>

            {/* Depth Layer 1: Top Header */}
            <div
              className="relative flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-white/15"
              style={{ transform: 'translateZ(18px)' }}
            >
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-[#FFC83D] border border-[#14100E] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#14100E]" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#D8CEC2]">
                    Stage {activeStage.number} of 04 · Demo simulation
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
                className="font-mono-tabular text-xs px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-[#FFC83D] whitespace-nowrap"
              >
                {activeStage.chipLabel}
              </motion.div>
            </div>

            {/* Depth Layer 2: Cross-Border Custody Rail */}
            <div
              className="relative my-4 sm:my-6 rounded-2xl bg-[#120E0C] border border-white/15 px-4 sm:px-5 py-4 sm:py-5 shadow-lg shadow-black/25"
              style={{ transform: 'translateZ(28px)' }}
            >
              <div className="grid grid-cols-3 items-center gap-2 relative z-10">
                <div className="flex flex-col items-start gap-1 min-w-0">
                  <span className="text-xs font-mono-tabular text-[#D8CEC2]">CLIENT</span>
                  <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-full">
                    London, UK
                  </span>
                  <span className="text-xs font-mono-tabular text-[#F7F1E8]">$783.75</span>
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
                      'h-10 w-10 rounded-xl border flex items-center justify-center transition-colors duration-500',
                      activeStage.tone === 'gold'
                        ? 'bg-[#FFC83D]/20 border-[#FFC83D]/70 text-[#FFC83D]'
                        : activeStage.tone === 'amber'
                          ? 'bg-[#FF9F68]/20 border-[#FF9F68]/70 text-[#FF9F68]'
                          : 'bg-[#B33F16]/35 border-[#FF9F68]/60 text-[#FFE2D1]',
                    )}
                  >
                    {activeStage.tone === 'gold' ? (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    ) : activeStage.tone === 'amber' ? (
                      <PackageCheck className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-5 w-5" aria-hidden="true" />
                    )}
                  </motion.div>
                  <span className="text-xs font-mono-tabular text-white whitespace-nowrap">
                    HOLDLY VAULT
                  </span>
                </div>

                <div className="flex flex-col items-end gap-1 text-right min-w-0">
                  <span className="text-xs font-mono-tabular text-[#D8CEC2]">CREATOR</span>
                  <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-full">
                    Nairobi, KE
                  </span>
                  <span className="text-xs font-mono-tabular text-[#FFC83D] whitespace-nowrap">
                    $727.50
                  </span>
                </div>
              </div>

              {/* Animated Signal Rail & Moving Value Packet */}
              <div className="relative mt-4 h-7 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden relative">
                  <motion.div
                    className={cn(
                      'h-full w-full rounded-full origin-left',
                      activeStage.tone === 'gold'
                        ? 'bg-gradient-to-r from-[#FF9F68] to-[#FFC83D]'
                        : activeStage.tone === 'amber'
                          ? 'bg-gradient-to-r from-[#B33F16] to-[#FF9F68]'
                          : 'bg-[#FF9F68]',
                    )}
                    animate={{ scaleX: activeStage.packetPosition / 100 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 160, damping: 22 }
                    }
                  />
                </div>

                <motion.div
                  className={cn(
                    'absolute -translate-x-1/2 px-3 py-0.5 rounded-full text-xs font-mono-tabular font-semibold border border-[#14100E] shadow-md whitespace-nowrap transition-colors duration-300',
                    activeStage.tone === 'gold'
                      ? 'bg-[#FFC83D] text-[#14100E]'
                      : activeStage.tone === 'amber'
                        ? 'bg-[#FF9F68] text-[#14100E]'
                        : 'bg-white text-[#14100E]',
                  )}
                  animate={{ left: `${activeStage.packetPosition}%` }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 165, damping: 21 }
                  }
                >
                  {activeStage.packetText}
                </motion.div>
              </div>
            </div>

            {/* Depth Layer 3: Elevated Floating Stage Card */}
            <div style={{ transform: 'translateZ(46px)' }} className="relative min-h-[188px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeStage.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-2xl bg-white text-[#14100E] border-2 border-[#14100E] p-4 sm:p-5 shadow-xl space-y-3.5 sm:space-y-4 min-h-[188px] flex flex-col justify-between"
                >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-bold text-[#B33F16]">
                      STEP {activeStage.number}
                    </span>
                    <span className="text-sm font-semibold text-[#14100E]">
                      {activeStage.title}
                    </span>
                  </div>
                  <StateBadge state={activeStage.dealState} />
                </div>

                {activeStage.id === 'create' ? (
                  <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[#B33F16] truncate">
                        <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        https://demo.holdly.test/d/tok-northstar
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#14100E] shrink-0">
                        $750.00
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[#574E47]">
                      <span>Brand identity · Figma + SVG</span>
                      <span>5-day delivery · 48h review</span>
                    </div>
                  </div>
                ) : null}

                {activeStage.id === 'lock' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#FFF0E5] border border-[#B33F16]/30 p-3">
                      <p className="text-[#9A3412] font-medium">Client checkout (demo)</p>
                      <p className="font-mono-tabular text-lg font-bold text-[#14100E] mt-0.5">
                        $783.75
                      </p>
                      <p className="text-[#574E47] mt-0.5">$750.00 + 4.5% fee</p>
                    </div>
                    <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3">
                      <p className="text-[#574E47] font-medium">Vault status</p>
                      <p className="text-sm font-semibold text-[#14100E] mt-1 inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-[#B33F16]" aria-hidden="true" />
                        Held until delivery
                      </p>
                      <p className="text-[#574E47] mt-0.5">Refund if deadline missed</p>
                    </div>
                  </div>
                ) : null}

                {activeStage.id === 'deliver' ? (
                  <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#14100E] inline-flex items-center gap-1.5">
                        <PackageCheck className="h-3.5 w-3.5 text-[#9A5B00]" aria-hidden="true" />
                        Deliverable package submitted
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-[#92400E] font-semibold">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        47h 59m left
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[#B33F16] truncate">
                      https://demo.holdly.test/files/northstar-brand-handoff.zip
                    </p>
                    <p className="text-[#574E47]">
                      Funds stay held in the vault during the 48-hour inspection window.
                    </p>
                  </div>
                ) : null}

                {activeStage.id === 'release' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#E7F6EE] border border-[#146C43]/30 p-3">
                      <p className="text-[#146C43] font-medium inline-flex items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                        Keep RUSD (7.5% all-in)
                      </p>
                      <p className="font-mono-tabular text-lg font-bold text-[#14100E] mt-0.5">
                        $727.50
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3">
                      <p className="text-[#574E47] font-medium inline-flex items-center gap-1.5">
                        <Smartphone className="h-3.5 w-3.5 text-[#B33F16]" aria-hidden="true" />
                        Mock M-Pesa (9.5% all-in)
                      </p>
                      <p className="font-mono-tabular text-lg font-bold text-[#14100E] mt-0.5">
                        $712.50
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#574E47] pt-1">
                  <span>UI preview — no payment was created</span>
                  <span className="font-mono-tabular font-medium text-[#14100E]">
                    1 RUSD = 1 USD (demo conversion)
                  </span>
                </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
