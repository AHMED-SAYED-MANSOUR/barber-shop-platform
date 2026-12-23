import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/utils';
import { ImageField } from '../../components/ImageField';
import { Photo } from '../../components/Photo';
import { servicePhoto } from '../../lib/photos';

type Service = { id: string; slug: string; nameEn: string; nameAr: string; descriptionEn: string | null; descriptionAr: string | null; durationMinutes: number; price: string; category: string; imageUrl: string | null; isActive: boolean };

export function AdminServices() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-services'], queryFn: () => api.get<{ services: Service[] }>('/admin/services') });
  const empty = { nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '', slug: '', price: '', durationMinutes: '30', category: 'HAIR', imageUrl: '' };
  const [draft, setDraft] = useState(empty);

  const save = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.post('/admin/services', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-services'] });
      qc.invalidateQueries({ queryKey: ['services'] });
      setDraft(empty);
    },
  });

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api.patch(`/admin/services/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-services'] });
      qc.invalidateQueries({ queryKey: ['services'] });
    },
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Catalogue</p>
      <h1 className="mb-6 font-display text-4xl">Services and prices</h1>
      {isLoading && <p className="text-muted">Loading…</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10"><th className="py-3">Service</th><th>Length</th><th>Price</th><th>Live</th><th /></tr>
          </thead>
          <tbody>
            {data?.services.map((s) => (
              <tr key={s.id} className="border-b border-cream/5">
                <td className="py-3">
                  <div className="flex items-center gap-3">
                    {(() => { const src = servicePhoto(s.imageUrl, s.slug, 'small'); return src ? <Photo src={src} alt={s.nameEn} className="h-10 w-10 rounded-lg object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-coal text-[10px] text-brass/70">F&amp;B</span>; })()}
                    <div><p>{s.nameEn}</p><p className="text-xs text-muted" dir="rtl">{s.nameAr} · {s.category.toLowerCase()}</p></div>
                  </div>
                </td>
                <td>{s.durationMinutes} min</td>
                <td>{formatMoney(s.price)}</td>
                <td>{s.isActive ? 'Yes' : 'Hidden'}</td>
                <td className="text-right">
                  <button onClick={() => patch.mutate({ id: s.id, body: { isActive: !s.isActive } })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60 hover:text-brasslight">
                    {s.isActive ? 'Hide' : 'Show'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card mt-6">
        <p className="mb-3 font-display text-xl">Add a service</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input className="field" placeholder="Name (English)" value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} />
          <input className="field" placeholder="الاسم بالعربي" value={draft.nameAr} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} />
          <input className="field" placeholder="slug (lowercase-dashes)" value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
          <input className="field" placeholder="Price (EGP)" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
          <input className="field" placeholder="Minutes" value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: e.target.value })} />
          <select className="field" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
            {['HAIR', 'BEARD', 'SHAVE', 'COLOR', 'KIDS', 'PACKAGE'].map((c) => <option key={c} value={c}>{c.toLowerCase()}</option>)}
          </select>
          <input className="field" placeholder="Description (English)" value={draft.descriptionEn} onChange={(e) => setDraft({ ...draft, descriptionEn: e.target.value })} />
          <input className="field" placeholder="الوصف بالعربي" value={draft.descriptionAr} onChange={(e) => setDraft({ ...draft, descriptionAr: e.target.value })} />
          <ImageField
            value={draft.imageUrl}
            onChange={(imageUrl) => setDraft({ ...draft, imageUrl })}
            label="Photo for this service"
            hint="Pick a photo that shows this service. Leave it empty and the site shows the shop mark instead of borrowing another service's photo."
          />
        </div>
        {save.isError && <p className="mt-3 text-sm text-red-400">{(save.error as Error).message}</p>}
        <button className="btn btn-primary mt-4" disabled={save.isPending} onClick={() => save.mutate({ ...draft, descriptionEn: draft.descriptionEn || null, descriptionAr: draft.descriptionAr || null, imageUrl: draft.imageUrl || null, price: Number(draft.price), durationMinutes: Number(draft.durationMinutes), sortOrder: (data?.services.length ?? 0) + 1 })}>
          {save.isPending ? 'Saving…' : 'Add service'}
        </button>
      </div>
    </div>
  );
}
