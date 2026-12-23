import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/utils';

type Offer = { id: string; code: string; titleEn: string; discountType: string; discountValue: string; startsAt: string; endsAt: string; redemptionCount: number; maxRedemptions: number | null; isActive: boolean };

export function AdminOffers() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-offers'], queryFn: () => api.get<{ offers: Offer[] }>('/admin/offers') });
  const [draft, setDraft] = useState({ code: '', titleEn: '', titleAr: '', discountType: 'PERCENT', discountValue: '10', days: '30' });

  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post('/admin/offers', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-offers'] });
      setDraft({ code: '', titleEn: '', titleAr: '', discountType: 'PERCENT', discountValue: '10', days: '30' });
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.patch(`/admin/offers/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-offers'] }),
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Promotions</p>
      <h1 className="mb-6 font-display text-4xl">Offers</h1>
      {isLoading && <p className="text-muted">Loading…</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10"><th className="py-3">Code</th><th>Offer</th><th>Value</th><th>Window</th><th>Used</th><th /></tr>
          </thead>
          <tbody>
            {data?.offers.map((o) => (
              <tr key={o.id} className="border-b border-cream/5">
                <td className="py-3 font-mono text-xs">{o.code}</td>
                <td>{o.titleEn}</td>
                <td>{o.discountType === 'PERCENT' ? `${Number(o.discountValue)}%` : formatMoney(o.discountValue)}</td>
                <td className="text-xs text-muted">{formatDate(o.startsAt)} → {formatDate(o.endsAt)}</td>
                <td>{o.redemptionCount}{o.maxRedemptions ? ` / ${o.maxRedemptions}` : ''}</td>
                <td className="text-right">
                  <button onClick={() => toggle.mutate({ id: o.id, isActive: !o.isActive })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60 hover:text-brasslight">
                    {o.isActive ? 'Pause' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card mt-6">
        <p className="mb-3 font-display text-xl">New offer</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input className="field" placeholder="CODE" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
          <input className="field" placeholder="Title (English)" value={draft.titleEn} onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })} />
          <input className="field" placeholder="العنوان بالعربي" value={draft.titleAr} onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })} />
          <select className="field" value={draft.discountType} onChange={(e) => setDraft({ ...draft, discountType: e.target.value })}>
            <option value="PERCENT">Percent off</option>
            <option value="FIXED">EGP off</option>
          </select>
          <input className="field" placeholder="Value" value={draft.discountValue} onChange={(e) => setDraft({ ...draft, discountValue: e.target.value })} />
          <input className="field" placeholder="Runs for (days)" value={draft.days} onChange={(e) => setDraft({ ...draft, days: e.target.value })} />
        </div>
        {save.isError && <p className="mt-3 text-sm text-red-400">{(save.error as Error).message}</p>}
        <button
          className="btn btn-primary mt-4"
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              code: draft.code,
              titleEn: draft.titleEn,
              titleAr: draft.titleAr || draft.titleEn,
              discountType: draft.discountType,
              discountValue: Number(draft.discountValue),
              startsAt: new Date().toISOString(),
              endsAt: new Date(Date.now() + Number(draft.days) * 864e5).toISOString(),
              appliesToAllServices: true,
              isActive: true,
            })
          }
        >
          {save.isPending ? 'Saving…' : 'Create offer'}
        </button>
      </div>
    </div>
  );
}
