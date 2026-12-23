import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, MapPin, Scissors, Star } from 'lucide-react';
import { api, type GalleryItem, type Offer, type Service } from '../lib/api';
import { formatMoney } from '../lib/utils';
import { Magnetic, Reveal } from '../components/motion';
import { Badge, Button, Card, SectionTitle } from '../components/ui';

const words = ['Signature cuts', 'Skin fades', 'Beard sculpts', 'Hot towel shaves', 'Kids cuts', 'Beard colour'];

export function Home() {
  const services = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });
  const offers = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });
  const gallery = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });

  return (
    <div>
      <section className="relative flex min-h-[92vh] items-center overflow-hidden px-5 pt-28">
        <div className="pointer-events-none absolute -right-32 top-10 h-[420px] w-[420px] rounded-full bg-brass/20 blur-[120px]" />
        <div className="mx-auto w-full max-w-6xl">
          <Badge>Nasr City · open 6 days</Badge>
          <h1 className="mt-6 font-display text-[13vw] leading-[0.92] md:text-[7.5rem]">
            <Reveal>
              <span className="line"><span>Sharp cuts.</span></span>
              <span className="line"><span className="text-brass">No waiting.</span></span>
            </Reveal>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            Book the chair, not the queue. Pick a service, pick a time, and it is held for you — the shop's calendar updates the second you confirm.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Magnetic>
              <Link to="/book" className="btn btn-primary">Book a chair <ArrowRight size={18} /></Link>
            </Magnetic>
            <Link to="/services" className="btn btn-ghost">See prices</Link>
          </div>
          <dl className="mt-14 grid max-w-2xl grid-cols-2 gap-6 border-t border-cream/10 pt-8 text-sm md:grid-cols-4">
            {[
              { icon: Clock, k: '6 days', v: 'a week' },
              { icon: Scissors, k: '4', v: 'barbers' },
              { icon: Star, k: '4.8', v: 'average rating' },
              { icon: MapPin, k: 'Nasr City', v: 'Cairo' },
            ].map(({ icon: Icon, k, v }) => (
              <div key={k}>
                <Icon size={18} className="mb-2 text-brass" />
                <dt className="font-display text-2xl">{k}</dt>
                <dd className="text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="overflow-hidden border-y border-cream/10 bg-coal/40 py-4">
        <div className="marquee-track font-display text-2xl text-cream/70">
          {[...words, ...words].map((w, i) => (
            <span key={i} className="flex items-center gap-12 whitespace-nowrap">
              {w} <span className="text-brass">✦</span>
            </span>
          ))}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle kicker="The menu" title="What the chair costs" lead="Every price includes the wash, the finish and the advice. No surprise add-ons at the counter." />
        <div className="grid gap-4 md:grid-cols-2">
          {services.data?.services.slice(0, 6).map((s) => (
            <Card key={s.id} className="flex items-start justify-between gap-4">
              <div>
                <p className="font-display text-xl">{s.nameEn}</p>
                <p className="mt-1 text-sm text-muted">{s.descriptionEn}</p>
                <p className="mt-3 text-xs uppercase tracking-[0.18em] text-muted">{s.durationMinutes} min · {s.category.toLowerCase()}</p>
              </div>
              <p className="whitespace-nowrap font-display text-xl text-brass">{formatMoney(s.price)}</p>
            </Card>
          ))}
          {services.isLoading && <Card>Loading the menu…</Card>}
          {services.isError && <Card>Could not load services. Is the API running on :4000?</Card>}
        </div>
      </section>

      {offers.data?.offers.length ? (
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <SectionTitle kicker="Live offers" title="Running right now" />
          <div className="grid gap-4 md:grid-cols-2">
            {offers.data.offers.map((o) => (
              <Card key={o.id} className="relative overflow-hidden">
                <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brass/15 blur-2xl" />
                <Badge>{o.discountType === 'PERCENT' ? `${Number(o.discountValue)}% off` : `${formatMoney(o.discountValue)} off`}</Badge>
                <p className="mt-4 font-display text-2xl">{o.titleEn}</p>
                <p className="mt-2 text-sm text-muted">{o.descriptionEn}</p>
                <p className="mt-4 text-xs uppercase tracking-[0.2em] text-brass">Code {o.code}</p>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <SectionTitle kicker="The chair" title="Cuts we have already sent out" lead="Real work from the shop floor, not stock photos." />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {gallery.data?.items.map((g) => (
            <figure key={g.id} className="group relative overflow-hidden rounded-2xl border border-cream/10 bg-coal">
              <div className="aspect-[4/5] w-full bg-gradient-to-br from-slate2 to-ink">
                <img src={g.imageUrl} alt={g.title} className="h-full w-full object-cover opacity-0 transition duration-700 group-hover:scale-105" onLoad={(e) => (e.currentTarget.style.opacity = '1')} />
              </div>
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-4">
                <p className="font-display text-lg">{g.title}</p>
                <p className="text-xs text-muted">{g.barberName} · {g.styleTag}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-28">
        <div className="card flex flex-col items-start justify-between gap-6 bg-gradient-to-br from-slate2 to-coal md:flex-row md:items-center">
          <div>
            <p className="font-display text-3xl">The chair is free in a minute.</p>
            <p className="mt-2 text-muted">Pick a slot and it is yours — no deposit, cancel free up to 12 hours before.</p>
          </div>
          <Link to="/book"><Button>Book now <ArrowRight size={18} /></Button></Link>
        </div>
      </section>
    </div>
  );
}
