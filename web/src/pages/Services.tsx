import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Service } from '../lib/api';
import { formatMoney } from '../lib/utils';
import { Card, SectionTitle } from '../components/ui';
import { servicePhoto } from '../lib/photos';
import { Photo } from '../components/Photo';

export function Services() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['services'], queryFn: () => api.get<{ services: Service[] }>('/services') });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Menu" title="Services and prices" lead="Prices in EGP. Duration is what the chair is held for, so book the slot you actually need." />
      {isLoading && <Card>Loading…</Card>}
      {isError && <Card>Could not reach the API.</Card>}
      <div className="divide-y divide-cream/10">
        {data?.services.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 py-6">
            <div className="flex min-w-0 items-center gap-5">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-cream/10 bg-coal">
                {servicePhoto(s.imageUrl, s.slug, 'small') ? (
                  <Photo src={servicePhoto(s.imageUrl, s.slug, 'small')!} alt={s.nameEn} className="h-full w-full object-cover object-center" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-coal via-ink to-coal">
                    <span className="font-display text-[10px] tracking-[0.2em] text-brass/70">F&amp;B</span>
                  </div>
                )}
              </div>
              <div className="max-w-xl">
              <p className="font-display text-2xl">{s.nameEn} <span className="font-arabic text-base text-muted" dir="rtl">{s.nameAr}</span></p>
              <p className="mt-1 text-sm text-muted">{s.descriptionEn}</p>
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-muted">{s.durationMinutes} minutes</p>
              </div>
            </div>
            <div className="flex items-center gap-6">
              <p className="font-display text-2xl text-brass">{formatMoney(s.price)}</p>
              <Link to={`/book?service=${s.slug}`} className="btn btn-ghost px-5 py-2 text-sm">Book</Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
