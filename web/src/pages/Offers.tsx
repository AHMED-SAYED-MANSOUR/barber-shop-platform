import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Offer } from '../lib/api';
import { formatDate, formatMoney, formatNumber } from '../lib/utils';
import { useLang } from '../lib/i18n';
import { Badge, Card, SectionTitle } from '../components/ui';
import { Stagger } from '../components/motion';
import { offerPhoto } from '../lib/photos';
import { Photo } from '../components/Photo';

export function Offers() {
  const { data, isLoading } = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });
  const { t, lang, pick } = useLang();

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker={t('offers.kicker')} title={t('offers.title')} lead={t('offers.lead')} />
      {isLoading && <Card>{t('offers.loading')}</Card>}
      <Stagger className="grid gap-4 md:grid-cols-2">
        {data?.offers.map((o) => (
          <div key={o.id} className="card-flush flex flex-col overflow-hidden">
            <div className="relative aspect-[16/7] w-full overflow-hidden bg-coal">
              <Photo src={offerPhoto(o.code)} alt={pick(o.titleEn, o.titleAr)} className="absolute inset-0 h-full w-full object-cover object-[center_40%] opacity-80" />
              <div className="absolute inset-0 bg-gradient-to-t from-coal via-coal/40 to-transparent" />
            </div>
            <div className="flex flex-1 flex-col p-6">
              <div className="flex items-center justify-between gap-3">
                <Badge>{o.discountType === 'PERCENT' ? `${formatNumber(Number(o.discountValue), lang)}% ${t('offers.off')}` : `${formatMoney(o.discountValue, 'EGP', lang)} ${t('offers.off')}`}</Badge>
                <p className="text-xs text-muted">{t('offers.ends')} {formatDate(o.endsAt, lang)}</p>
              </div>
              <p className="mt-4 font-display text-2xl">{pick(o.titleEn, o.titleAr)}</p>
              <p className="mt-3 text-sm text-muted">{pick(o.descriptionEn, o.descriptionAr)}</p>
              <div className="mt-auto flex items-center justify-between gap-3 pt-5">
                <p className="text-xs uppercase tracking-[0.2em] text-brass">{t('offers.code')} {o.code}</p>
                <Link to={`/book?offer=${o.code}`} className="btn btn-primary px-5 py-2 text-sm">{t('offers.use')}</Link>
              </div>
            </div>
          </div>
        ))}
      </Stagger>
    </section>
  );
}
