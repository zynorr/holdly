import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import {
  DEMO_CONVERSION_LABEL,
  HOLDLY_DESCRIPTOR,
  HOLDLY_TAGLINE,
} from '../../features/deals/constants';
import { cn } from '../../lib/utils';
import { getCreatorSession, logoutCreator, type CreatorSession } from '../../lib/api';
import { buttonClasses } from '../ui/button';
import { HoldlyFooterMonument, HoldlyLogo } from './HoldlyLogo';
import { TestnetBanner } from './TestnetBanner';

interface AppShellProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { to: '/dashboard', label: 'Workspace' },
  { to: '/deals/new', label: 'Create deal' },
] as const;

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [session, setSession] = useState<CreatorSession | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
  }, [pathname]);

  // Re-check on navigation so signing in or out updates the header immediately.
  useEffect(() => {
    let active = true;
    getCreatorSession()
      .then((value) => {
        if (active) setSession(value);
      })
      .catch(() => {
        if (active) setSession(null);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleSignOut = async () => {
    await logoutCreator().catch(() => undefined);
    setSession(null);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#14100E]">
      <div className="no-print">
        <TestnetBanner />

        <header className="w-full bg-[#F8F7F4]/95 backdrop-blur-xs border-b border-[#DDD7CE]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-8">
            <Link
              to="/"
              aria-label="Holdly home"
              className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14100E]"
            >
              <HoldlyLogo />
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-6 rounded-full bg-[#1C1714] px-6 py-2.5"
            >
              {NAV_LINKS.map((item) => {
                const isActive =
                  pathname === item.to ||
                  (item.to === '/dashboard' &&
                    pathname.startsWith('/deals/') &&
                    pathname !== '/deals/new');
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'text-xs font-medium tracking-[0.02em] whitespace-nowrap shrink-0 transition-colors hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFC83D]',
                      isActive ? 'text-[#FFC83D] font-semibold' : 'text-[#E7DFD5] hover:text-white',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              {session ? (
                <div className="hidden lg:flex items-center gap-2 text-xs text-[#574E47]">
                  <span className="max-w-[150px] truncate" title={session.email}>
                    {session.displayName ?? session.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="cursor-pointer underline underline-offset-4 hover:text-[#14100E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  className="hidden lg:inline text-xs font-medium text-[#574E47] hover:text-[#14100E] underline-offset-4 hover:underline"
                >
                  Sign in
                </Link>
              )}
              <Link
                to="/deals/new"
                className={buttonClasses('dark', 'sm', 'hidden sm:inline-flex gap-2.5 pr-2')}
              >
                <span>Create deal</span>
                <span className="h-6 w-6 rounded-full bg-[#FFC83D] text-[#14100E] inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="md:hidden h-10 w-10 inline-flex items-center justify-center rounded-full border-[1.5px] border-[#14100E] bg-white text-[#14100E] transition-colors duration-150 hover:bg-[#EFECE6] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {mobileMenuOpen ? (
              <motion.nav
                key="mobile-nav"
                aria-label="Mobile navigation"
                initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="md:hidden border-t border-[#DDD7CE] bg-white px-4 py-4 space-y-1.5"
              >
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-2.5 px-3.5 rounded-xl text-sm font-medium text-[#14100E] hover:bg-[#EFECE6] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  to="/deals/new"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClasses('primary', 'md', 'w-full mt-2')}
                >
                  Create deal
                </Link>
                <div className="pt-2 grid grid-cols-2 gap-2">
                  {session ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void handleSignOut();
                      }}
                      className="rounded-xl border-[1.5px] border-[#14100E] bg-white px-3 py-2.5 text-sm font-medium text-[#14100E] transition-colors duration-150 hover:bg-[#EFECE6] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
                    >
                      Sign out
                    </button>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl border-[1.5px] border-[#14100E] bg-white px-3 py-2.5 text-sm font-medium text-[#14100E] text-center transition-colors duration-150 hover:bg-[#EFECE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
                      >
                        Sign in
                      </Link>
                      <Link
                        to="/signup"
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl bg-[#14100E] px-3 py-2.5 text-sm font-medium text-white text-center transition-colors duration-150 hover:bg-[#2A2320] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14100E]"
                      >
                        Create account
                      </Link>
                    </>
                  )}
                </div>
              </motion.nav>
            ) : null}
          </AnimatePresence>
        </header>
      </div>

      <main className="flex-1 w-full">
        <motion.div
          key={pathname}
          initial={prefersReducedMotion ? false : { opacity: 0.72, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Gold-Framed White Footer with Monumental Bottom Wordmark */}
      <footer className="no-print holdly-accent-pattern border-t-2 border-[#14100E] py-10 sm:py-14 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto rounded-[28px] border-2 border-[#14100E] shadow-[0_8px_0_#14100E] bg-white overflow-hidden">
          {/* Upper Conversion Callout */}
          <div className="px-6 sm:px-10 py-14 sm:py-16 relative text-center">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.12em] text-[#574E47]">
              Testnet creator workspace
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E] mt-3 max-w-xl mx-auto leading-[1.05] text-balance">
              Create a scoped, protected handoff
            </h2>

            <div className="mt-7 flex justify-center">
              <Link to="/deals/new" className={buttonClasses('primary', 'lg', 'gap-3 pr-2.5')}>
                <span>Create a deal</span>
                <span className="h-7 w-7 rounded-full bg-[#14100E] text-[#FFC83D] inline-flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            </div>

            {/* Handwritten-style curved SVG annotation */}
            <div
              className="hidden md:flex flex-col items-start gap-1 absolute right-14 top-1/2 -translate-y-1/2 text-left pointer-events-none select-none"
              aria-hidden="true"
            >
              <span className="text-xs font-medium italic text-[#14100E] -rotate-6 max-w-[140px] leading-snug">
                Start with a scoped deal
              </span>
              <svg width="46" height="36" viewBox="0 0 46 36" fill="none" className="text-[#14100E] ml-2">
                <path
                  d="M28 2C34 14 26 26 6 28M6 28L13 22M6 28L12 34"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Directory + Disclaimer + Giant Holdly Wordmark */}
          <div className="bg-[#EFECE6] border-t-[1.5px] border-[#14100E] px-6 sm:px-10 pt-10">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8">
              <div className="md:col-span-5 space-y-2.5">
                <Link
                  to="/"
                  aria-label="Holdly home"
                  className="inline-block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14100E]"
                >
                  <HoldlyLogo size="sm" />
                </Link>
                <p className="text-sm font-semibold text-[#14100E]">{HOLDLY_TAGLINE}</p>
                <p className="text-sm text-[#574E47] max-w-sm leading-relaxed">
                  {HOLDLY_DESCRIPTOR} Create a scoped deal, share the terms, and submit an encrypted
                  deliverable after the payment hold and delivery bond are funded.
                </p>
              </div>

              <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
                <div className="space-y-2.5">
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] font-semibold">
                    Product
                  </p>
                  <ul className="space-y-2 text-[#14100E]">
                    <li>
                      <Link to="/" className="hover:underline underline-offset-4">
                        Overview
                      </Link>
                    </li>
                    <li>
                      <Link to="/deals/new" className="hover:underline underline-offset-4">
                        Create a deal
                      </Link>
                    </li>
                    <li>
                      <Link to="/dashboard" className="hover:underline underline-offset-4">
                        Creator dashboard
                      </Link>
                    </li>
                    <li>
                      <Link to="/login" className="hover:underline underline-offset-4">
                        Creator sign-in
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] font-semibold">
                    Client access
                  </p>
                  <ul className="space-y-2 text-[#14100E]">
                    <li>
                      <Link to="/d/tok-fjord-await" className="hover:underline underline-offset-4">
                        Client deal link
                      </Link>
                    </li>
                    <li>
                      <Link to="/d/tok-fjord-await/pay" className="hover:underline underline-offset-4">
                        Checkout preview
                      </Link>
                    </li>
                    <li>
                      <Link to="/deals/deal-sable/receipt" className="hover:underline underline-offset-4">
                        Sample receipt
                      </Link>
                    </li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] font-semibold">
                    Inspection tools
                  </p>
                  <ul className="space-y-2 text-[#14100E]">
                    <li>
                      <Link to="/demo" className="hover:underline underline-offset-4">
                        9-state gallery
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/d/tok-kite-delivered/status?preview=DELIVERED"
                        className="hover:underline underline-offset-4"
                      >
                        Client review view
                      </Link>
                    </li>
                    <li>
                      <Link to="/admin" className="hover:underline underline-offset-4">
                        Admin inspector
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="border-t border-[#14100E]/15 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#574E47]">
              <p>Testnet preview · No card checkout, payouts, or real-money transactions.</p>
              <p className="font-mono-tabular font-semibold whitespace-nowrap shrink-0 text-[#14100E]">
                {DEMO_CONVERSION_LABEL}
              </p>
            </div>

            <HoldlyFooterMonument />
          </div>
        </div>
      </footer>
    </div>
  );
}
