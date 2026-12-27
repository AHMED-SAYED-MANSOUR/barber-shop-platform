import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Clock } from 'lucide-react';
import type { Service } from '../lib/api';
import { formatMoney, formatNumber } from '../lib/utils';
import { useLang } from '../lib/i18n';

/**
 * The menu, read as a stack of chairs. Each service rides up the screen and
 * settles into a fixed card; the next one then takes the position over and the
 * settled card steps back. Scroll decides the whole thing, no clicks.
 *
 * Reduced motion gets the same services as a plain list.
 */
export function ServiceStack({ services, onPick }: { services: Service[]; onPick?: (s: Service) => void }) {
  const { t, lang, pick } = useLang();
  const wrap = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [calm, setCalm] = useState(true);
  const [settled, setSettled] = useState<number[]>([]);

  useEffect(() => {
    const decide = () => setCalm(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    decide();
    window.addEventListener('resize', decide);
    return () => window.removeEventListener('resize', decide);
  }, []);

  useEffect(() => {
    if (calm) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const stickyTop = window.innerWidth >= 900 ? 88 : 68;
      const tops = cards.current.map((el) => (el ? el.getBoundingClientRect().top : 0));
      const next = tops.map((top, i) => {
        const following = tops[i + 1];
        if (following === undefined) return 0;
        const card = cards.current[i];
        const height = card ? card.offsetHeight : 1;
        return Math.min(1, Math.max(0, (stickyTop + height - following) / height));
      });
      setSettled(next);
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
  }, [calm, services.length]);

  if (services.length === 0) return null;

  return (
    <div ref={wrap} className="relative">
      {services.map((s, i) => {
        const covered = settled[i] ?? 0;
        return (
          <div
            key={s.id}
            className="sticky top-[68px] md:top-[88px]"
            style={{ zIndex: 10 + i, marginBottom: i === services.length - 1 ? 0 : '14px' }}
          >
            <div
              ref={(el) => { cards.current[i] = el; }}
              style={{
                transform: `translateY(${covered * -10}px) scale(${1 - covered * 0.045})`,
              }}
              className="overflow-hidden rounded-2xl border border-cream/10 bg-coal shadow-[0_50px_120px_-40px_rgba(0,0,0,0.95)]"
            >
              <div className="flex min-h-[52vh] flex-col justify-between gap-8 p-7 md:min-h-[54vh] md:p-12">
                <div className="flex items-start justify-between gap-6">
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
