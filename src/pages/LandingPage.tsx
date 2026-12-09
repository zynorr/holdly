import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Lock, ShieldCheck, Wallet } from 'lucide-react';
import { BondPanel } from '../components/holdly/BondPanel';
import { EscrowFlow3D } from '../components/holdly/EscrowFlow3D';
import { EscrowReceiptSlip } from '../components/holdly/EscrowReceiptSlip';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { StateBadge } from '../components/holdly/StateBadge';
import { buttonClasses } from '../components/ui/button';
import {
  BUYER_FEE_BPS,
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
  HOLDLY_DESCRIPTOR,
  TESTNET_DISCLAIMER,
  TOTAL_CASHOUT_BPS,
  TOTAL_KEEP_RUSD_BPS,
} from '../features/deals/constants';
import { formatBpsPercent, calculateDealFees, formatUsdFromCents } from '../features/deals/money';
import { DEAL_STATES } from '../features/deals/types';

export function LandingPage() {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const exampleFees = calculateDealFees(75_000);
  const keepRusdAllInPercent = formatBpsPercent(TOTAL_KEEP_RUSD_BPS);
  const cashoutAllInPercent = formatBpsPercent(TOTAL_CASHOUT_BPS);

  return (
    <div className="w-full">
      {/* Full-Width Atmospheric Architectural Hero Stage (inspired by hushamsam.com) */}
      <section className="relative bg-[#0B0B0B] text-[#F5F5F5] border-b border-[#111111] overflow-hidden">
        {/* Background Atmospheric Studio Layer + CSS Architectural Fallback */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 75% 25%, rgba(109, 40, 217, 0.22) 0%, transparent 55%), linear-gradient(135deg, #161618 0%, #0D0D0F 60%, #070708 100%)',
          }}
        >
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_architectural_studio_1796416305220.jpg"
              alt="Monochrome concrete architectural studio"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover object-center opacity-55"
            />
          ) : null}
          {/* Editorial dark scrim ensuring high WCAG contrast for hero text */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B] via-[#0B0B0B]/65 to-[#0B0B0B]/35" />
          {/* Architectural vertical 4-column hairlines inside hero */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px)',
              backgroundSize: '25% 100%',
            }}
          />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-14 md:pt-20 md:pb-20 min-h-[540px] md:min-h-[620px] flex flex-col justify-between gap-12">
          {/* Top Metadata Rail */}
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#C4C4C0] border-b border-white/15 pb-4">
            <span>[{HOLDLY_DESCRIPTOR}]</span>
            <span className="text-[#F5F5F5]">[Kenyan creators → US, UK, EU, CA &amp; AU clients]</span>
          </div>

          {/* Bottom Split Layout: Monumental Condensed H1 Left + Editorial Action Panel Right */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.1em] text-[#C4B5FD]">
                [Bonded delivery vaults · $300–$1,000 projects]
              </p>
              <h1
                className="font-condensed uppercase text-[#F5F5F5] tracking-[0.01em]"
                style={{ fontSize: 'clamp(2.9rem, 6.6vw, 5.9rem)', lineHeight: 0.92 }}
              >
                <span className="block">
                  Held until <span className="text-[#C4B5FD]">delivered.</span>
                </span>
                <span className="block">
                  Bonded until it <span className="text-[#C4B5FD]">is.</span>
                </span>
                <span className="block">
                  Encrypted until <span className="text-[#C4B5FD]">paid.</span>
                </span>
              </h1>
              <p className="text-base sm:text-[17px] text-[#D4D4D4] leading-relaxed max-w-[54ch]">
                Built for Kenyan designers, illustrators, video editors, and web creators working
                with international clients on $300–$1,000 projects. The client&rsquo;s payment is
                held, the creator posts a performance bond, and the files stay encrypted until the
                invoice settles.
              </p>
            </div>

            <div className="lg:col-span-5 lg:border-l lg:border-white/20 lg:pl-8 space-y-5">
              <div className="grid grid-cols-3 gap-3 sm:gap-4 border-y border-white/20 py-4 text-xs font-mono-tabular">
                <div>
                  <p className="text-[#C4C4C0]">[Target project scope]</p>
                  <p className="text-sm sm:text-base font-semibold text-white mt-1 whitespace-nowrap">
                    $300–$1k
                  </p>
                </div>
                <div>
                  <p className="text-[#C4C4C0]">[Client review window]</p>
                  <p className="text-sm sm:text-base font-semibold text-white mt-1 whitespace-nowrap">
                    48 hours
                  </p>
                </div>
                <div>
                  <p className="text-[#C4C4C0]">[All-in RUSD / M-Pesa fee]</p>
                  <p className="text-sm sm:text-base font-semibold text-[#C4B5FD] mt-1 whitespace-nowrap">
                    {keepRusdAllInPercent} / {cashoutAllInPercent}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/deals/new"
                  className="inline-flex items-center justify-center gap-2.5 h-12 px-6 rounded-[2px] bg-[#F5F5F5] text-[#111111] font-mono-tabular text-xs uppercase tracking-[0.08em] font-semibold hover:bg-[#C4B5FD] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>Create a demo deal</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/d/tok-fjord-await"
                  className="inline-flex items-center justify-center gap-2 h-12 px-5 rounded-[2px] border border-white/35 bg-transparent text-[#F5F5F5] font-mono-tabular text-xs uppercase tracking-[0.08em] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>See a demo deal</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <p className="text-xs font-mono-tabular text-[#C4C4C0]">
                UI preview — no payment was created
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 01: Asymmetric Architectural Preview + Interactive Escrow Receipt Slip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
                [01] Vault receipt preview
              </p>
              <h2 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111] text-balance">
                A delivery vault, not another invoice.
              </h2>
              <p className="text-sm sm:text-[15px] text-[#535353] leading-relaxed">
                A Holdly link locks the client&rsquo;s payment before work starts and requires the
                creator to post a separate performance bond. The deliverable is encrypted with the
                invoice preimage, so the client can verify what they are buying before the key is
                revealed.
              </p>
            </div>

            {/* Architectural Specification Ledger */}
            <dl className="border-t border-[#DCDCD8] divide-y divide-[#DCDCD8] text-sm">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                  [Creator corridor]
                </dt>
                <dd className="font-medium text-[#111111] text-right">
                  Kenyan creators → US, UK, EU, CA &amp; AU clients
                </dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                  [Review window]
                </dt>
                <dd className="font-medium text-[#111111] text-right">
                  48 hours fixed inspection
                </dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                  [Payout rails]
                </dt>
                <dd className="font-mono-tabular font-medium text-[#111111] text-right">
                  RUSD · M-Pesa cash-out (mock)
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7">
            <EscrowReceiptSlip />
          </div>
        </div>
      </section>

      {/* Section 02: Interactive 3D Motion Workflow */}
      <section className="border-y border-[#DCDCD8] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
          <EscrowFlow3D />
        </div>
      </section>

      {/* Section 03: Transparent Fees ($750 Worked Example) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
                [03] Transparent fees
              </p>
              <div className="flex items-start gap-2">
                <h2 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111] text-balance">
                  Clear pricing before anyone pays
                </h2>
              </div>
              <p className="text-sm sm:text-[15px] text-[#535353] leading-relaxed">
                Every fee applies to the gross project amount. Clients pay a{' '}
                {formatBpsPercent(BUYER_FEE_BPS)} service fee at checkout; creators pay{' '}
                {formatBpsPercent(CREATOR_ESCROW_FEE_BPS)} escrow on approval, plus{' '}
                {formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} only when cashing out to M-Pesa.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-[2px] bg-white border border-[#DCDCD8] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#059669]">
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keep RUSD</span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-[#111111]">
                  {formatUsdFromCents(exampleFees.creatorNetAfterEscrowCents)}
                </p>
                <p className="text-[13px] text-[#535353] leading-snug">
                  Total fees {keepRusdAllInPercent} of gross · {formatBpsPercent(BUYER_FEE_BPS)} client +{' '}
                  {formatBpsPercent(CREATOR_ESCROW_FEE_BPS)} escrow
                </p>
              </div>

              <div className="rounded-[2px] bg-white border border-[#DCDCD8] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#6D28D9]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>M-Pesa cash-out (mock)</span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-[#111111]">
                  {formatUsdFromCents(exampleFees.creatorNetAfterCashoutCents)}
                </p>
                <p className="text-[13px] text-[#535353] leading-snug">
                  Total fees {cashoutAllInPercent} of gross · adds{' '}
                  {formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} cash-out fee
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
                Open demo deal form
              </Link>
              <Link to="/deals/deal-northstar/cashout" className={buttonClasses('outline', 'md')}>
                Preview {formatUsdFromCents(exampleFees.grossUsdCents)} cash-out
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-[2px] border border-[#111111] bg-white overflow-hidden">
              <div className="bg-[#111111] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#C4C4C0]">
                    [Worked example · $750.00 deal]
                  </p>
                  <h3 className="font-display text-lg font-bold text-white mt-0.5">
                    Exact fee breakdown
                  </h3>
                </div>
                <span className="font-mono-tabular text-xs border border-white/25 text-[#F5F5F5] px-2.5 py-1 rounded-[2px] whitespace-nowrap">
                  Fees {keepRusdAllInPercent} / {cashoutAllInPercent} of gross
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
      </section>

      {/* Section 04: Inside the Vault — dual holds + key commitment */}
      <section className="border-y border-[#DCDCD8] bg-[#F5F5F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
                  [04] Inside the vault
                </p>
                <h2 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111] text-balance">
                  Two holds. One key. Nothing released early.
                </h2>
                <p className="text-sm sm:text-[15px] text-[#535353] leading-relaxed">
                  The client&rsquo;s payment and the creator&rsquo;s bond are separate Fiber hold
                  invoices. Both are resolvable only at the escrow decision, and the delivery key is
                  committed through the payment hash before any file is uploaded.
                </p>
              </div>

              <dl className="border-t border-[#DCDCD8] divide-y divide-[#DCDCD8] text-sm">
                <div className="py-3.5 flex items-start justify-between gap-4">
                  <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                    [Client hold]
                  </dt>
                  <dd className="font-medium text-[#111111] text-right">
                    Project fee + service fee, held before work
                  </dd>
                </div>
                <div className="py-3.5 flex items-start justify-between gap-4">
                  <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                    [Creator bond]
                  </dt>
                  <dd className="font-medium text-[#111111] text-right">
                    10–20% performance bond, funded separately
                  </dd>
                </div>
                <div className="py-3.5 flex items-start justify-between gap-4">
                  <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                    [Encryption]
                  </dt>
                  <dd className="font-mono-tabular font-medium text-[#111111] text-right">
                    AES-256-GCM · SHA-256 key commitment
                  </dd>
                </div>
                <div className="py-3.5 flex items-start justify-between gap-4">
                  <dt className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#535353]">
                    [Missed deadline]
                  </dt>
                  <dd className="font-medium text-[#111111] text-right">
                    Refund + seized bond paid to the client
                  </dd>
                </div>
              </dl>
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

      {/* Section 05: Vault Rules + State Gallery Link */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="rounded-[2px] border border-[#111111] bg-white p-6 sm:p-8 lg:p-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#535353]">
                [05] Vault rules
              </p>
              <div className="flex items-start gap-2">
                <h2 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111] text-balance">
                  Built for both sides of the handoff
                </h2>
                <span className="font-mono-tabular text-xs font-semibold text-[#535353] mt-1">
                  (04)
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StateBadge state="AWAITING_BOND" />
              <StateBadge state="FUNDS_LOCKED" />
              <StateBadge state="DELIVERED" />
              <StateBadge state="RELEASED" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-y border-[#DCDCD8] divide-y md:divide-y-0 divide-[#DCDCD8] lg:divide-x">
            <div className="py-6 lg:pr-6 space-y-2">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#6D28D9]">
                [01]
              </p>
              <p className="text-base font-semibold text-[#111111]">Hold before work starts</p>
              <p className="text-sm text-[#535353] leading-relaxed">
                The client&rsquo;s payment is locked as a pending TLC in the Fiber payment channel
                before the delivery clock starts, not held by Holdly.
              </p>
            </div>
            <div className="py-6 md:px-0 lg:px-6 space-y-2">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#6D28D9]">
                [02]
              </p>
              <p className="text-base font-semibold text-[#111111]">Bond on the line</p>
              <p className="text-sm text-[#535353] leading-relaxed">
                The creator funds a separate 10–20% hold invoice. It is not added to the client
                total, and a missed delivery deadline pays it to the client.
              </p>
            </div>
            <div className="py-6 lg:px-6 space-y-2">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#6D28D9]">
                [03]
              </p>
              <p className="text-base font-semibold text-[#111111]">Encrypted until paid</p>
              <p className="text-sm text-[#535353] leading-relaxed">
                The deliverable is AES-256-GCM encrypted with the 32-byte invoice preimage. The key
                is released only at settlement and checked against the payment hash.
              </p>
            </div>
            <div className="py-6 lg:pl-6 space-y-2">
              <p className="font-mono-tabular text-xs uppercase tracking-[0.06em] text-[#6D28D9]">
                [04]
              </p>
              <p className="text-base font-semibold text-[#111111]">Review, dispute, refund</p>
              <p className="text-sm text-[#535353] leading-relaxed">
                Clients get 48 hours to approve or dispute. If the hold deadline passes without
                release, the payment is cancelled and returned.
              </p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-2.5 max-w-2xl">
              <ShieldCheck className="h-4 w-4 text-[#6D28D9] mt-0.5 shrink-0" aria-hidden="true" />
              <p className="text-sm text-[#535353] leading-relaxed">{TESTNET_DISCLAIMER}</p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/deals/new" className={buttonClasses('primary', 'md')}>
                <span>Create a demo deal</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/demo" className={buttonClasses('outline', 'md')}>
                Inspect all {DEAL_STATES.length} states
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
