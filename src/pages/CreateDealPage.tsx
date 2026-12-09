import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { BondPanel } from '../components/holdly/BondPanel';
import { CopyLink } from '../components/holdly/CopyLink';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Textarea } from '../components/ui/input';
import {
  BOND_BPS_PRESETS,
  DEFAULT_BOND_BPS,
  calculateBondAmountCents,
  calculateVaultTotals,
} from '../features/deals/bond';
import {
  DEFAULT_DELIVERY_DAYS,
  getDemoAppUrl,
  RECOMMENDED_MAX_USD_CENTS,
  RECOMMENDED_MIN_USD_CENTS,
  REVIEW_WINDOW_HOURS,
} from '../features/deals/constants';
import {
  formatUsdFromCents,
  parseUsdInputToCents,
  validateNewDealInput,
  type NewDealValidationErrors,
} from '../features/deals/money';
import { cn } from '../lib/utils';

export function CreateDealPage() {
  const [title, setTitle] = useState('Brand identity for Northstar Studio');
  const [description, setDescription] = useState(
    'Logo suite, colour palette, typography rules, and 12-page brand usage guide delivered as Figma + SVG package.',
  );
  const [clientName, setClientName] = useState('Hannah Lindqvist — Northstar Studio');
  const [clientEmail, setClientEmail] = useState('hannah@northstar.example');
  const [amountUsd, setAmountUsd] = useState('750');
  const [deliveryDays, setDeliveryDays] = useState(String(DEFAULT_DELIVERY_DAYS));
  const [bondBps, setBondBps] = useState<number>(DEFAULT_BOND_BPS);
  const [errors, setErrors] = useState<NewDealValidationErrors>({});
  const [createdPreview, setCreatedPreview] = useState<{
    title: string;
    amountCents: number;
    link: string;
    bondCents: number;
  } | null>(null);

  const liveAmountCents = useMemo(() => {
    const parsed = parseUsdInputToCents(amountUsd);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [amountUsd]);

  const isOutsideRecommendedRange =
    liveAmountCents > 0 &&
    (liveAmountCents < RECOMMENDED_MIN_USD_CENTS || liveAmountCents > RECOMMENDED_MAX_USD_CENTS);

  const vaultTotals = useMemo(
    () => calculateVaultTotals(liveAmountCents, bondBps),
    [liveAmountCents, bondBps],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsedDays = Number(deliveryDays);
    const validation = validateNewDealInput({
      title,
      description,
      clientName,
      clientEmail,
      amountUsd,
      deliveryDays: Number.isFinite(parsedDays) ? Math.trunc(parsedDays) : 0,
    });

    if (!validation.valid || validation.parsedAmountCents === null) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    const demoUrl = `${getDemoAppUrl()}/d/demo-token`;
    // TODO(integration): POST deal payload to server & request Fiber RUSD hold invoice after Gate 0.
    setCreatedPreview({
      title: title.trim(),
      amountCents: validation.parsedAmountCents,
      link: demoUrl,
      bondCents: vaultTotals.bondAmountCents,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="border-b border-[#DCDCD8] pb-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#535353] hover:text-[#111111]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
        <h1 className="font-condensed uppercase text-4xl sm:text-5xl text-[#111111] mt-3">
          Create a demo deal link
        </h1>
        <p className="text-sm text-[#535353] mt-2">
          Scope deliverables, delivery timeline, and fee breakdown. No invoice is created in this
          UI preview.
        </p>
      </div>

      {createdPreview ? (
        <Card className="border-[#111111]">
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#059669] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] font-semibold text-[#059669]">
                  [UI preview — no invoice was created]
                </p>
                <CardTitle className="mt-1">Demo deal link ready: {createdPreview.title}</CardTitle>
                <CardDescription>
                  Share this placeholder link with your client to preview the checkout experience.
                  The creator bond is{' '}
                  {formatUsdFromCents(createdPreview.bondCents)} ({(bondBps / 100).toFixed(0)}%),
                  held separately from the client total.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            <CopyLink
              url={createdPreview.link}
              label="Placeholder client deal link"
              hint="UI preview — no invoice will be created"
            />

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/d/tok-fjord-await" className={buttonClasses('secondary', 'md')}>
                Open sample client view
              </Link>
              <button
                type="button"
                onClick={() => setCreatedPreview(null)}
                className={buttonClasses('outline', 'md')}
              >
                Edit deal form
              </button>
              <Link to="/dashboard" className={buttonClasses('ghost', 'md')}>
                Return to dashboard
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-dashed border-[#DCDCD8]">
            <CardTitle>Project scope &amp; terms</CardTitle>
            <CardDescription>
              Default example is $750.00. Optimized for $300–$1,000 creative projects.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="deal-title" className="block text-sm font-medium text-[#111111]">
                  Project title
                </label>
                <Input
                  id="deal-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Brand identity for Northstar Studio"
                />
                {errors.title ? (
                  <p role="alert" className="text-xs text-[#DC2626]">
                    {errors.title}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="deal-description" className="block text-sm font-medium text-[#111111]">
                  Deliverables description
                </label>
                <Textarea
                  id="deal-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="List exact files, formats, and revision scope"
                />
                {errors.description ? (
                  <p role="alert" className="text-xs text-[#DC2626]">
                    {errors.description}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="deal-client-name" className="block text-sm font-medium text-[#111111]">
                    Client name
                  </label>
                  <Input
                    id="deal-client-name"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client or company"
                  />
                  {errors.clientName ? (
                    <p role="alert" className="text-xs text-[#DC2626]">
                      {errors.clientName}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="deal-client-email" className="block text-sm font-medium text-[#111111]">
                    Client email
                  </label>
                  <Input
                    id="deal-client-email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="client@company.com"
                  />
                  {errors.clientEmail ? (
                    <p role="alert" className="text-xs text-[#DC2626]">
                      {errors.clientEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="deal-amount" className="block text-sm font-medium text-[#111111]">
                    Amount (USD)
                  </label>
                  <Input
                    id="deal-amount"
                    inputMode="decimal"
                    value={amountUsd}
                    onChange={(e) => setAmountUsd(e.target.value)}
                    placeholder="750"
                  />
                  {errors.amountUsd ? (
                    <p role="alert" className="text-xs text-[#DC2626]">
                      {errors.amountUsd}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="deal-deadline" className="block text-sm font-medium text-[#111111]">
                    Delivery deadline (days)
                  </label>
                  <Input
                    id="deal-deadline"
                    type="number"
                    min={1}
                    max={60}
                    value={deliveryDays}
                    onChange={(e) => setDeliveryDays(e.target.value)}
                  />
                  {errors.deliveryDays ? (
                    <p role="alert" className="text-xs text-[#DC2626]">
                      {errors.deliveryDays}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="deal-review-window" className="block text-sm font-medium text-[#111111]">
                    Review window
                  </label>
                  <Input
                    id="deal-review-window"
                    value={`${REVIEW_WINDOW_HOURS} hours (fixed)`}
                    disabled
                    readOnly
                  />
                  <p className="text-xs text-[#535353]">
                    Fixed 48h client review window on all demo deals.
                  </p>
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="block text-sm font-medium text-[#111111]">
                  Creator delivery bond
                </legend>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label="Delivery bond percentage"
                >
                  {BOND_BPS_PRESETS.map((preset) => {
                    const selected = bondBps === preset;
                    return (
                      <label
                        key={preset}
                        className={cn(
                          'cursor-pointer rounded-[2px] border px-3 py-2.5 text-center transition-colors',
                          selected
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : 'border-[#DCDCD8] bg-white text-[#111111] hover:border-[#111111]',
                        )}
                      >
                        <input
                          type="radio"
                          name="bond-bps"
                          value={preset}
                          checked={selected}
                          onChange={() => setBondBps(preset)}
                          className="sr-only"
                        />
                        <span className="block font-mono-tabular text-sm font-semibold">
                          {(preset / 100).toFixed(0)}%
                        </span>
                        <span
                          className={cn(
                            'block text-xs font-mono-tabular mt-0.5',
                            selected ? 'text-[#D4D4D4]' : 'text-[#535353]',
                          )}
                        >
                          {formatUsdFromCents(calculateBondAmountCents(liveAmountCents, preset))}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="rounded-[2px] bg-[#F5F3FF] border border-[#DDD6FE] px-3.5 py-3 text-xs text-[#5B21B6] flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    The bond is a second hold invoice funded by you, not added to the client’s
                    checkout. Deliver on time and it returns to you; miss the deadline and the client
                    receives {formatUsdFromCents(vaultTotals.buyerRefundPlusBondCents)} back in total.
                  </p>
                </div>
              </fieldset>

              <div className="rounded-[2px] bg-[#F5F5F5] border border-[#DCDCD8] p-3.5 flex items-start gap-2.5 text-xs text-[#535353]">
                <Info className="h-4 w-4 text-[#6D28D9] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  {isOutsideRecommendedRange
                    ? 'Note: This demo is optimized for $300–$1,000 projects, though other positive amounts are still accepted.'
                    : 'This demo is optimized for $300–$1,000 creative projects.'}
                </p>
              </div>

              <div className="pt-2">
                <DemoActionButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  demoHint="UI preview — no invoice will be created"
                >
                  Create demo deal link
                </DemoActionButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-5 space-y-4">
          <Card className="overflow-hidden border-[#111111]">
            <CardHeader className="bg-[#111111] text-white py-5">
              <p className="text-xs font-mono-tabular uppercase tracking-[0.08em] text-[#A3A3A3]">
                [Demo fee preview]
              </p>
              <CardTitle className="text-white mt-0.5">Fee breakdown</CardTitle>
              <CardDescription className="text-[#D4D4D4]">
                Recalculates from your USD amount. All fees apply to the gross project amount.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <FeeBreakdown grossUsdCents={liveAmountCents} mode="full" includeCashout showAllocationBar />
            </CardContent>
          </Card>

          <BondPanel
            grossUsdCents={liveAmountCents}
            bondBps={bondBps}
            bondState="NONE"
            bondInvoiceState={null}
            bondFundingDeadlineIso={null}
            deliveryKeyCommitment={null}
            deliveryKeyState="PENDING"
          />
        </div>
      </div>
    </div>
  );
}
