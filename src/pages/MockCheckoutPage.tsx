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

export function MockCheckoutPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const deal = getDealByToken(token);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Checkout link not found</h1>
        <Link to="/demo" className={buttonClasses('primary', 'md')}>
          Open demo state gallery
        </Link>
      </div>
    );
  }

  const fees = calculateDealFees(deal.amountUsdCents);
  const formattedTotalDue = formatUsdFromCents(fees.buyerTotalDueCents);
  const bondSummary = formatUsdFromCents(deal.bondAmountUsdCents);
  const nextPreviewState = deal.bondBps > 0 ? 'AWAITING_BOND' : 'FUNDS_LOCKED';

  const handleCheckoutSubmit = (event: FormEvent) => {
    event.preventDefault();
    // TODO(integration): Replace mock checkout modal with real payment + Fiber hold invoice flow after Gate 0.
    setConfirmModalOpen(true);
  };

  const handleContinueToStatus = () => {
    setConfirmModalOpen(false);
    navigate(`/d/${deal.token}/status?preview=${nextPreviewState}`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <Link
        to={`/d/${deal.token}`}
        className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to deal overview</span>
      </Link>

      <div className="border-b border-[#DCDCD8] pb-6 space-y-1.5">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#B45309]">
          [Demo card — do not enter real card details]
        </p>
        <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
          Mock client checkout
        </h1>
        <p className="text-sm font-mono-tabular text-[#535353]">
          {deal.title} · Paying {deal.creator.name} ({deal.creator.location})
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                <CardTitle>Demo payment method</CardTitle>
              </div>
              <span className="text-xs font-mono-tabular font-medium text-[#B45309]">
                [Prefilled &amp; disabled]
              </span>
            </div>
            <CardDescription>
              Demo card — do not enter real card details. No payment SDK or network request runs
              here.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {/* Tactile Demo Card Graphic */}
            <div className="rounded-[2px] bg-[#111111] text-white p-5 space-y-4 border border-[#111111]">
              <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
                <span className="font-mono-tabular">HOLDLY DEMO CARD</span>
                <span className="font-mono-tabular text-[#C4B5FD]">NO REAL CHARGE</span>
              </div>
              <p className="font-mono-tabular text-lg tracking-widest">4242 •••• •••• 4242</p>
              <div className="flex items-center justify-between text-xs text-[#D4D4D4]">
                <span>{deal.buyer.name}</span>
                <span className="font-mono-tabular">EXP 12/28</span>
              </div>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="demo-card-holder" className="block text-sm font-medium text-[#111111]">
                  Cardholder name (demo)
                </label>
                <Input id="demo-card-holder" value={deal.buyer.name} disabled readOnly />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="demo-card-number" className="block text-sm font-medium text-[#111111]">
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
                  <label htmlFor="demo-card-exp" className="block text-sm font-medium text-[#111111]">
                    Expiry
                  </label>
                  <Input id="demo-card-exp" value="12 / 28" className="font-mono-tabular" disabled readOnly />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="demo-card-cvc" className="block text-sm font-medium text-[#111111]">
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
                  <span>Pay {formattedTotalDue} (demo)</span>
                </DemoActionButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 overflow-hidden border-[#111111]">
          <CardHeader className="bg-[#111111] text-white py-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
              <CardTitle className="text-white text-base">Order summary</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <FeeBreakdown grossUsdCents={deal.amountUsdCents} mode="buyer" />
            {deal.bondBps > 0 ? (
              <div className="rounded-[2px] border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-3 text-xs text-[#5B21B6] flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  After this payment, {deal.creator.name} funds a {(deal.bondBps / 100).toFixed(0)}%
                  delivery bond of {bondSummary}. It is a separate hold, not part of your total, and
                  is returned when the work is delivered.
                </p>
              </div>
            ) : null}
            <p className="text-xs text-[#535353] border-t border-dashed border-[#DCDCD8] pt-3">
              Held until release · encrypted delivery · 48-hour inspection · refund plus bond if the
              delivery deadline is missed.
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="UI preview — no card was charged"
        description={`This demo simulated a hold for ${formattedTotalDue} for "${deal.title}". No card network or Fiber invoice was called.`}
      >
        <div className="space-y-4">
          <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3.5 text-xs text-[#535353]">
            Next step routes you to the client status screen in the{' '}
            <span className="font-mono-tabular font-semibold text-[#111111]">{nextPreviewState}</span>{' '}
            preview state.
            {deal.bondBps > 0
              ? ' The creator still has to fund the delivery bond before work starts.'
              : null}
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
