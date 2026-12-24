import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Service } from '../lib/api';
import { formatMoney, formatNumber } from '../lib/utils';
import { useLang } from '../lib/i18n';
import { Card, SectionTitle } from '../components/ui';
import { Stagger } from '../components/motion';
import { servicePhoto } from '../lib/photos';
import { Photo } from '../components/Photo';

export function Services() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });
  const { t, lang, pick } = useLang();

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker={t('services.kicker')} title={t('services.title')} lead={t('services.lead')} />
      {isLoading && <Card>{t('services.loading')}</Card>}
      {isError && <Card>{t('services.error')}</Card>}
      <Stagger className="divide-y divide-cream/10">
        {data?.services.map((s) => {
          const src = servicePhoto(s.imageUrl, s.slug, 'small');
          return (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 py-6">
              <div className="flex min-w-0 items-center gap-5">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-cream/10 bg-coal">
                  {src ? (
                    <Photo src={src} alt={pick(s.nameEn, s.nameAr)} className="h-full w-full object-cover object-center" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-coal via-ink to-coal">
                      <span className="font-display text-[10px] tracking-[0.2em] text-brass/70">F&amp;B</span>
                    </div>
                  )}
                </div>
                <div className="max-w-xl">
                  <p className="font-display text-2xl">{pick(s.nameEn, s.nameAr)}</p>
                  <p className="mt-1 text-sm text-muted">{pick(s.descriptionEn, s.descriptionAr)}</p>
                  <p className="mt-2 text-xs uppercase tracking-[0.2em] text-muted">{formatNumber(s.durationMinutes, lang)} {t('services.minutes')}</p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <p className="font-display text-2xl text-brass">{formatMoney(s.price, 'EGP', lang)}</p>
                <Link to={`/book?service=${s.slug}`} className="btn btn-ghost px-5 py-2 text-sm">{t('services.book')}</Link>
              </div>
            </div>
          );
        })}
      </Stagger>
    </section>
  );
}
