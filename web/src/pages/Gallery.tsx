import { useQuery } from '@tanstack/react-query';
import { api, type GalleryItem } from '../lib/api';
import { SectionTitle } from '../components/ui';
import { resolvePhoto } from '../lib/photos';
import { Photo } from '../components/Photo';

export function Gallery() {
  const { data } = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Portfolio" title="Previous cuts and beard work" lead="Filter by what you are after, then book the barber whose work you liked." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {data?.items.map((g) => (
          <figure key={g.id} className="flex flex-col overflow-hidden rounded-2xl border border-cream/10 bg-coal">
            <div className="relative aspect-[4/5] w-full overflow-hidden bg-gradient-to-br from-slate2 to-ink">
              <Photo
                src={resolvePhoto(g.imageUrl, g.styleTag)}
                alt={g.title}
                className="absolute inset-0 h-full w-full object-cover object-[center_35%] transition duration-700 hover:scale-[1.03]"
              />
            </div>
            <figcaption className="bg-coal p-4">
              <p className="font-display text-lg">{g.title}</p>
              <p className="text-xs text-muted">{g.barberName} · {g.styleTag}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
