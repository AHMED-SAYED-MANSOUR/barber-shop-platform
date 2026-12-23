import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, MapPin, Scissors, Star } from 'lucide-react';
import { api, type GalleryItem, type Offer, type Service } from '../lib/api';
import { formatMoney } from '../lib/utils';
import { Counter, HorizontalScroll, Magnetic, MaskIn, Parallax, Reveal, Stagger } from '../components/motion';
import { Badge, Card, SectionTitle } from '../components/ui';

const words = ['Signature cuts', 'Skin fades', 'Beard sculpts', 'Hot towel shaves', 'Kids cuts', 'Beard colour'];

const photo = (tag: string | null) => {
  const map: Record<string, string> = {
    crop: 'photo-1503951914875-452162b0f3f1',
    fade: 'photo-1599351431202-1e0f0137899a',
    classic: 'photo-1521490683712-35a1cb235d1c',
    beard: 'photo-1622286342621-4bd786c2447c',
    buzz: 'photo-1621605815971-fbc98d665033',
    curly: 'photo-1622287162716-f311baa1a2b8',
  };
  return 'https://images.unsplash.com/' + (map[tag ?? ''] ?? map.crop) + '?auto=format&fit=crop&q=70&w=900&h=1100';
};

export function Home() {
  const services = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });
  const offers = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });
  const gallery = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });

  return (
    <div>
      <section className="relative flex min-h-[92vh] items-center overflow-hidden px-5 pt-28">
        <Parallax speed={0.5} className="pointer-events-none absolute -right-32 top-10 h-[520px] w-[520px]">
          <div className="h-full w-full rounded-full bg-brass/20 blur-[120px]" />
        </Parallax>
        <Parallax speed={-0.25} className="pointer-events-none absolute -left-40 bottom-0 h-[380px] w-[380px]">
          <div className="h-full w-full rounded-full bg-[#6E5AA8]/20 blur-[100px]" />
        </Parallax>

        <div className="relative mx-auto w-full max-w-6xl">
          <Reveal><Badge>Nasr City · open 6 days</Badge></Reveal>
          <h1 className="mt-6 font-display text-[13vw] leading-[0.92] md:text-[7.5rem]">
            <Reveal>
              <span className="line"><span>Sharp cuts.</span></span>
              <span className="line"><span className="text-brass">No waiting.</span></span>
            </Reveal>
          </h1>
          <Reveal delay={0.15}>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Book the chair, not the queue. Pick a service, pick a time, and it is held for you — the shop's calendar updates the second you confirm.
            </p>
          </Reveal>
          <Reveal delay={0.25} className="mt-9 flex flex-wrap items-center gap-4">
            <Magnetic><Link to="/book" className="btn btn-primary">Book a chair <ArrowRight size={18} /></Link></Magnetic>
            <Link to="/services" className="btn btn-ghost">See prices</Link>
          </Reveal>

          <dl className="mt-14 grid max-w-2xl grid-cols-2 gap-6 border-t border-cream/10 pt-8 text-sm md:grid-cols-4">
            <div><Clock size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={6} /></dt><dd className="text-muted">days a week</dd></div>
            <div><Scissors size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={4} /></dt><dd className="text-muted">barbers</dd></div>
            <div><Star size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={4.8} decimals={1} /></dt><dd className="text-muted">average rating</dd></div>
            <div><MapPin size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl">Nasr City</dt><dd className="text-muted">Cairo</dd></div>
          </dl>
        </div>
      </section>

      <div className="overflow-hidden border-y border-cream/10 bg-coal/40 py-4">
        <div className="marquee-track font-display text-2xl text-cream/70">
          {[...words, ...words].map((w, i) => (
            <span key={i} className="flex items-center gap-12 whitespace-nowrap">{w} <span className="text-brass">✦</span></span>
          ))}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle kicker="The menu" title="What the chair costs" lead="Every price includes the wash, the finish and the advice. No surprise add-ons at the counter." />
        <Stagger className="grid gap-4 md:grid-cols-2">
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
          {services.isError && <Card>Could not load services. Is the API running?</Card>}
        </Stagger>
      </section>

      {offers.data?.offers.length ? (
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <SectionTitle kicker="Live offers" title="Running right now" />
          <Stagger className="grid gap-4 md:grid-cols-2">
            {offers.data.offers.map((o) => (
              <Card key={o.id} className="relative overflow-hidden">
                <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brass/20 blur-2xl" />
                <Badge>{o.discountType === 'PERCENT' ? `${Number(o.discountValue)}% off` : `${formatMoney(o.discountValue)} off`}</Badge>
                <p className="mt-4 font-display text-2xl">{o.titleEn}</p>
                <p className="mt-2 text-sm text-muted">{o.descriptionEn}</p>
                <p className="mt-4 text-xs uppercase tracking-[0.2em] text-brass">Code {o.code}</p>
              </Card>
            ))}
          </Stagger>
        </section>
      ) : null}

      <section className="relative">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-4">
          <SectionTitle kicker="The chair" title="Cuts we have already sent out" lead="Scroll sideways — real work from the shop floor." />
        </div>
        <HorizontalScroll className="overflow-hidden" trackClassName="flex gap-6 px-5 will-change-transform">
          {(gallery.data?.items ?? []).map((g, i) => (
            <figure key={g.id} className="group relative h-[62vh] w-[78vw] shrink-0 overflow-hidden rounded-3xl border border-cream/10 bg-coal sm:w-[46vw] lg:w-[32vw]">
              <MaskIn className="h-full w-full"><img src={photo(g.styleTag)} alt={g.title} loading={i < 2 ? 'eager' : 'lazy'} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-[1.04] group-hover:opacity-100" /></MaskIn>
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
              <figcaption className="absolute inset-x-0 bottom-0 p-6">
                <p className="text-xs uppercase tracking-[0.24em] text-brass">{String(i + 1).padStart(2, '0')} / {g.styleTag}</p>
                <p className="mt-2 font-display text-3xl">{g.title}</p>
                <p className="text-sm text-muted">{g.barberName}</p>
              </figcaption>
            </figure>
          ))}
          <div className="flex h-[62vh] w-[70vw] shrink-0 items-center sm:w-[36vw]">
            <Link to="/gallery" className="btn btn-ghost">See the whole portfolio <ArrowRight size={18} /></Link>
          </div>
        </HorizontalScroll>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-28">
        <Reveal>
          <div className="card flex flex-col items-start justify-between gap-6 bg-gradient-to-br from-slate2 to-coal md:flex-row md:items-center">
            <div>
              <p className="font-display text-3xl">The chair is free in a minute.</p>
              <p className="mt-2 text-muted">Pick a slot and it is yours — no deposit, cancel free up to 12 hours before.</p>
            </div>
            <Link to="/book"><button className="btn btn-primary">Book now <ArrowRight size={18} /></button></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
