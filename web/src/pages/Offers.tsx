import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Offer } from '../lib/api';
import { formatDate, formatMoney } from '../lib/utils';
import { Badge, Card, SectionTitle } from '../components/ui';

export function Offers() {
  const { data, isLoading } = useQuery({ queryKey: ['offers'], queryFn: () => api.get<{ offers: Offer[] }>('/offers') });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Offers" title="What is running now" lead="Apply the code at checkout. One use per booking, and the server checks the dates again before it confirms." />
      {isLoading && <Card>Loading…</Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {data?.offers.map((o) => (
          <Card key={o.id}>
            <div className="flex items-center justify-between">
              <Badge>{o.discountType === 'PERCENT' ? `${Number(o.discountValue)}% off` : `${formatMoney(o.discountValue)} off`}</Badge>
              <p className="text-xs text-muted">Ends {formatDate(o.endsAt)}</p>
            </div>
            <p className="mt-4 font-display text-2xl">{o.titleEn}</p>
            <p className="font-arabic mt-1 text-sm text-muted" dir="rtl">{o.titleAr}</p>
            <p className="mt-3 text-sm text-muted">{o.descriptionEn}</p>
            <div className="mt-5 flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.2em] text-brass">Code {o.code}</p>
              <Link to="/book" className="text-sm text-cream underline decoration-brass/50 underline-offset-4">Use it</Link>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
