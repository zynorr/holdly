import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { getDealByToken } from '../features/deals/mock-data';
import { calculateDealFees, formatUsdFromCents } from '../features/deals/money';
import { LiveCheckoutPage } from './LiveCheckoutPage';

export function MockCheckoutPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const deal = getDealByToken(token);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  if (!deal) {
    return token ? (
      <LiveCheckoutPage token={token} />
    ) : (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-display text-4xl font-extrabold text-[#14100E]">Checkout link not found</h1>
        <Link to="/demo" className={buttonClasses('primary', 'md')}>
          Open demo state gallery
        </Link>
      </div>
    );
  }

  const fees = calculateDealFees(deal.amountUsdCents);
  const formattedTotalDue = formatUsdFromCents(fees.buyerTotalDueCents);

  const handleCheckoutSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Fixture-only checkout. API deals render LiveCheckoutPage with a real Fiber hold.
    setConfirmModalOpen(true);
  };

  const handleContinueToStatus = () => {
    setConfirmModalOpen(false);
    navigate(`/d/${deal.token}/status?preview=FUNDS_LOCKED`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <Link
        to={`/d/${deal.token}`}
        className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to deal overview</span>
      </Link>

      <div className="border-b border-[#CBC3B7] pb-6 space-y-1.5">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B45309]">
          Demo card — do not enter real card details
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E]">
          Checkout preview
        </h1>
        <p className="text-sm font-mono-tabular text-[#574E47]">
          {deal.title} · Paying {deal.creator.name} ({deal.creator.location})
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#B33F16]" aria-hidden="true" />
                <CardTitle>Demo payment method</CardTitle>
              </div>
              <span className="text-xs font-mono-tabular font-medium text-[#B45309]">
                Prefilled &amp; disabled
              </span>
            </div>
            <CardDescription>
              Demo card — do not enter real card details. No payment SDK or network request runs
              here.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {/* Tactile Demo Card Graphic */}
            <div className="rounded-xl bg-[#1C1714] text-white p-5 space-y-4 border-[1.5px] border-[#14100E]">
              <div className="flex items-center justify-between text-xs text-[#D8CEC2]">
                <span className="font-mono-tabular">HOLDLY DEMO CARD</span>
                <span className="font-mono-tabular text-[#FFC83D]">NO REAL CHARGE</span>
              </div>
              <p className="font-mono-tabular text-lg tracking-widest">4242 •••• •••• 4242</p>
              <div className="flex items-center justify-between text-xs text-[#E7DFD5]">
                <span>{deal.buyer.name}</span>
                <span className="font-mono-tabular">EXP 12/28</span>
              </div>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="demo-card-holder" className="block text-sm font-medium text-[#14100E]">
                  Cardholder name (demo)
                </label>
                <Input id="demo-card-holder" value={deal.buyer.name} disabled readOnly />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="demo-card-number" className="block text-sm font-medium text-[#14100E]">
                  Demo card number
                </label>
                <Input
                  id="demo-card-number"
                  value="4242 •••• •••• 4242"
                  className="font-mono-tabular"
                  disabled
                  readOnly
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="demo-card-exp" className="block text-sm font-medium text-[#14100E]">
                    Expiry
                  </label>
                  <Input id="demo-card-exp" value="12 / 28" className="font-mono-tabular" disabled readOnly />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="demo-card-cvc" className="block text-sm font-medium text-[#14100E]">
                    Security code
                  </label>
                  <Input id="demo-card-cvc" value="123" className="font-mono-tabular" disabled readOnly />
                </div>
              </div>

              <div className="pt-2">
                <DemoActionButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  wrapperClassName="w-full items-stretch"
                  demoHint="UI preview — no payment SDK, opens confirmation modal"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  <span>Simulate checkout · {formattedTotalDue}</span>
                </DemoActionButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 overflow-hidden">
          <CardHeader className="bg-[#1C1714] text-white py-4 border-b-[1.5px] border-[#14100E]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#FFC83D]" aria-hidden="true" />
              <CardTitle className="text-white text-base">Order summary</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />
            <p className="text-xs text-[#574E47] border-t border-dashed border-[#DDD7CE] pt-3">
              Held until delivery · 48-hour inspection · Refund if deadline passes without handoff.
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="UI preview — no card was charged"
        description={`This demo simulated locking ${formattedTotalDue} for "${deal.title}". No card network or Fiber invoice was called.`}
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3.5 text-xs text-[#574E47]">
            Next step routes you to the client status screen in the{' '}
            <span className="font-mono-tabular font-semibold text-[#14100E]">FUNDS_LOCKED</span> preview state.
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmModalOpen(false)}
              className={buttonClasses('outline', 'sm')}
            >
              Stay here
            </button>
            <button
              type="button"
              onClick={handleContinueToStatus}
              className={buttonClasses('primary', 'sm')}
            >
              Continue to deal status
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
