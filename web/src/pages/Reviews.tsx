import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api } from '../lib/api';
import { SectionTitle } from '../components/ui';
import { useAuth } from '../lib/auth';

type Review = { id: string; authorName: string; rating: number; comment: string | null; createdAt: string };
type Payload = { reviews: Review[]; summary: { count: number; average: number | null } };

export function Reviews() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['reviews'], queryFn: () => api.get<Payload>('/reviews') });
  const [form, setForm] = useState({ rating: 5, comment: '' });
  const [sent, setSent] = useState(false);

  const submit = useMutation({
    mutationFn: () => api.post('/reviews', { rating: form.rating, comment: form.comment || undefined }),
    onSuccess: () => { setSent(true); setForm({ rating: 5, comment: '' }); qc.invalidateQueries({ queryKey: ['reviews'] }); },
  });

  return (
    <section className="mx-auto max-w-5xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Word of mouth" title="What the chair says" lead={data?.summary.average ? `${data.summary.average} out of 5 from ${data.summary.count} reviews, all from customers who sat here.` : 'No reviews published yet.'} />

      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          {(data?.reviews ?? []).map((r) => (
            <article key={r.id} className="card p-5">
              <div className="flex items-center justify-between">
                <p className="font-medium">{r.authorName}</p>
                <div className="flex gap-0.5 text-brass">
                  {Array.from({ length: 5 }).map((_, i) => <Star key={i} size={14} fill={i < r.rating ? 'currentColor' : 'none'} />)}
                </div>
              </div>
              {r.comment ? <p className="mt-2 text-sm text-cream/80">{r.comment}</p> : null}
              <p className="mt-3 text-xs text-muted">{new Date(r.createdAt).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}</p>
            </article>
          ))}
          {data && data.reviews.length === 0 ? <p className="card p-6 text-sm text-muted">Reviews appear here once the shop has approved them.</p> : null}
        </div>

        <div className="card h-fit p-6">
          <h2 className="font-display text-2xl">Leave a review</h2>
          {!user ? (
            <p className="mt-2 text-sm text-muted">Sign in to write one. We only publish reviews from real customers, after the shop reads them.</p>
          ) : sent ? (
            <p className="mt-2 text-sm text-brass">Thanks. The shop reads it before it goes up.</p>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setForm({ ...form, rating: n })} className="p-1" aria-label={`${n} stars`}>
                    <Star size={22} className={n <= form.rating ? 'text-brass' : 'text-muted'} fill={n <= form.rating ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              <textarea className="field min-h-24" placeholder="How was the cut?" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} maxLength={600} />
              <button className="btn btn-primary w-full" disabled={submit.isPending}>{submit.isPending ? 'Sending...' : 'Send for review'}</button>
              {submit.error ? <p className="text-sm text-red-300">{(submit.error as Error).message}</p> : null}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
