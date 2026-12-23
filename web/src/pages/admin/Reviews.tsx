import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';

type Review = { id: string; authorName: string; rating: number; comment: string | null; status: string; createdAt: string; email: string | null; reference: string | null };

export function AdminReviews() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-reviews'], queryFn: () => api.get<{ reviews: Review[]; counts: { status: string; count: number }[] }>('/admin/reviews') });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/admin/reviews/${id}`, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-reviews'] }); qc.invalidateQueries({ queryKey: ['reviews'] }); },
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Word of mouth</p>
      <h1 className="mb-2 font-display text-4xl">Reviews</h1>
      <p className="mb-6 max-w-2xl text-sm text-muted">Nothing a customer writes appears on the site until you approve it here. Rejected reviews stay on file but never show.</p>

      <div className="mb-6 flex gap-3">
        {(data?.counts ?? []).map((c) => (
          <div key={c.status} className="card px-4 py-2 text-sm"><span className="text-muted">{c.status.toLowerCase()}</span> <strong className="text-brass">{c.count}</strong></div>
        ))}
      </div>

      <div className="space-y-3">
        {(data?.reviews ?? []).map((r) => (
          <div key={r.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-medium">{r.authorName}</span>
                <span className="flex gap-0.5 text-brass">{Array.from({ length: 5 }).map((_, i) => <Star key={i} size={13} fill={i < r.rating ? 'currentColor' : 'none'} />)}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-xs', r.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-300' : r.status === 'REJECTED' ? 'bg-red-500/10 text-red-300' : 'bg-brass/15 text-brasslight')}>{r.status.toLowerCase()}</span>
              </div>
              <div className="flex gap-2">
                <button className="btn btn-ghost text-xs" disabled={setStatus.isPending || r.status === 'APPROVED'} onClick={() => setStatus.mutate({ id: r.id, status: 'APPROVED' })}>Approve</button>
                <button className="btn btn-ghost text-xs" disabled={setStatus.isPending || r.status === 'REJECTED'} onClick={() => setStatus.mutate({ id: r.id, status: 'REJECTED' })}>Reject</button>
              </div>
            </div>
            {r.comment ? <p className="mt-2 text-sm text-cream/80">{r.comment}</p> : null}
            <p className="mt-2 text-xs text-muted">{r.email ?? 'no account'} · {r.reference ?? 'no booking'} · {new Date(r.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}</p>
          </div>
        ))}
        {data && data.reviews.length === 0 ? <p className="card p-6 text-sm text-muted">No reviews yet.</p> : null}
      </div>
    </div>
  );
}
