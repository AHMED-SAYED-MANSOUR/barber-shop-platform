import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { resolvePhoto } from '../../lib/photos';
import { Photo } from '../../components/Photo';
import { ImageField } from '../../components/ImageField';

type Item = { id: string; title: string; titleAr: string | null; imageUrl: string; styleTag: string | null; barberName: string | null; sortOrder: number; isPublished: boolean };

export function AdminGallery() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-gallery'], queryFn: () => api.get<{ items: Item[] }>('/admin/gallery') });
  const empty = { title: '', titleAr: '', imageUrl: '', styleTag: '', barberName: '' };
  const [draft, setDraft] = useState(empty);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-gallery'] });
    qc.invalidateQueries({ queryKey: ['gallery'] });
  };

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post('/admin/gallery', body),
    onSuccess: () => { invalidate(); setDraft(empty); },
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api.patch('/admin/gallery/' + id, body),
    onSuccess: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.del('/admin/gallery/' + id), onSuccess: invalidate });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Portfolio</p>
      <h1 className="mb-6 font-display text-4xl">Gallery</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((item) => (
          <div key={item.id} className="card overflow-hidden p-0">
            <Photo src={resolvePhoto(item.imageUrl, item.styleTag, 'small')} alt={item.title} className="h-40 w-full object-cover" />
            <div className="p-4">
              <p className="font-display text-lg">{item.title}</p>
              <p className="text-xs text-muted">{item.barberName ?? '—'} · {item.styleTag ?? '—'} · order {item.sortOrder}</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => patch.mutate({ id: item.id, body: { isPublished: !item.isPublished } })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60">
                  {item.isPublished ? 'Unpublish' : 'Publish'}
                </button>
                <button onClick={() => remove.mutate(item.id)} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-red-400/60 hover:text-red-300">Delete</button>
              </div>
            </div>
          </div>
        ))}
        {data?.items.length === 0 && <p className="text-sm text-muted">No gallery items yet.</p>}
      </div>

      <div className="card mt-6">
        <p className="mb-3 font-display text-xl">Add a photo</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="field" placeholder="Title (English)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <input className="field" placeholder="العنوان بالعربي" value={draft.titleAr} onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })} />
          <input className="field" placeholder="Style tag (optional)" value={draft.styleTag} onChange={(e) => setDraft({ ...draft, styleTag: e.target.value })} />
          <input className="field" placeholder="Barber (optional)" value={draft.barberName} onChange={(e) => setDraft({ ...draft, barberName: e.target.value })} />
          <ImageField
            value={draft.imageUrl}
            onChange={(imageUrl) => setDraft({ ...draft, imageUrl })}
            label="The photo"
            hint="Upload the picture you want customers to see in the gallery. It is stored with the shop's data and served from the shop's own domain."
          />
        </div>
        {create.isError && <p className="mt-3 text-sm text-red-400">{(create.error as Error).message}</p>}
        <button className="btn btn-primary mt-4" disabled={create.isPending || !draft.title || !draft.imageUrl} onClick={() => create.mutate({ ...draft, titleAr: draft.titleAr || null, styleTag: draft.styleTag || null, barberName: draft.barberName || null, sortOrder: (data?.items.length ?? 0) + 1, isPublished: true })}>
          {create.isPending ? 'Saving…' : 'Add to gallery'}
        </button>
      </div>
    </div>
  );
}
