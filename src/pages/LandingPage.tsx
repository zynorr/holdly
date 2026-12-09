import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Lock,
  QrCode,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { EscrowFlow3D } from '../components/holdly/EscrowFlow3D';
import { EscrowReceiptSlip } from '../components/holdly/EscrowReceiptSlip';
import { BondPanel } from '../components/holdly/BondPanel';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import { HOLDLY_DESCRIPTOR, TESTNET_DISCLAIMER } from '../features/deals/constants';

interface PolaroidCard {
  id: string;
  image: string;
  caption: string;
  tiltClass: string;
  posClass: string;
  fallbackBg: string;
}

const HERO_POLAROIDS: readonly PolaroidCard[] = [
  {
    id: 'built-creators',
    image: '/src/assets/images/gold_clover_badge_1796475735074.jpg',
    caption: 'Built for Creators',
    tiltClass: '-rotate-6',
    posClass: 'lg:top-8 lg:left-10',
    fallbackBg: 'from-[#F5DFCC] to-[#FFC83D]',
  },
  {
    id: 'funds-locked',
    image: '/src/assets/images/obsidian_coins_vault_1796475734771.jpg',
    caption: 'Funds Locked',
    tiltClass: '-rotate-3',
    posClass: 'lg:bottom-10 lg:left-12',
    fallbackBg: 'from-[#1C1714] to-[#B33F16]',
  },
  {
    id: 'review-48h',
    image: '/src/assets/images/copper_prism_review_1796475735209.jpg',
    caption: '48h Review',
    tiltClass: 'rotate-6',
    posClass: 'lg:top-10 lg:right-10',
    fallbackBg: 'from-[#1C1714] to-[#FFC83D]',
  },
  {
    id: 'settlement',
    image: '/src/assets/images/gold_settlement_dial_1796475736557.jpg',
    caption: 'RUSD or M-Pesa',
    tiltClass: 'rotate-3',
    posClass: 'lg:bottom-10 lg:right-12',
    fallbackBg: 'from-[#592616] to-[#FFC83D]',
  },
] as const;

