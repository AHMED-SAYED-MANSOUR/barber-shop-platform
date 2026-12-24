import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useLang } from '../lib/i18n';

/**
 * The shop film behind the hero. Browsers will not start a video with sound, so
 * it opens muted and the customer can turn the music on. The file is only
 * fetched once the hero is close to the screen, so a phone on mobile data is not
 * paying for it before it is needed.
 */
export function HeroVideo() {
  const { t } = useLang();
  const wrap = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduce) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setLoaded(true);
        io.disconnect();
      }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el || !loaded) return;
    el.play().catch(() => {
      // Autoplay can still be refused; the poster stays and the play control works.
    });
  }, [loaded]);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    const next = !muted;
    el.muted = next;
    setMuted(next);
    if (!next) el.play().catch(() => undefined);
  };

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden">
      <video
        ref={video}
        className="h-full w-full object-cover opacity-70"
        poster="/media/hero-poster.jpg"
        muted={muted}
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        src={loaded ? '/media/hero.mp4' : undefined}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/85 via-ink/70 to-ink" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/40 to-transparent" />
      <button
        type="button"
        onClick={toggle}
        className="absolute bottom-6 end-5 z-10 flex items-center gap-2 rounded-full border border-cream/20 bg-ink/70 px-4 py-2 text-xs uppercase tracking-[0.16em] text-cream/80 backdrop-blur transition hover:border-brass/70 hover:text-brass"
        aria-pressed={!muted}
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        {muted ? t('hero.soundOn') : t('hero.soundOff')}
      </button>
    </div>
  );
}
