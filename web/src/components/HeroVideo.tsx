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
  const [inView, setInView] = useState(true);
  const fadeRef = useRef<number | null>(null);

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

  // Browsers refuse to start a video with sound before the visitor has touched the
  // page, so the first tap anywhere is what turns the music on.

  useEffect(() => {
    const unlock = () => {
      setMuted(false);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // The sound follows the section: it fades out when the hero scrolls away and
  // comes back when the visitor returns to it.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) setInView(entry.isIntersecting && entry.intersectionRatio > 0.15);
    }, { threshold: [0, 0.15, 0.5] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (fadeRef.current) window.clearInterval(fadeRef.current);
    const target = muted || !inView ? 0 : 0.85;
    el.muted = target === 0;
    fadeRef.current = window.setInterval(() => {
      const diff = target - el.volume;
      if (Math.abs(diff) < 0.05) {
        el.volume = target;
        if (fadeRef.current) window.clearInterval(fadeRef.current);
        fadeRef.current = null;
        return;
      }
      el.volume = Math.min(1, Math.max(0, el.volume + diff * 0.25));
    }, 60);
    return () => { if (fadeRef.current) window.clearInterval(fadeRef.current); };
  }, [muted, inView]);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    const next = !muted;
    el.muted = next;
    if (!next) {
      el.volume = 0;
      el.play().catch(() => undefined);
    }
    setMuted(next);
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
