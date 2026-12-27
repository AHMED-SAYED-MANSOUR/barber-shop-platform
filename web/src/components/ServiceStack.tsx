import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Clock } from 'lucide-react';
import type { Service } from '../lib/api';
import { formatMoney, formatNumber } from '../lib/utils';
import { useLang } from '../lib/i18n';

/**
 * The menu, read as a stack of chairs. Each service rides up the screen and
 * settles into a fixed card; the next one takes the position over and the
 * settled card closes down to its header row, so the handoff always leaves a
 * whole unit on screen instead of a card cut through the price.
 *
 * Reduced motion gets the same services as a plain list.
 */
export function ServiceStack({ services, onPick }: { services: Service[]; onPick?: (s: Service) => void }) {
  const { t, lang, pick } = useLang();
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const header = useRef<HTMLDivElement>(null);
  const [calm, setCalm] = useState(true);
  const [covered, setCovered] = useState<number[]>([]);
  const [strip, setStrip] = useState(0);
  const [base, setBase] = useState(88);

  useEffect(() => {
    const decide = () => {
      setCalm(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      setBase(window.innerWidth >= 900 ? 88 : 68);
    };
    decide();
    window.addEventListener('resize', decide);
    return () => window.removeEventListener('resize', decide);
  }, []);

  // The strip that stays visible once a card is covered is its header row.
  useEffect(() => {
    const measure = () => {
      const card = cards.current[0];
      if (!header.current || !card) return setStrip(0);
      const cardTop = card.getBoundingClientRect().top;
      setStrip(Math.round(header.current.getBoundingClientRect().bottom - cardTop + 12));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [services.length]);

  useEffect(() => {
    if (calm) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const rects = cards.current.map((el) => (el ? el.getBoundingClientRect() : null));
      const next = rects.map((rect, i) => {
        const following = rects[i + 1];
        if (!rect || !following) return 0;
        const room = Math.max(rect.height - strip, 1);
        return Math.min(1, Math.max(0, (rect.top + rect.height - following.top) / room));
      });
      setCovered(next);
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [calm, services.length, strip]);

  if (services.length === 0) return null;

  return (
    <div className="relative">
      {services.map((s, i) => {
        const done = covered[i] ?? 0;
        const height = cards.current[i]?.offsetHeight ?? 0;
        // As soon as the next card starts taking the position, the outgoing card
        // closes down to its header row in one quick move, so no row is ever half cut.
        const collapse = Math.min(1, done * 20);
        const visible = height > 0 ? 1 - collapse * Math.max(0, 1 - strip / height) : 1;
        return (
          <div
            key={s.id}
            className="sticky"
            style={{ top: base + Math.min(i, 2) * strip, zIndex: 10 + i, marginBottom: i === services.length - 1 ? 0 : '14px' }}
          >
            <div
              ref={(el) => { cards.current[i] = el; }}
              style={calm ? undefined : { clipPath: `inset(0 0 ${Math.max(0, (1 - visible) * 100)}% 0)` }}
              className="overflow-hidden rounded-2xl border border-cream/10 bg-coal shadow-[0_50px_120px_-40px_rgba(0,0,0,0.95)]"
            >
              <div className="flex min-h-[52vh] flex-col justify-between gap-8 p-7 md:min-h-[54vh] md:p-12">
                <div ref={i === 0 ? header : undefined} className="flex items-start justify-between gap-6">
                  <span className="font-display text-sm text-brass/70">{String(i + 1).padStart(2, '0')} / {String(services.length).padStart(2, '0')}</span>
                  <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-muted">
                    <Clock size={13} />{formatNumber(s.durationMinutes, lang)} {t('services.minutes')} · {s.category.toLowerCase()}
                  </p>
                </div>

                <div>
                  <h3 className="font-display text-[11vw] leading-[0.92] md:text-7xl">{pick(s.nameEn, s.nameAr)}</h3>
                  {pick(s.descriptionEn, s.descriptionAr) ? (
                    <p className="mt-5 max-w-xl text-base leading-relaxed text-cream/70 md:text-lg">{pick(s.descriptionEn, s.descriptionAr)}</p>
                  ) : null}
                </div>

                <div className="flex items-end justify-between gap-6 border-t border-cream/10 pt-6">
                  <p className="whitespace-nowrap font-display text-4xl text-brass md:text-5xl">{formatMoney(s.price, 'EGP', lang)}</p>
                  <button
                    type="button"
                    onClick={() => onPick?.(s)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-cream/20 px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-cream/80 transition hover:border-brass/70 hover:text-brass"
                    aria-label={pick(s.nameEn, s.nameAr)}
                  >
                    {pick('Details', 'التفاصيل')} <ArrowUpRight size={14} className="rtl-flip" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
