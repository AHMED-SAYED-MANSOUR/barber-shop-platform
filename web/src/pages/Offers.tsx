import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Offer } from '../lib/api';
import { formatDate, formatMoney } from '../lib/utils';
import { Badge, Card, SectionTitle } from '../components/ui';
import { offerPhoto } from '../lib/photos';
import { Photo } from '../components/Photo';

export function Offers() {
  const { data, isLoading } = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Offers" title="What is running now" lead="Pick an offer and it is applied at checkout for you. One use per booking, and the server checks the dates again before it confirms." />
      {isLoading && <Card>Loading…</Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.offers.map((o) => (
          <div key={o.id} className="card-flush flex flex-col overflow-hidden">
            <div className="relative aspect-[16/7] w-full overflow-hidden bg-coal">
              <Photo src={offerPhoto(o.code)} alt={o.titleEn} className="absolute inset-0 h-full w-full object-cover object-[center_40%] opacity-80" />
              <div className="absolute inset-0 bg-gradient-to-t from-coal via-coal/40 to-transparent" />
            </div>
            <div className="flex flex-1 flex-col p-6">
            <div className="flex items-center justify-between">
              <Badge>{o.discountType === 'PERCENT' ? `${Number(o.discountValue)}% off` : `${formatMoney(o.discountValue)} off`}</Badge>
              <p className="text-xs text-muted">Ends {formatDate(o.endsAt)}</p>
            </div>
            <p className="mt-4 font-display text-2xl">{o.titleEn}</p>
            <p className="font-arabic mt-1 text-sm text-muted" dir="rtl">{o.titleAr}</p>
            <p className="mt-3 text-sm text-muted">{o.descriptionEn}</p>
            <div className="mt-auto flex items-center justify-between pt-5">
              <p className="text-xs uppercase tracking-[0.2em] text-brass">Code {o.code}</p>
              <Link to={`/book?offer=${o.code}`} className="btn btn-primary px-4 py-2 text-sm">Use this offer</Link>
            </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
