import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import {
  DEMO_CONVERSION_LABEL,
  HOLDLY_DESCRIPTOR,
  HOLDLY_TAGLINE,
  TESTNET_DISCLAIMER,
} from '../../features/deals/constants';
import { cn } from '../../lib/utils';
import { buttonClasses } from '../ui/button';
import { HoldlyLogo } from './HoldlyLogo';
import { TestnetBanner } from './TestnetBanner';

interface AppShellProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/demo', label: 'Demo states' },
  { to: '/admin', label: 'Admin' },
  { to: '/login', label: 'Demo sign-in' },
] as const;

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F5] text-[#111111]">
      <div className="no-print">
        <TestnetBanner />

        <header className="w-full bg-[#F5F5F5]/95 backdrop-blur-xs border-b border-[#DCDCD8]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <Link
              to="/"
              aria-label="Holdly home"
              className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]"
            >
              <HoldlyLogo />
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
              {NAV_LINKS.map((item) => {
                const isActive =
                  pathname === item.to ||
                  (item.to === '/dashboard' && pathname.startsWith('/deals/') && pathname !== '/deals/new');
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'text-xs font-mono-tabular uppercase tracking-[0.06em] whitespace-nowrap shrink-0 transition-colors hover:text-[#111111] hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]',
                      isActive ? 'text-[#6D28D9] font-semibold' : 'text-[#535353]',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/deals/new"
                className={buttonClasses('primary', 'sm', 'hidden sm:inline-flex uppercase tracking-[0.04em] text-xs font-mono-tabular')}
              >
                <span>Create demo deal</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="md:hidden h-10 w-10 inline-flex items-center justify-center rounded-[2px] border border-[#DCDCD8] bg-white text-[#111111] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {mobileMenuOpen ? (
            <nav
              aria-label="Mobile navigation"
              className="md:hidden border-t border-[#DCDCD8] bg-white px-4 py-4 space-y-1.5"
            >
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2.5 px-3 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#111111] hover:bg-[#EBEBE8]"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/deals/new"
                onClick={() => setMobileMenuOpen(false)}
                className={buttonClasses('primary', 'md', 'w-full mt-2')}
              >
                Create demo deal
              </Link>
            </nav>
          ) : null}
        </header>
      </div>

      {/* Main Content Wrapper with Architectural Vertical Grid Hairlines */}
      <main className="flex-1 w-full holdly-arch-grid">{children}</main>

      {/* Architectural Dark Conversion Band + Directory Footer */}
      <footer className="no-print bg-[#0E0E0E] text-[#F5F5F5] border-t border-[#111111]">
        {/* Full-bleed Conversion Strip matching editorial gallery footer */}
        <div className="border-b border-white/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#C4C4C0]">
                [Escrow links · UI preview]
              </p>
              <p className="font-condensed uppercase text-4xl sm:text-5xl md:text-6xl text-[#F5F5F5] text-balance">
                Payment held until delivery.
              </p>
            </div>
            <Link
              to="/deals/new"
              className="inline-flex items-center justify-between gap-6 border border-white/35 bg-transparent px-6 py-4 text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#F5F5F5] hover:bg-[#F5F5F5] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>Create a demo deal</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <Link
                to="/"
                aria-label="Holdly home"
                className="inline-block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <HoldlyLogo dark />
              </Link>
              <p className="text-[15px] font-semibold text-white">{HOLDLY_TAGLINE}</p>
              <p className="text-sm text-[#C4C4C0] max-w-sm leading-relaxed">
                {HOLDLY_DESCRIPTOR} Built for Kenyan creators selling $300–$1,000 projects to
                clients worldwide.
              </p>
            </div>

            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
              <div className="space-y-3">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#A3A3A3]">
                  [Product]
                </p>
                <ul className="space-y-2.5 text-[#E5E5E5]">
                  <li>
                    <Link to="/" className="hover:text-white transition-colors">
                      Overview
                    </Link>
                  </li>
                  <li>
                    <Link to="/deals/new" className="hover:text-white transition-colors">
                      Create a demo deal
                    </Link>
                  </li>
                  <li>
                    <Link to="/dashboard" className="hover:text-white transition-colors">
                      Creator dashboard
                    </Link>
                  </li>
                  <li>
                    <Link to="/login" className="hover:text-white transition-colors">
                      Demo sign-in
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#A3A3A3]">
                  [Client &amp; Payouts]
                </p>
                <ul className="space-y-2.5 text-[#E5E5E5]">
                  <li>
                    <Link to="/d/tok-fjord-await" className="hover:text-white transition-colors">
                      Client deal link
                    </Link>
                  </li>
                  <li>
                    <Link to="/d/tok-fjord-await/pay" className="hover:text-white transition-colors">
                      Demo checkout
                    </Link>
                  </li>
                  <li>
                    <Link to="/deals/deal-sable/receipt" className="hover:text-white transition-colors">
                      Demo receipt
                    </Link>
                  </li>
                  <li>
                    <Link to="/deals/deal-northstar/cashout" className="hover:text-white transition-colors">
                      Mock M-Pesa cash-out
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#A3A3A3]">
                  [Preview Tools]
                </p>
                <ul className="space-y-2.5 text-[#E5E5E5]">
                  <li>
                    <Link to="/demo" className="hover:text-white transition-colors">
                      8-state gallery
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/d/tok-kite-delivered/status?preview=DELIVERED"
                      className="hover:text-white transition-colors"
                    >
                      Client review view
                    </Link>
                  </li>
                  <li>
                    <Link to="/admin" className="hover:text-white transition-colors">
                      Admin inspector
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#C4C4C0]">
            <p>{TESTNET_DISCLAIMER}</p>
            <p className="font-mono-tabular whitespace-nowrap shrink-0 text-[#F5F5F5]">
              {DEMO_CONVERSION_LABEL}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
