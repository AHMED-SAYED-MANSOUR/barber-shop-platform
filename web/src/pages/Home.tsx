import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, MapPin, Scissors, Star } from 'lucide-react';
import { api, type GalleryItem, type Offer, type Service } from '../lib/api';
import { digits, formatDate, formatMoney, formatNumber } from '../lib/utils';
import { useLang } from '../lib/i18n';
import { photo, resolvePhoto } from '../lib/photos';
import { Photo } from '../components/Photo';
import { Counter, Magnetic, MaskIn, Parallax, Reveal, Stagger, useDragScroll } from '../components/motion';
import { Badge, Card, SectionTitle } from '../components/ui';
import { Lightbox, Sheet, type LightboxItem } from '../components/Overlay';

export function Home() {
  const services = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });
  const offers = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });
  const gallery = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });
  const { t, lang, pick } = useLang();
  const stripRef = useDragScroll<HTMLDivElement>();
  const [activeService, setActiveService] = useState<Service | null>(null);
  const [activeOffer, setActiveOffer] = useState<Offer | null>(null);
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);

  // The strip arrives empty and fills with photos a moment later. Snap points
  // recalculating on that growth could leave it parked at the far end, so put it
  // back at the first card whenever the photos or the reading direction change.
  useEffect(() => {
    const el = stripRef.current;
    if (el) el.scrollLeft = 0;
  }, [gallery.data?.items?.length, lang, stripRef]);

  const marquee = (services.data?.services ?? []).map((s) => pick(s.nameEn, s.nameAr));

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
          <Reveal><Badge>{t('home.badge')}</Badge></Reveal>
          <h1 className="mt-6 font-display text-[13vw] leading-[0.92] md:text-[7.5rem]">
            <Reveal>
              <span className="line"><span>{t('home.title1')}</span></span>
              <span className="line"><span className="text-brass">{t('home.title2')}</span></span>
            </Reveal>
          </h1>
          <Reveal delay={0.15}>
            <p className="mt-6 max-w-xl text-lg text-muted">{t('home.lead')}</p>
          </Reveal>
          <Reveal delay={0.25} className="mt-9 flex flex-wrap items-center gap-4">
            <Magnetic><Link to="/book" className="btn btn-primary">{t('home.bookCta')} <ArrowRight size={18} className="rtl-flip" /></Link></Magnetic>
            <Link to="/services" className="btn btn-ghost">{t('home.pricesCta')}</Link>
          </Reveal>

          <dl className="mt-14 grid max-w-2xl grid-cols-2 gap-6 border-t border-cream/10 pt-8 text-sm md:grid-cols-4">
            <div><Clock size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={6} lang={lang} /></dt><dd className="text-muted">{t('home.days')}</dd></div>
            <div><Scissors size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={4} lang={lang} /></dt><dd className="text-muted">{t('home.barbers')}</dd></div>
            <div><Star size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl"><Counter to={4.8} decimals={1} lang={lang} /></dt><dd className="text-muted">{t('home.rating')}</dd></div>
            <div><MapPin size={18} className="mb-2 text-brass" /><dt className="font-display text-2xl">{pick('Nasr City', 'مدينة نصر')}</dt><dd className="text-muted">{t('home.city')}</dd></div>
          </dl>
        </div>
      </section>

      {marquee.length > 0 && (
        <div className="overflow-hidden border-y border-cream/10 bg-coal/40 py-4">
          <div className="marquee-track font-display text-2xl text-cream/70">
            {[...marquee, ...marquee].map((w, i) => (
              <span key={i} className="flex items-center gap-12 whitespace-nowrap">{w} <span className="text-brass">✦</span></span>
            ))}
          </div>
        </div>
      )}

      <section className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle kicker={t('home.menuKicker')} title={t('home.menuTitle')} lead={t('home.menuLead')} />
        <Stagger className="grid gap-4 md:grid-cols-2">
          {services.data?.services.slice(0, 6).map((s) => (
            <Card key={s.id} className="flex items-start justify-between gap-4">
              <button type="button" onClick={() => setActiveService(s)} className="clickable flex items-start justify-between gap-4" aria-label={pick(s.nameEn, s.nameAr)}>
              <div>
                <p className="font-display text-xl">{pick(s.nameEn, s.nameAr)}</p>
                <p className="mt-1 text-sm text-muted">{pick(s.descriptionEn, s.descriptionAr)}</p>
                <p className="mt-3 text-xs uppercase tracking-[0.18em] text-muted">{formatNumber(s.durationMinutes, lang)} {t('services.minutes')} · {s.category.toLowerCase()}</p>
              </div>
              <p className="whitespace-nowrap font-display text-xl text-brass">{formatMoney(s.price, 'EGP', lang)}</p>
              </button>
            </Card>
          ))}
          {services.isLoading && <Card>{t('home.loadingMenu')}</Card>}
          {services.isError && <Card>{t('home.menuError')}</Card>}
        </Stagger>
      </section>

      {offers.data?.offers.length ? (
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <SectionTitle kicker={t('home.offersKicker')} title={t('home.offersTitle')} />
          <Stagger className="grid gap-4 md:grid-cols-2">
            {offers.data.offers.map((o) => (
              <Card key={o.id} className="relative overflow-hidden">
                <button type="button" onClick={() => setActiveOffer(o)} className="clickable" aria-label={pick(o.titleEn, o.titleAr)}>
                  <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-brass/20 blur-2xl" />
                  <Badge>{o.discountType === 'PERCENT' ? `${formatNumber(Number(o.discountValue), lang)}% ${t('offers.off')}` : `${formatMoney(o.discountValue, 'EGP', lang)} ${t('offers.off')}`}</Badge>
                  <p className="mt-4 font-display text-2xl">{pick(o.titleEn, o.titleAr)}</p>
                  <p className="mt-2 text-sm text-muted">{pick(o.descriptionEn, o.descriptionAr)}</p>
                  <p className="mt-4 text-xs uppercase tracking-[0.2em] text-brass">{t('offers.code')} {o.code}</p>
                </button>
              </Card>
            ))}
          </Stagger>
        </section>
      ) : null}

      <section className="relative">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-4">
          <SectionTitle kicker={t('home.chairKicker')} title={t('home.chairTitle')} lead={t('home.chairLead')} />
        </div>
        <div
          ref={stripRef}
          className="hstrip flex cursor-grab gap-6 overflow-x-auto px-5 pb-6 active:cursor-grabbing"
          role="region"
          aria-label={t('home.chairTitle')}
        >
          {(gallery.data?.items ?? []).map((g, i) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setPhotoIndex(i)}
              aria-label={pick(g.title, g.titleAr ?? g.title)}
              className="group relative h-[62vh] w-[78vw] shrink-0 overflow-hidden rounded-3xl border border-cream/10 bg-coal text-start sm:w-[46vw] lg:w-[32vw]"
            >
              <MaskIn className="h-full w-full"><Photo src={resolvePhoto(g.imageUrl, g.styleTag)} alt={pick(g.title, g.titleAr ?? g.title)} loading={i < 2 ? 'eager' : 'lazy'} className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-[1.04] group-hover:opacity-100" /></MaskIn>
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
              <figcaption className="absolute inset-x-0 bottom-0 p-6">
                <p className="text-xs uppercase tracking-[0.24em] text-brass">{digits(String(i + 1).padStart(2, '0'), lang)} / {g.styleTag ?? ''}</p>
                <p className="mt-2 font-display text-3xl">{pick(g.title, g.titleAr ?? g.title)}</p>
                <p className="text-sm text-muted">{g.barberName}</p>
              </figcaption>
            </button>
          ))}
          <div className="flex h-[62vh] w-[70vw] shrink-0 snap-start items-center sm:w-[36vw]">
            <Link to="/gallery" className="btn btn-ghost">{t('home.portfolio')} <ArrowRight size={18} className="rtl-flip" /></Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-28">
        <Reveal>
          <div className="card flex flex-col items-start justify-between gap-6 bg-gradient-to-br from-slate2 to-coal md:flex-row md:items-center">
            <div>
              <p className="font-display text-3xl">{t('home.ctaTitle')}</p>
              <p className="mt-2 text-muted">{t('home.ctaLead')}</p>
            </div>
            <Link to="/book"><button className="btn btn-primary">{t('home.ctaButton')} <ArrowRight size={18} className="rtl-flip" /></button></Link>
          </div>
        </Reveal>
      </section>

      <Sheet open={Boolean(activeService)} onClose={() => setActiveService(null)} label={activeService ? pick(activeService.nameEn, activeService.nameAr) : ''}>
        {activeService && (
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('services.kicker')}</p>
            <h3 className="mt-2 font-display text-3xl">{pick(activeService.nameEn, activeService.nameAr)}</h3>
            <p className="mt-3 text-sm text-muted">{pick(activeService.descriptionEn, activeService.descriptionAr)}</p>
            <div className="mt-6 flex items-center justify-between border-t border-cream/10 pt-4 text-sm">
              <span className="text-muted">{formatNumber(activeService.durationMinutes, lang)} {t('services.minutes')}</span>
              <span className="font-display text-2xl text-brass">{formatMoney(activeService.price, 'EGP', lang)}</span>
            </div>
            <Link to="/book" className="btn btn-primary mt-6 w-full justify-center" onClick={() => setActiveService(null)}>
              {t('sheet.bookService')} <ArrowRight size={18} className="rtl-flip" />
            </Link>
          </div>
        )}
      </Sheet>

      <Sheet open={Boolean(activeOffer)} onClose={() => setActiveOffer(null)} label={activeOffer ? pick(activeOffer.titleEn, activeOffer.titleAr) : ''}>
        {activeOffer && (
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('offers.kicker')}</p>
            <h3 className="mt-2 font-display text-3xl">{pick(activeOffer.titleEn, activeOffer.titleAr)}</h3>
            <p className="mt-3 text-sm text-muted">{pick(activeOffer.descriptionEn, activeOffer.descriptionAr)}</p>
            <div className="mt-6 flex items-center justify-between border-t border-cream/10 pt-4 text-sm">
              <span className="rounded-full border border-brass/40 px-3 py-1 text-xs uppercase tracking-[0.2em] text-brass">{t('offers.code')} {activeOffer.code}</span>
              <span className="text-muted">{t('offers.ends')} {formatDate(activeOffer.endsAt, lang)}</span>
            </div>
            <Link to={`/book?offer=${activeOffer.code}`} className="btn btn-primary mt-6 w-full justify-center" onClick={() => setActiveOffer(null)}>
              {t('sheet.useOffer')} <ArrowRight size={18} className="rtl-flip" />
            </Link>
          </div>
        )}
      </Sheet>

      <Lightbox
        items={(gallery.data?.items ?? []).map((g): LightboxItem => ({ src: resolvePhoto(g.imageUrl, g.styleTag), title: pick(g.title, g.titleAr ?? g.title), subtitle: g.barberName }))}
        index={photoIndex}
        onClose={() => setPhotoIndex(null)}
        onIndex={setPhotoIndex}
      />
    </div>
  );
}
