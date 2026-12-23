import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api, type Booking, type Service, type Slot } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn, formatMoney } from '../lib/utils';
import { Button, Card, Input, SectionTitle } from '../components/ui';

const steps = ['Service', 'Date & time', 'Confirm'];

function isoDate(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function Book() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const initialStep = params.get('step') === '1' ? 1 : 0;
  const [step, setStep] = useState(initialStep);
  const [service, setService] = useState<Service | null>(null);
  const [date, setDate] = useState(() => isoDate(new Date(Date.now() + 2 * 864e5)));
  const [slot, setSlot] = useState<Slot | null>(null);
  const [offerCode, setOfferCode] = useState((params.get('offer') ?? '').toUpperCase());
  const [notes, setNotes] = useState('');
  const [created, setCreated] = useState<Booking | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(0);

  const services = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });

  const preselect = params.get('service');
  const chosen = useMemo(() => service ?? services.data?.services.find((s) => s.slug === preselect) ?? null, [service, services.data, preselect]);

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
    onSuccess: (res) => { setCreated(res.booking); setStep(2); },
  });

  const dates = Array.from({ length: 10 }, (_, i) => new Date(Date.now() + (i + 1) * 864e5));

  if (created) {
    return (
      <section className="mx-auto max-w-2xl px-5 pb-24 pt-32">
        <Card className="text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-brass text-ink"><Check /></div>
          <p className="font-display text-3xl">You are in the book.</p>
          <p className="mt-2 text-muted">Booking {created.reference} · {created.date} at {created.time}</p>
          <p className="mt-1 text-sm text-muted">{created.service.nameEn} · {formatMoney(created.priceTotal, created.currency)}</p>
          {Number(created.discountAmount) > 0 ? (
            <p className="mt-1 text-sm text-brass">
              {formatMoney(created.priceOriginal, created.currency)} minus {formatMoney(created.discountAmount, created.currency)} in offers and points
            </p>
          ) : null}
          <div className="mt-8 flex justify-center gap-3">
            <Button onClick={() => navigate('/account')}>My bookings</Button>
            <Button variant="ghost" onClick={() => { setCreated(null); setStep(0); setSlot(null); }}>Book another</Button>
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Booking" title="Pick a chair, pick a time" lead="The slot is held the moment you confirm. Cancel free up to 12 hours before." />
      {offerCode ? (
        <div className="mb-6 inline-flex items-center gap-3 rounded-full border border-brass/40 bg-brass/10 px-4 py-2 text-sm">
          <span className="text-brass">Offer {offerCode} is applied</span>
          <button type="button" className="text-xs text-muted underline underline-offset-4" onClick={() => setOfferCode('')}>remove</button>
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
              className={cn('card flex items-center justify-between text-left transition hover:border-brass/60', chosen?.id === s.id && 'border-brass')}
            >
              <span>
                <span className="block font-display text-xl">{s.nameEn}</span>
                <span className="text-sm text-muted">{s.durationMinutes} min · {s.descriptionEn}</span>
              </span>
              <span className="font-display text-lg text-brass">{formatMoney(s.price)}</span>
            </button>
          ))}
          {services.isError && <Card>Could not load services. Is the API running?</Card>}
        </div>
      )}

      {step === 1 && chosen && (
        <>
          {suggestions.data && suggestions.data.nextOpenings.length > 0 && (
            <div className="mb-6 rounded-2xl border border-brass/25 bg-brass/5 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-brass">Soonest openings</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions.data.nextOpenings.map((o) => (
                  <button
                    key={o.startsAt}
                    type="button"
                    onClick={() => { setDate(o.date); setSlot({ startsAt: o.startsAt, label: o.label, available: true } as Slot); }}
                    className="rounded-full border border-cream/15 px-4 py-2 text-sm hover:border-brass hover:text-brass"
                  >
                    {o.dayLabel} · {o.label}
                  </button>
                ))}
              </div>
              {suggestions.data.quietestWindow ? (
                <p className="mt-3 text-xs text-muted">
                  Quietest stretch in the next two weeks: {suggestions.data.quietestWindow.weekday} between {String(suggestions.data.quietestWindow.fromHour).padStart(2, '0')}:00 and {String(suggestions.data.quietestWindow.toHour).padStart(2, '0')}:00, measured from {suggestions.data.basedOn.bookingsConsidered} bookings on the books.
                </p>
              ) : null}
            </div>
          )}
        <div>
          <p className="mb-4 text-sm text-muted">{chosen.nameEn} · {chosen.durationMinutes} min</p>
          <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
            {dates.map((d) => {
              const value = isoDate(d);
              const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Africa/Cairo' }).format(d);
              return (
                <button
                  key={value}
                  onClick={() => { setDate(value); setSlot(null); }}
                  className={cn('min-w-[74px] rounded-xl border px-3 py-3 text-center text-sm transition', value === date ? 'border-brass bg-brass/10 text-brass' : 'border-cream/10 text-muted hover:border-cream/30')}
                >
                  <span className="block text-xs uppercase tracking-wide">{weekday}</span>
                  <span className="block font-display text-lg text-cream">{new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'Africa/Cairo' }).format(d)}</span>
                </button>
              );
            })}
          </div>

          {availability.isLoading && <Card>Checking the calendar…</Card>}
          {availability.data?.closed && <Card>The shop is closed that day. Pick another date from the strip above.</Card>}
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
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <div className="mt-8 flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}><ArrowLeft size={16} /> Back</Button>
            <Button disabled={!slot} className="disabled:cursor-not-allowed disabled:opacity-40" onClick={() => setStep(2)}>Continue <ArrowRight size={16} /></Button>
          </div>
        </div>
        </>
      )}

      {step === 2 && chosen && slot && (
        <Card>
          <p className="font-display text-2xl">{chosen.nameEn}</p>
          <p className="mt-1 text-muted">{date} at {slot.label} · {chosen.durationMinutes} min</p>
          {offerCode && quote.data?.offer ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-brass/40 bg-brass/10 px-4 py-3">
              <span className="text-sm text-brass">Offer {quote.data.offer.code} applied</span>
              <span className="text-sm text-muted">{quote.data.offer.title}</span>
              <button type="button" className="ml-auto text-xs text-muted underline underline-offset-4" onClick={() => setOfferCode('')}>Remove</button>
            </div>
          ) : null}

          <div className="mt-4 space-y-1 rounded-xl border border-cream/10 bg-coal/60 p-4 text-sm">
            <div className="flex justify-between"><span className="text-muted">Service</span><span>{formatMoney(quote.data?.original ?? chosen.price)}</span></div>
            {quote.data?.offer ? (
              <div className="flex justify-between text-brass"><span>Offer {quote.data.offer.code}</span><span>−{formatMoney(quote.data.offer.discount)}</span></div>
            ) : null}
            {quote.data && Number(quote.data.pointsDiscount) > 0 ? (
              <div className="flex justify-between text-brass"><span>Loyalty points ({quote.data.redeemPoints})</span><span>−{formatMoney(quote.data.pointsDiscount)}</span></div>
            ) : null}
            <div className="mt-2 flex justify-between border-t border-cream/10 pt-2 font-display text-xl"><span>Total</span><span className="text-brass">{formatMoney(quote.data?.total ?? chosen.price)}</span></div>
          </div>

          <div className="mt-6 grid gap-3">
            <label className="text-sm text-muted">
              Offer code (optional)
              <Input className="mt-2" value={offerCode} onChange={(e) => setOfferCode(e.target.value.toUpperCase())} placeholder="FIRST20" />
            </label>
            {quote.data?.offerError ? <p className="text-sm text-red-300">{quote.data.offerError}</p> : null}
            {user && (loyalty.data?.points ?? 0) > 0 ? (
              <label className="text-sm text-muted">
                Use your points ({loyalty.data?.points} available, worth {formatMoney(loyalty.data?.valueEgp ?? '0')})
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
                  <span className="w-24 text-right text-sm text-brass">{redeemPoints} pts</span>
                </div>
              </label>
            ) : null}
            <label className="text-sm text-muted">
              Anything the barber should know?
              <Input className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Number 2 on the sides, keep the length on top" />
            </label>
          </div>

          {booking.isError && <p className="mt-4 text-sm text-red-400">{(booking.error as Error).message}</p>}

          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}><ArrowLeft size={16} /> Back</Button>
            {user ? (
              <Button onClick={() => booking.mutate()} disabled={booking.isPending}>{booking.isPending ? 'Holding the slot…' : 'Confirm booking'}</Button>
            ) : (
              <Link to={`/login?next=/book`}><Button>Sign in to confirm</Button></Link>
            )}
          </div>
        </Card>
      )}
    </section>
  );
}
