import { useQuery } from '@tanstack/react-query';
import { api, type GalleryItem } from '../lib/api';
import { SectionTitle } from '../components/ui';
import { Stagger } from '../components/motion';
import { resolvePhoto } from '../lib/photos';
import { useLang } from '../lib/i18n';
import { Photo } from '../components/Photo';

export function Gallery() {
  const { data } = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });
  const { t, pick } = useLang();

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker={t('gallery.kicker')} title={t('gallery.title')} lead={t('gallery.lead')} />
      <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {data?.items.map((g) => (
          <figure key={g.id} className="flex flex-col overflow-hidden rounded-2xl border border-cream/10 bg-coal">
            <div className="relative aspect-[4/5] w-full overflow-hidden bg-gradient-to-br from-slate2 to-ink">
              <Photo
                src={resolvePhoto(g.imageUrl, g.styleTag)}
                alt={pick(g.title, g.titleAr ?? g.title)}
                className="absolute inset-0 h-full w-full object-cover object-[center_35%] transition duration-700 hover:scale-[1.03]"
              />
            </div>
            <figcaption className="bg-coal p-4">
              <p className="font-display text-lg">{pick(g.title, g.titleAr ?? g.title)}</p>
              <p className="text-xs text-muted">{[g.barberName, g.styleTag].filter(Boolean).join(' · ')}</p>
            </figcaption>
          </figure>
        ))}
      </Stagger>
    </section>
  );
}
