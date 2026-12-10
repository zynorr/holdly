import { useMemo, useState, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Info } from 'lucide-react';
import { CopyLink } from '../components/holdly/CopyLink';
import { DemoActionButton } from '../components/holdly/DemoActionButton';
import { FeeBreakdown } from '../components/holdly/FeeBreakdown';
import { buttonClasses } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Textarea } from '../components/ui/input';
import {
  DEFAULT_DELIVERY_DAYS,
  getDemoAppUrl,
  RECOMMENDED_MAX_USD_CENTS,
  RECOMMENDED_MIN_USD_CENTS,
  REVIEW_WINDOW_HOURS,
} from '../features/deals/constants';
import {
  parseUsdInputToCents,
  validateNewDealInput,
  type NewDealValidationErrors,
} from '../features/deals/money';
import { createDealDraft, hasCreatorAccess } from '../lib/api';

export function CreateDealPage() {
  const [title, setTitle] = useState('Brand identity for Northstar Studio');
  const [description, setDescription] = useState(
    'Logo suite, colour palette, typography rules, and 12-page brand usage guide delivered as Figma + SVG package.',
  );
  const [clientName, setClientName] = useState('Hannah Lindqvist — Northstar Studio');
  const [clientEmail, setClientEmail] = useState('hannah@northstar.example');
  const [amountUsd, setAmountUsd] = useState('25');
  const [deliveryDays, setDeliveryDays] = useState(String(DEFAULT_DELIVERY_DAYS));
  const [errors, setErrors] = useState<NewDealValidationErrors>({});
  const [createdPreview, setCreatedPreview] = useState<{
    title: string;
    amountCents: number;
    link: string;
    publicId: string;
    live: boolean;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiAccess, setApiAccess] = useState<'checking' | 'live' | 'preview'>('checking');

  useEffect(() => {
    let cancelled = false;
    hasCreatorAccess()
      .then((allowed) => {
        if (!cancelled) setApiAccess(allowed ? 'live' : 'preview');
      })
      .catch(() => {
        if (!cancelled) setApiAccess('preview');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const liveAmountCents = useMemo(() => {
    const parsed = parseUsdInputToCents(amountUsd);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [amountUsd]);

  const isOutsideRecommendedRange =
    liveAmountCents > 0 &&
    (liveAmountCents < RECOMMENDED_MIN_USD_CENTS || liveAmountCents > RECOMMENDED_MAX_USD_CENTS);

  const handleSubmit = async (event: FormEvent) => {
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
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      if (apiAccess === 'live') {
        const result = await createDealDraft({
          title: title.trim(),
          description: description.trim(),
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          amountUsd: amountUsd.trim(),
          deliveryDays: parsedDays,
        });
        setCreatedPreview({
          title: result.deal.title,
          amountCents: validation.parsedAmountCents,
          link: `${getDemoAppUrl()}/d/${result.deal.publicId}#k=${result.buyerToken}`,
          publicId: result.deal.publicId,
          live: true,
        });
      } else {
        setCreatedPreview({
          title: title.trim(),
          amountCents: validation.parsedAmountCents,
          link: `${getDemoAppUrl()}/d/demo-token`,
          publicId: 'demo-token',
          live: false,
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to create the deal right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="border-b border-[#DDD7CE] pb-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#574E47] hover:text-[#14100E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-[#14100E] mt-3">
          Create a deal link
        </h1>
        <p className="text-sm text-[#574E47] mt-2">
          Define the project scope, deadline, and fee calculation. With a creator session, submission
          persists a draft; it does not create a payment invoice.
        </p>
      </div>

      {createdPreview ? (
        <Card>
          <CardHeader className="border-b border-dashed border-[#DDD7CE] bg-[#E7F6EE]/70 rounded-t-2xl">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#146C43] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] font-semibold text-[#146C43]">
                  {createdPreview.live ? 'API draft created' : 'Local preview — no invoice was created'}
                </p>
                  <CardTitle className="mt-1">
                  {createdPreview.live ? 'API draft link ready' : 'Local preview link ready'}: {createdPreview.title}
                </CardTitle>
                <CardDescription>
                  {createdPreview.live
                    ? 'Saved by the API. This link carries the buyer capability and is shown once — prepare the payment hold before you share it.'
                    : 'This local fixture link is for reviewing the product flow; it does not create a persisted deal.'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            <CopyLink
              url={createdPreview.link}
               label={createdPreview.live ? 'API public deal link' : 'Local fixture link'}
               hint={createdPreview.live ? 'Buyer access is embedded after # — shown once. Prepare the payment hold before sharing.' : 'Local preview only'}
            />

            <div className="flex flex-wrap items-center gap-3">
              {createdPreview.live ? (
                <a href={createdPreview.link} className={buttonClasses('primary', 'md')}>
                  Open public client view
                </a>
              ) : (
                <Link to="/d/tok-fjord-await" className={buttonClasses('primary', 'md')}>
                  Open public client view
                </Link>
              )}
              {createdPreview.live ? (
                <Link
                  to={`/deals/${createdPreview.publicId}`}
                  className={buttonClasses('outline', 'md')}
                >
                  Open creator detail
                </Link>
              ) : null}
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
          <CardHeader className="border-b border-dashed border-[#DDD7CE]">
            <CardTitle>Project scope &amp; terms</CardTitle>
            <CardDescription>
              Enter the agreed scope, amount, and deadline. The fee panel updates from the amount.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="deal-title" className="block text-sm font-medium text-[#14100E]">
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
                <label htmlFor="deal-description" className="block text-sm font-medium text-[#14100E]">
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
                  <label htmlFor="deal-client-name" className="block text-sm font-medium text-[#14100E]">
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
                  <label htmlFor="deal-client-email" className="block text-sm font-medium text-[#14100E]">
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
                  <label htmlFor="deal-amount" className="block text-sm font-medium text-[#14100E]">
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
                  <label htmlFor="deal-deadline" className="block text-sm font-medium text-[#14100E]">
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
                  <label htmlFor="deal-review-window" className="block text-sm font-medium text-[#14100E]">
                    Review window
                  </label>
                  <Input
                    id="deal-review-window"
                    value={`${REVIEW_WINDOW_HOURS} hours (fixed)`}
                    disabled
                    readOnly
                  />
                  <p className="text-xs text-[#574E47]">
                    A 48-hour review window is recorded; if the buyer does not act, the payment releases automatically after it.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F8F7F4] border border-[#CBC3B7] p-3.5 flex items-start gap-2.5 text-xs text-[#574E47]">
                <Info className="h-4 w-4 text-[#B33F16] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  {isOutsideRecommendedRange
                    ? 'Amounts outside the common $300–$1,000 range are accepted. The shared testnet wallet only covers small demo amounts, so keep test deals modest.'
                    : 'Use an amount that matches the agreed project scope.'}
                </p>
              </div>

              {submitError ? (
                <p role="alert" className="rounded-xl border border-[#F5C7A9] bg-[#FFF0E5] px-3.5 py-3 text-xs text-[#9A3412]">
                  {submitError}
                </p>
              ) : null}

              <div className="pt-2">
                <DemoActionButton
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isSubmitting || apiAccess === 'checking'}
                  demoHint={
                    apiAccess === 'checking'
                      ? 'Checking creator session…'
                      : apiAccess === 'live'
                        ? 'Creates a saved API draft; the payment hold is prepared on the next screen'
                        : 'Local preview — no invoice will be created'
                  }
                >
                  {apiAccess === 'checking'
                    ? 'Checking creator access…'
                    : isSubmitting
                      ? 'Creating draft…'
                      : apiAccess === 'live'
                        ? 'Create API draft'
                        : 'Create local preview'}
                </DemoActionButton>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 overflow-hidden">
          <CardHeader className="bg-[#1C1714] text-white py-5 border-b-[1.5px] border-[#14100E]">
            <p className="text-xs font-mono-tabular uppercase tracking-[0.06em] text-[#FFC83D]">
              Live settlement preview
            </p>
            <CardTitle className="text-white mt-0.5">Live fee breakdown</CardTitle>
            <CardDescription className="text-[#D8CEC2]">
              Updates automatically from your USD amount. All basis points apply to the gross project
              amount.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <FeeBreakdown grossUsdCents={liveAmountCents} mode="full" showAllocationBar />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
