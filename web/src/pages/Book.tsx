import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api, type Booking, type Service, type Slot } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { cn, digits, formatDate, formatMoney, formatNumber, formatTime } from '../lib/utils';
import { Button, Card, Input, SectionTitle } from '../components/ui';

function isoDate(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}


/** The booking in progress, kept while the customer signs in and comes back. */
type Draft = { step: number; serviceSlug: string | null; date: string; startsAt: string | null; offerCode: string; notes: string; redeemPoints: number };
const DRAFT_KEY = 'fb.booking-draft';

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft;
    if (!parsed || typeof parsed !== 'object' || !parsed.date) return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* storage can be blocked */ }
}

export function Book() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, reload } = useAuth();
  const { t, lang, pick, locale, errorText } = useLang();

  const steps = [t('book.step.service'), t('book.step.time'), t('book.step.confirm')];

  const draft = useRef<Draft | null>(readDraft());
  const initialStep = draft.current ? draft.current.step : params.get('step') === '1' ? 1 : 0;
  const [step, setStep] = useState(initialStep);
  const [service, setService] = useState<Service | null>(null);
  const [date, setDate] = useState(() => draft.current?.date ?? isoDate(new Date(Date.now() + 2 * 864e5)));
  // A customer who signed in mid-booking comes back to the slot they had picked.
  const [slot, setSlot] = useState<Slot | null>(() => {
    const at = draft.current?.startsAt;
    if (!at) return null;
    const label = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at));
    return { startsAt: at, label, available: true };
  });
  const [offerCode, setOfferCode] = useState(draft.current?.offerCode ?? (params.get('offer') ?? '').toUpperCase());
  const [notes, setNotes] = useState(draft.current?.notes ?? '');
  const [created, setCreated] = useState<Booking | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(draft.current?.redeemPoints ?? 0);

  const services = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });

  const preselect = params.get('service') ?? draft.current?.serviceSlug ?? null;
  const chosen = useMemo(() => service ?? services.data?.services.find((s) => s.slug === preselect) ?? null, [service, services.data, preselect]);

  // Keep the draft up to date so signing in and coming back finds the same visit.
  useEffect(() => {
    if (created) return;
    const next: Draft = { step, serviceSlug: chosen?.slug ?? null, date, startsAt: slot?.startsAt ?? null, offerCode, notes, redeemPoints };
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(next)); } catch { /* storage can be blocked */ }
  }, [step, chosen?.slug, date, slot?.startsAt, offerCode, notes, redeemPoints, created]);


  const availability = useQuery({
    queryKey: ['availability', chosen?.slug, date],
    queryFn: () => api.get<{ slots: Slot[]; closed: boolean; reason: string | null }>(`/availability?date=${date}&serviceSlug=${chosen!.slug}`),
    enabled: Boolean(chosen) && step === 1,
  });


  const loyalty = useQuery({
    queryKey: ['loyalty'],
    queryFn: () => api.get<{ points: number; pointValue: string; valueEgp: string }>('/loyalty'),
    enabled: Boolean(user),
  });

  type Quote = {
    original: string;
    offer: { code: string; title: string; discount: string } | null;
    offerError: string | null;
    pointsDiscount: string;
    redeemPoints: number;
    total: string;
  };

  // The server prices the visit, so the checkout shows the same numbers the
  // booking will be written with, offer and points included.
  const quote = useQuery({
    queryKey: ['quote', chosen?.slug, offerCode, redeemPoints],
    queryFn: () => api.get<Quote>(`/quote?serviceSlug=${chosen!.slug}${offerCode ? `&offerCode=${encodeURIComponent(offerCode)}` : ''}${redeemPoints > 0 ? `&redeemPoints=${redeemPoints}` : ''}`),
    enabled: Boolean(chosen) && step === 2,
  });

  // Real openings for this service, straight from the calendar.
  const suggestions = useQuery({
    queryKey: ['suggestions', chosen?.slug],
    queryFn: () => api.get<{ nextOpenings: { date: string; dayLabel: string; label: string; startsAt: string }[]; quietestWindow: { weekday: string; fromHour: number; toHour: number; bookings: number } | null; basedOn: { bookingsConsidered: number; daysScanned: number } }>(`/suggestions?serviceSlug=${chosen?.slug ?? ''}`),
    enabled: Boolean(chosen),
  });

  // Never park the customer on a closed day: walk forward until the shop is open.
  const skipped = useRef(0);
  useEffect(() => {
    if (!availability.data?.closed || skipped.current > 7) return;
    skipped.current += 1;
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    setDate(isoDate(next));
  }, [availability.data, date]);

  const booking = useMutation({
    mutationFn: () =>
      api.post<{ booking: Booking }>('/bookings', {
        serviceSlug: chosen!.slug,
        startsAt: slot!.startsAt,
        offerCode: offerCode.trim() || undefined,
        notes: notes.trim() || undefined,
        redeemPoints: redeemPoints > 0 ? redeemPoints : undefined,
      }),
    onSuccess: async (res) => {
      setCreated(res.booking);
      setStep(2);
      clearDraft();
      // Keep the account summary honest: the slot count, the history and any points
      // spent on this booking all move the moment it is held.
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bookings'] }),
        qc.invalidateQueries({ queryKey: ['loyalty'] }),
        qc.invalidateQueries({ queryKey: ['availability'] }),
      ]);
      void reload();
    },
  });

  const dates = Array.from({ length: 10 }, (_, i) => new Date(Date.now() + (i + 1) * 864e5));

  // The server sends "Today", "Tomorrow" and weekday names in English; the page says
  // them in whichever language the customer picked.
  const dayWord = (label: string) => {
    const key = `day.${label.toLowerCase()}`;
    const said = t(key);
    return said === key ? label : said;
  };

  if (created) {
    return (
      <section className="mx-auto max-w-2xl px-5 pb-24 pt-32">
        <Card className="text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-brass text-ink"><Check /></div>
          <p className="font-display text-3xl">{t('book.bookedTitle')}</p>
          <p className="mt-2 text-muted">{t('book.bookedLine', { reference: created.reference, date: formatDate(created.startsAt, lang), time: formatTime(created.startsAt, lang) })}</p>
          <p className="mt-1 text-sm text-muted">{pick(created.service.nameEn, created.service.nameAr)} · {formatMoney(created.priceTotal, created.currency, lang)}</p>
          {Number(created.discountAmount) > 0 ? (
            <p className="mt-1 text-sm text-brass">
              {t('book.saved', { total: formatMoney(created.priceOriginal, created.currency, lang), discount: formatMoney(created.discountAmount, created.currency, lang) })}
            </p>
          ) : null}
          <div className="mt-8 flex justify-center gap-3">
            <Button onClick={() => navigate('/account')}>{t('book.myBookings')}</Button>
            <Button variant="ghost" onClick={() => { setCreated(null); setStep(0); setSlot(null); clearDraft(); }}>{t('book.bookAnother')}</Button>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-5 pb-24 pt-32">
      <SectionTitle kicker={t('book.kicker')} title={t('book.title')} lead={t('book.lead')} />
      {offerCode ? (
        <div className="mb-6 inline-flex items-center gap-3 rounded-full border border-brass/40 bg-brass/10 px-4 py-2 text-sm">
          <span className="text-brass">{t('book.offerApplied', { code: offerCode })}</span>
          <button type="button" className="text-xs text-muted underline underline-offset-4" onClick={() => setOfferCode('')}>{t('book.remove')}</button>
        </div>
      ) : null}

      <ol className="mb-8 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-muted">
        {steps.map((s, i) => (
          <li key={s} className={cn('flex items-center gap-2', i === step && 'text-brass')}>
            <span className={cn('flex h-6 w-6 items-center justify-center rounded-full border', i <= step ? 'border-brass text-brass' : 'border-cream/20')}>{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3">
          {services.data?.services.map((s) => (
            <button
              key={s.id}
              onClick={() => { setService(s); setStep(1); }}
              className={cn('card flex items-center justify-between gap-4 text-start transition hover:border-brass/60', chosen?.id === s.id && 'border-brass')}
            >
              <span>
                <span className="block font-display text-xl">{pick(s.nameEn, s.nameAr)}</span>
                <span className="text-sm text-muted">{formatNumber(s.durationMinutes, lang)} {t('services.minutes')} · {pick(s.descriptionEn, s.descriptionAr)}</span>
              </span>
              <span className="whitespace-nowrap font-display text-lg text-brass">{formatMoney(s.price, 'EGP', lang)}</span>
            </button>
          ))}
          {services.isError && <Card>{t('home.menuError')}</Card>}
        </div>
      )}

      {step === 1 && chosen && (
        <>
          {suggestions.data && suggestions.data.nextOpenings.length > 0 && (
            <div className="mb-6 rounded-2xl border border-brass/25 bg-brass/5 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-brass">{t('book.soonest')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions.data.nextOpenings.map((o) => (
                  <button
                    key={o.startsAt}
                    type="button"
                    onClick={() => { setDate(o.date); setSlot({ startsAt: o.startsAt, label: o.label, available: true } as Slot); }}
                    className="rounded-full border border-cream/15 px-4 py-2 text-sm hover:border-brass hover:text-brass"
                  >
                    {dayWord(o.dayLabel)} · {digits(o.label, lang)}
                  </button>
                ))}
              </div>
              {suggestions.data.quietestWindow ? (
                <p className="mt-3 text-xs text-muted">
                  {t('book.quietest', {
                    weekday: dayWord(suggestions.data.quietestWindow.weekday),
                    from: digits(`${String(suggestions.data.quietestWindow.fromHour).padStart(2, '0')}:00`, lang),
                    to: digits(`${String(suggestions.data.quietestWindow.toHour).padStart(2, '0')}:00`, lang),
                    count: suggestions.data.basedOn.bookingsConsidered,
                  })}
                </p>
              ) : null}
            </div>
          )}
          <div>
            <p className="mb-4 text-sm text-muted">{pick(chosen.nameEn, chosen.nameAr)} · {formatNumber(chosen.durationMinutes, lang)} {t('services.minutes')}</p>
            <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
              {dates.map((d) => {
                const value = isoDate(d);
                const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'Africa/Cairo' }).format(d);
                return (
                  <button
                    key={value}
                    onClick={() => { setDate(value); setSlot(null); }}
                    className={cn('min-w-[74px] rounded-xl border px-3 py-3 text-center text-sm transition', value === date ? 'border-brass bg-brass/10 text-brass' : 'border-cream/10 text-muted hover:border-cream/30')}
                  >
                    <span className="block text-xs uppercase tracking-wide">{weekday}</span>
                    <span className="block font-display text-lg text-cream">{new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'Africa/Cairo' }).format(d)}</span>
                  </button>
                );
              })}
            </div>

            {availability.isLoading && <Card>{t('book.checking')}</Card>}
            {availability.data?.closed && <Card>{t('book.closed')}</Card>}
            {availability.data && !availability.data.closed && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {availability.data.slots.map((s) => (
                  <button
                    key={s.startsAt}
                    disabled={!s.available}
                    onClick={() => setSlot(s)}
                    className={cn(
                      'rounded-lg border py-2 text-sm transition',
                      slot?.startsAt === s.startsAt ? 'border-brass bg-brass text-ink' : 'border-cream/10 text-cream/80 hover:border-brass/50',
                      !s.available && 'cursor-not-allowed border-cream/5 text-muted/30 line-through hover:border-cream/5',
                    )}
                  >
                    {digits(s.label, lang)}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-8 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(0)}><ArrowLeft size={16} className="rtl-flip" /> {t('book.back')}</Button>
              <Button disabled={!slot} className="disabled:cursor-not-allowed disabled:opacity-40" onClick={() => setStep(2)}>{t('book.continue')} <ArrowRight size={16} className="rtl-flip" /></Button>
            </div>
          </div>
        </>
      )}

      {step === 2 && chosen && slot && (
        <Card>
          <p className="font-display text-2xl">{pick(chosen.nameEn, chosen.nameAr)}</p>
          <p className="mt-1 text-muted">{formatDate(date, lang)} · {digits(slot.label, lang)} · {formatNumber(chosen.durationMinutes, lang)} {t('services.minutes')}</p>
          {offerCode && quote.data?.offer ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-brass/40 bg-brass/10 px-4 py-3">
              <span className="text-sm text-brass">{t('book.offerApplied', { code: quote.data.offer.code })}</span>
              <span className="text-sm text-muted">{quote.data.offer.title}</span>
              <button type="button" className="ms-auto text-xs text-muted underline underline-offset-4" onClick={() => setOfferCode('')}>{t('book.remove')}</button>
            </div>
          ) : null}

          <div className="mt-4 space-y-1 rounded-xl border border-cream/10 bg-coal/60 p-4 text-sm">
            <div className="flex justify-between"><span className="text-muted">{t('book.service')}</span><span>{formatMoney(quote.data?.original ?? chosen.price, 'EGP', lang)}</span></div>
            {quote.data?.offer ? (
              <div className="flex justify-between text-brass"><span>{t('offers.code')} {quote.data.offer.code}</span><span>−{formatMoney(quote.data.offer.discount, 'EGP', lang)}</span></div>
            ) : null}
            {quote.data && Number(quote.data.pointsDiscount) > 0 ? (
              <div className="flex justify-between text-brass"><span>{t('book.points', { points: quote.data.redeemPoints })}</span><span>−{formatMoney(quote.data.pointsDiscount, 'EGP', lang)}</span></div>
            ) : null}
            <div className="mt-2 flex justify-between border-t border-cream/10 pt-2 font-display text-xl"><span>{t('book.total')}</span><span className="text-brass">{formatMoney(quote.data?.total ?? chosen.price, 'EGP', lang)}</span></div>
          </div>

          <div className="mt-6 grid gap-3">
            <label className="text-sm text-muted">
              {t('book.offerCode')}
              <Input className="mt-2" value={offerCode} onChange={(e) => setOfferCode(e.target.value.toUpperCase())} placeholder="FIRST20" dir="ltr" />
            </label>
            {quote.data?.offerError ? <p className="text-sm text-red-300">{quote.data.offerError}</p> : null}
            {user && (loyalty.data?.points ?? 0) > 0 ? (
              <label className="text-sm text-muted">
                {t('book.usePoints', { points: loyalty.data?.points ?? 0, value: formatMoney(loyalty.data?.valueEgp ?? '0', 'EGP', lang) })}
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={loyalty.data?.points ?? 0}
                    step={10}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(Number(e.target.value))}
                    className="w-full accent-brass"
                  />
                  <span className="w-24 text-end text-sm text-brass">{t('book.pointsShort', { points: redeemPoints })}</span>
                </div>
              </label>
            ) : null}
            <label className="text-sm text-muted">
              {t('book.notes')}
              <Input className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('book.notesPlaceholder')} />
            </label>
          </div>

          {booking.isError && <p className="mt-4 text-sm text-red-400">{errorText(booking.error)}</p>}

          <div className="mt-8 flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(1)}><ArrowLeft size={16} className="rtl-flip" /> {t('book.back')}</Button>
            {user ? (
              <Button onClick={() => booking.mutate()} disabled={booking.isPending}>{booking.isPending ? t('book.holding') : t('book.confirm')}</Button>
            ) : (
              <Link to={`/login?next=/book`}><Button>{t('book.signInToConfirm')}</Button></Link>
            )}
          </div>
        </Card>
      )}
    </section>
  );
}