export function LandingPage() {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const markFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="w-full">
      {/* Section 1: Deep Espresso Noir Outer Frame wrapping Warm Alabaster Hero Stage + Floating Tilted Polaroids */}
      <section className="holdly-dark-pattern py-8 sm:py-12 px-4 sm:px-6 border-b-2 border-[#14100E]">
        <div className="max-w-7xl mx-auto rounded-[28px] border-2 border-[#14100E] shadow-[0_10px_0_#0D0A08] bg-[#FDFCFA] relative overflow-hidden px-5 sm:px-10 py-14 sm:py-20 lg:py-28">
          {/* Desktop Floating Tilted Polaroids */}
          {HERO_POLAROIDS.map((item) => (
            <div
              key={item.id}
              className={`hidden lg:block absolute ${item.posClass} ${item.tiltClass} w-44 holdly-polaroid p-2 hover:rotate-0 hover:-translate-y-1.5 hover:scale-[1.04] hover:shadow-[6px_8px_0_#14100E] hover:z-30 z-10`}
            >
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-[#EFECE6] border border-[#14100E]/15">
                {!failedImages[item.id] ? (
                  <img
                    src={item.image}
                    alt={item.caption}
                    referrerPolicy="no-referrer"
                    onError={() => markFailed(item.id)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className={`h-full w-full bg-gradient-to-br ${item.fallbackBg}`} />
                )}
              </div>
              <p className="text-xs font-semibold text-[#14100E] text-center pt-2 pb-0.5 truncate">
                {item.caption}
              </p>
            </div>
          ))}

          {/* Centered Typographic Focal Column */}
          <div className="relative z-20 max-w-xl mx-auto text-center space-y-5">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.12em] text-[#574E47] font-semibold">
              Escrow in · RUSD or M-Pesa out · $300–$1,000 projects
            </p>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[68px] font-extrabold text-[#14100E] tracking-[-0.035em] leading-[1.01] text-balance">
              Held until delivered.
            </h1>

            <p className="text-base sm:text-[17px] text-[#574E47] leading-relaxed max-w-[46ch] mx-auto">
              {HOLDLY_DESCRIPTOR} Built for Kenyan designers, illustrators, video editors, and web
              creators selling to clients worldwide.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
              <Link to="/deals/new" className={buttonClasses('primary', 'lg', 'gap-3 pr-2.5')}>
                <span>Create a demo deal</span>
                <span className="h-7 w-7 rounded-full bg-[#14100E] text-[#FFC83D] inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
              <Link to="/d/tok-fjord-await" className={buttonClasses('outline', 'lg')}>
                <span>See a demo deal</span>
                <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </Link>
            </div>

            <p className="text-xs font-mono-tabular text-[#574E47]">
              UI preview — no payment was created
            </p>
          </div>

          {/* Mobile/Tablet Clean 2x2 Showcase Row */}
          <div className="lg:hidden grid grid-cols-2 sm:grid-cols-4 gap-3 mt-10">
            {HERO_POLAROIDS.map((item) => (
              <div key={`${item.id}-mobile`} className="holdly-polaroid p-2">
                <div className="aspect-square w-full rounded-lg overflow-hidden bg-[#EFECE6]">
                  {!failedImages[item.id] ? (
                    <img
                      src={item.image}
                      alt={item.caption}
                      referrerPolicy="no-referrer"
                      onError={() => markFailed(item.id)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className={`h-full w-full bg-gradient-to-br ${item.fallbackBg}`} />
                  )}
                </div>
                <p className="text-xs font-semibold text-[#14100E] text-center pt-1.5 truncate">
                  {item.caption}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 2: "Everything in one place" Bento Collage + Live Escrow Receipt */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-3">
            <p className="text-xs font-mono-tabular font-semibold tracking-[0.08em] text-[#574E47]">
              01 — 04
            </p>
          </div>
          <div className="lg:col-span-9 space-y-3">
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E] tracking-tight text-balance">
              Everything in one place
            </h2>
            <p className="text-sm sm:text-base text-[#574E47] max-w-2xl leading-relaxed">
              Share one escrow link, lock your client&apos;s project funds upfront, submit files
              into a fixed 48-hour inspection window, and receive RUSD or mock M-Pesa payout on
              approval.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Overlapping Studio Collage Card */}
          <div className="lg:col-span-5 space-y-5">
            <div className="relative pb-6 sm:pb-8">
              <div className="rounded-2xl border-2 border-[#14100E] overflow-hidden bg-[#EFECE6] aspect-[4/3]">
                {!failedImages['client_desk'] ? (
                  <img
                    src="/src/assets/images/client_studio_desk_1796474125119.jpg"
                    alt="International studio client reviewing creative deliverables on laptop"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed('client_desk')}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#1C1714] to-[#574E47]" />
                )}
              </div>

              {/* Floating Accept Escrow Overlay Card */}
              <div className="mt-4 sm:mt-0 sm:absolute sm:bottom-0 sm:left-4 sm:right-4 holdly-card p-4 flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-xl bg-[#FFC83D] border-[1.5px] border-[#14100E] flex items-center justify-center shrink-0">
                  <QrCode className="h-6 w-6 text-[#14100E]" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#14100E] truncate">Accept escrow link</p>
                  <p className="text-xs text-[#574E47] truncate">
                    Client pays $783.75 · $750.00 held until delivered
                  </p>
                </div>
                <Link
                  to="/d/tok-fjord-await"
                  className="text-xs font-mono-tabular font-semibold text-[#B33F16] hover:underline whitespace-nowrap shrink-0"
                >
                  Open
                </Link>
              </div>
            </div>

            {/* Compact Recent Escrow Deals List */}
            <div className="holdly-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-display text-base font-bold text-[#14100E]">
                    Recent escrow links
                  </p>
                  <p className="text-xs text-[#574E47]">Track every project status in real time</p>
                </div>
                <Link
                  to="/dashboard"
                  aria-label="Open creator dashboard"
                  className="h-8 w-8 rounded-full border border-[#14100E]/25 flex items-center justify-center text-[#14100E] hover:bg-[#FFC83D] transition-colors"
                >
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="divide-y divide-[#DDD7CE] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#14100E]">Northstar Studio</p>
                    <p className="text-xs text-[#574E47]">London, UK · Brand identity</p>
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#14100E]">$750.00</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#14100E]">Kite Health</p>
                    <p className="text-xs text-[#574E47]">Amsterdam, NL · Social launch kit</p>
                  </div>
                  <span className="font-mono-tabular font-semibold text-[#14100E]">$800.00</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Interactive Escrow Receipt Preview */}
          <div className="lg:col-span-7">
            <EscrowReceiptSlip />
          </div>
        </div>
      </section>

      {/* Section 3: Interactive 3D Workflow ("How Holdly moves money") */}
      <section className="border-y-[1.5px] border-[#14100E] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
          <EscrowFlow3D />
        </div>
      </section>

      {/* Section 4: Deep Espresso Noir Feature Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <div className="holdly-dark-pattern rounded-[28px] border-2 border-[#14100E] shadow-[0_8px_0_#120E0C] p-6 sm:p-10 lg:p-14 text-white grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#FFC83D]">
              03. Cross-border creator payout
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.04] text-[#F7F1E8] text-balance">
              Get paid without chasing international invoices
            </h2>
            <p className="text-sm sm:text-base text-[#D8CEC2] leading-relaxed max-w-lg">
              Your client pays securely upfront in USD while Holdly protects the scope until
              approval. Keep 7.5% all-in as RUSD ($727.50 on $750) or cash out cleanly to mock
              M-Pesa for 9.5% all-in ($712.50).
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link to="/deals/new" className={buttonClasses('primary', 'lg')}>
                Open fee calculator
              </Link>
              <Link
                to="/deals/deal-northstar/cashout"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FFC83D] hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span>Preview $750 cash-out</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {/* Handwritten-style curved SVG callout */}
            <div className="pt-2 flex items-center gap-3 text-xs italic text-[#FFC83D]/95 select-none">
              <svg width="38" height="28" viewBox="0 0 38 28" fill="none" aria-hidden="true">
                <path
                  d="M4 4C12 18 24 22 34 22M34 22L28 16M34 22L27 26"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Card checkout for them · RUSD or M-Pesa for you</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="rounded-[22px] border-2 border-[#14100E] overflow-hidden bg-[#120E0C] aspect-[4/3] sm:aspect-[4/4]">
              {!failedImages['creator_nairobi'] ? (
                <img
                  src="/src/assets/images/creator_nairobi_studio_1796474125073.jpg"
                  alt="Kenyan designer working on laptop with stylus at Nairobi studio"
                  referrerPolicy="no-referrer"
                  onError={() => markFailed('creator_nairobi')}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#B33F16] to-[#1C1714]" />
              )}
            </div>

            {/* Overlapping Tilted Polaroid */}
            <div className="hidden sm:block absolute -bottom-5 -left-5 w-44 -rotate-6 holdly-polaroid p-2">
              <div className="aspect-square w-full rounded-xl overflow-hidden bg-[#EFECE6]">
                {!failedImages['dial_overlay'] ? (
                  <img
                    src="/src/assets/images/gold_settlement_dial_1796475736557.jpg"
                    alt="Instant demo settlement dial"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed('dial_overlay')}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#592616] to-[#FFC83D]" />
                )}
              </div>
              <p className="text-xs font-semibold text-[#14100E] text-center pt-1.5">
                Instant Settlement (demo)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 05: Inside the Vault — dual holds + key commitment */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <div className="holdly-dark-pattern rounded-[28px] border-2 border-[#14100E] shadow-[0_8px_0_#120E0C] p-6 sm:p-10 lg:p-14 text-white">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#FFC83D]">
                  05 — Inside the vault
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-[#F7F1E8] tracking-tight text-balance">
                  Two holds. One key. Nothing released early.
                </h2>
                <p className="text-sm sm:text-base text-[#D8CEC2] leading-relaxed max-w-lg">
                  The buyer&apos;s payment and the creator&apos;s bond are separate Fiber hold
                  invoices. The deliverable is AES-256-GCM encrypted with the invoice preimage, and
                  the invoice commits to SHA-256 of that key before any file is uploaded.
                </p>
              </div>
            </div>
            <div className="lg:col-span-7">
              <BondPanel
                grossUsdCents={75_000}
                bondBps={1_500}
                bondState="AWAITING_FUNDING"
                bondInvoiceState="OPEN"
                bondFundingDeadlineIso="2026-12-10T08:20:00Z"
                deliveryKeyCommitment="0xfb1810236a2db6f1e626d4d52fed7748da676728658d0c1f547317cf0380dbd3"
                deliveryKeyState="PENDING"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Transparent Pricing ($750 Worked Example) & Protection Rules */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
                04. Transparent fee model
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E] tracking-tight text-balance">
                Clear pricing before anyone pays.
              </h2>
              <p className="text-sm sm:text-[15px] text-[#574E47] leading-relaxed">
                Every basis point applies to the gross project amount. Clients pay a 4.5% service
                fee at checkout; creators pay 3.0% escrow on approval, plus 2.0% only when cashing
                out to M-Pesa.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="holdly-card p-4 space-y-1.5 hover:-translate-y-0.5 hover:shadow-[0_6px_0_#14100E]">
                <div className="flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#146C43] font-semibold">
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keep RUSD</span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-[#14100E]">$727.50</p>
                <p className="text-[13px] text-[#574E47] leading-snug">
                  7.5% all-in · 4.5% client + 3.0% escrow
                </p>
              </div>

              <div className="holdly-card p-4 space-y-1.5 hover:-translate-y-0.5 hover:shadow-[0_6px_0_#14100E]">
                <div className="flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#B33F16] font-semibold">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>M-Pesa cash-out</span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-[#14100E]">$712.50</p>
                <p className="text-[13px] text-[#574E47] leading-snug">
                  9.5% all-in · adds 2.0% cash-out fee
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="holdly-card overflow-hidden">
              <div className="bg-[#1C1714] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b-[1.5px] border-[#14100E]">
                <div>
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#FFC83D]">
                    Worked example · $750.00 deal
                  </p>
                  <h3 className="font-display text-lg font-bold text-white mt-0.5">
                    Exact fee breakdown
                  </h3>
                </div>
                <span className="font-mono-tabular text-xs border border-white/25 bg-white/10 text-[#F7F1E8] px-3 py-1 rounded-lg whitespace-nowrap">
                  7.5% RUSD · 9.5% M-Pesa
                </span>
              </div>
              <div className="p-6">
                <FeeBreakdown
                  grossUsdCents={75_000}
                  mode="full"
                  includeCashout
                  showAllocationBar
                />
              </div>
            </div>
          </div>
        </div>

        {/* Protection Rules Box */}
        <div className="holdly-card p-6 sm:p-8 lg:p-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#574E47]">
                Protection rules
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[#14100E] tracking-tight text-balance">
                Built for both sides of the handoff
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StateBadge state="FUNDS_LOCKED" />
              <StateBadge state="DELIVERED" />
              <StateBadge state="DISPUTED" />
              <StateBadge state="RELEASED" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 border-y border-[#DDD7CE] divide-y md:divide-y-0 md:divide-x divide-[#DDD7CE]">
            <div className="py-6 md:pr-6 space-y-2">
              <p className="font-mono-tabular text-xs font-semibold text-[#B33F16]">01.</p>
              <p className="text-base font-bold text-[#14100E]">Upfront lock before work starts</p>
              <p className="text-sm text-[#574E47] leading-relaxed">
                Creators never start unpaid work. Funds settle into Holdly escrow before delivery
                begins.
              </p>
            </div>
            <div className="py-6 md:px-6 space-y-2">
              <p className="font-mono-tabular text-xs font-semibold text-[#B33F16]">02.</p>
              <p className="text-base font-bold text-[#14100E]">Fixed 48-hour client review</p>
              <p className="text-sm text-[#574E47] leading-relaxed">
                Clients get two full days to inspect delivered files and approve payout or raise an
                issue.
              </p>
            </div>
            <div className="py-6 md:pl-6 space-y-2">
              <p className="font-mono-tabular text-xs font-semibold text-[#B33F16]">03.</p>
              <p className="text-base font-bold text-[#14100E]">Clear dispute and refund paths</p>
              <p className="text-sm text-[#574E47] leading-relaxed">
                Missed delivery deadlines can be refunded; disputed deals keep funds held until
                resolved.
              </p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-2.5 max-w-2xl">
              <ShieldCheck className="h-4 w-4 text-[#B33F16] mt-0.5 shrink-0" aria-hidden="true" />
              <p className="text-sm text-[#574E47] leading-relaxed">{TESTNET_DISCLAIMER}</p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
                <span>Create a demo deal</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/demo" className={buttonClasses('outline', 'md')}>
                Inspect all 8 states
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
