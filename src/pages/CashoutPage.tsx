import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Smartphone } from 'lucide-react';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { Money } from '../components/holdly/Money';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import {
  CREATOR_CASHOUT_FEE_BPS,
  CREATOR_ESCROW_FEE_BPS,
  DEMO_CONVERSION_LABEL,
} from '../features/deals/constants';
import { getDealById, MOCK_DEALS } from '../features/deals/mock-data';
import { calculateDealFees, formatBpsPercent, formatUsdFromCents } from '../features/deals/money';

export function CashoutPage() {
  const { id } = useParams();
  const deal = id === 'demo-750' ? MOCK_DEALS[0] : getDealById(id);
  const [phone, setPhone] = useState('+254 712 000 123');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  if (!deal) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <h1 className="font-condensed uppercase text-4xl text-[#111111]">Deal not found</h1>
        <Link to="/dashboard" className={buttonClasses('primary', 'md')}>
          Back to dashboard
        </Link>
      </div>
    );
  }

  const fees = calculateDealFees(deal.amountUsdCents);
  const exampleFees = calculateDealFees(75_000);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = phone.trim();
    if (trimmed.length < 9) {
      setPhoneError('Enter a mock Kenyan mobile number (e.g. +254 712 000 123).');
      return;
    }
    setPhoneError(null);
    // TODO(integration): Replace with real M-Pesa B2C payout provider after Gate 0.
    setSubmittedRef(`MPESA-DEMO-${deal.id.replace('deal-', '').toUpperCase()}-8492`);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/deals/${deal.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to deal</span>
        </Link>
        {deal.amountUsdCents !== 75_000 ? (
          <Link to="/deals/deal-northstar/cashout" className="text-xs font-mono-tabular font-medium text-[#6D28D9] hover:underline">
            View {formatUsdFromCents(exampleFees.grossUsdCents)} example (
            {formatUsdFromCents(exampleFees.creatorNetAfterEscrowCents)} →{' '}
            {formatUsdFromCents(exampleFees.creatorNetAfterCashoutCents)})
          </Link>
        ) : null}
      </div>

      <div className="border-b border-[#DCDCD8] pb-6 space-y-1.5">
        <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#6D28D9]">
          [No real M-Pesa transaction · UI preview only]
        </p>
        <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111]">
          Mock M-Pesa cash-out
        </h1>
        <p className="text-sm font-mono-tabular text-[#535353]">
          {deal.title} · Amounts shown in USD ({DEMO_CONVERSION_LABEL}).
        </p>
      </div>

      <Card className="overflow-hidden border-[#111111]">
        <CardHeader className="bg-[#111111] text-white py-4">
          <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#A3A3A3]">
            [Payout sheet (USD mock)]
          </p>
          <CardTitle className="text-white mt-0.5">Payout calculation</CardTitle>
        </CardHeader>
        <CardContent className="pt-6 space-y-3.5 text-sm">
          <div className="flex items-baseline justify-between">
            <span className="text-[#535353]">Creator net after {formatBpsPercent(CREATOR_ESCROW_FEE_BPS)} escrow fee</span>
            <span className="ledger-leader" aria-hidden="true" />
            <Money
              amountUsdCents={fees.creatorNetAfterEscrowCents}
              amountRusdBaseUnits={fees.creatorNetAfterEscrowRusdBaseUnits}
              showRusd
              className="items-end font-semibold text-[#111111]"
            />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-[#535353]">M-Pesa cash-out fee ({formatBpsPercent(CREATOR_CASHOUT_FEE_BPS)} of gross)</span>
            <span className="ledger-leader" aria-hidden="true" />
            <span className="font-mono-tabular text-[#535353]">
              −<Money amountUsdCents={fees.creatorCashoutFeeCents} className="inline" />
            </span>
          </div>
          <div className="border-t border-dashed border-[#DCDCD8] pt-3.5 flex items-baseline justify-between">
            <span className="font-semibold text-[#111111]">Net mock M-Pesa payout (USD)</span>
            <span className="ledger-leader" aria-hidden="true" />
            <Money
              amountUsdCents={fees.creatorNetAfterCashoutCents}
              className="text-xl font-semibold text-[#059669]"
            />
          </div>
          <p className="text-xs text-[#535353] pt-1">
            No real M-Pesa transaction. {DEMO_CONVERSION_LABEL}.
          </p>
        </CardContent>
      </Card>

      {submittedRef ? (
        <Card className="border-[#059669]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8] bg-[#ECFDF5]/60">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#059669] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-mono-tabular font-semibold uppercase tracking-wider text-[#059669]">
                  [No real M-Pesa transaction]
                </p>
                <CardTitle className="mt-1">Simulated cash-out recorded</CardTitle>
                <CardDescription>
                  UI preview — no RUSD was debited and no mobile money transfer occurred.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5 space-y-4 text-sm">
            <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-4 space-y-2">
              <div className="flex justify-between gap-4">
                <span className="text-[#535353]">Mock reference</span>
                <span className="font-mono-tabular font-medium text-[#111111]">{submittedRef}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#535353]">Destination number (mock)</span>
                <span className="font-mono-tabular text-[#111111]">{phone}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#535353]">Simulated payout amount</span>
                <Money amountUsdCents={fees.creatorNetAfterCashoutCents} className="font-semibold text-[#059669]" />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to={`/deals/${deal.id}/receipt`} className={buttonClasses('outline', 'md')}>
                View deal receipt
              </Link>
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className={buttonClasses('ghost', 'md')}
              >
                Reset preview
              </button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
              <CardTitle>Destination mobile number (mock)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="mpesa-phone" className="block text-sm font-medium text-[#111111]">
                  Mock M-Pesa phone number
                </label>
                <Input
                  id="mpesa-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 712 000 123"
                />
                {phoneError ? (
                  <p role="alert" className="text-xs text-[#DC2626]">
                    {phoneError}
                  </p>
                ) : null}
              </div>

              <DemoActionButton
                type="submit"
                variant="primary"
                size="lg"
                demoHint="No real M-Pesa transaction — UI preview only"
              >
                Send to M-Pesa (demo)
              </DemoActionButton>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
