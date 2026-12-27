import { useEffect, useRef, useState } from 'react';
import { useLang } from '../lib/i18n';

type Beat = {
  key: string;
  title: { en: string; ar: string };
  body: { en: string; ar: string };
  meta: { en: string; ar: string };
};

/**
 * The chair, told as one session. The section pins while the visitor scrolls and
 * the film is scrubbed by that scroll, so the cut, the beard and the finish hand
 * over to each other instead of sitting in separate cards.
 *
 * Two angles from one shoot carry the three beats. A phone, or a visitor who
 * asked for reduced motion, gets the same story as three stills and no pinning.
 */
const BEATS: Beat[] = [
  {
    key: 'cut',
    title: { en: 'The signature cut', ar: 'القصّة المميزة' },
    body: {
      en: 'The chair leans back, the clippers start at the nape and work up. Forty five minutes of measured passes, then the neck is cleaned and the line is set.',
      ar: 'الكرسي يرجع لورا، والماكينة تبدأ من تحت وتطلع. خمسة وأربعين دقيقة بتمريرة محسوبة، وبعدها تتظبط الرقبة والخط.',
    },
    meta: { en: '45 min · 250 EGP', ar: '٤٥ دقيقة · ٢٥٠ جنيه' },
  },
  {
    key: 'beard',
    title: { en: 'The beard sculpt', ar: 'تحديد الدقن' },
    body: {
      en: 'The clipper changes guard, the head tips to the side and the cheek line is drawn in short strokes. Hot towel, then the razor for the edges.',
      ar: 'المشط بيتغير، والراس تميل على الجنب، وخط الخد بيتحدد بغرز قصيرة. فوطة سخنة، وبعدها الموس على الأطراف.',
    },
    meta: { en: '30 min · 150 EGP', ar: '٣٠ دقيقة · ١٥٠ جنيه' },
  },
  {
    key: 'finish',
    title: { en: 'The finish', ar: 'اللمسة الأخيرة' },
    body: {
      en: 'Brush down, powder on the neck, a last look in the mirror. The chair turns, and the next one is already waiting.',
      ar: 'فرشاة على الكتف، بودرة على الرقبة، ونظرة أخيرة في المراية. الكرسي يلف، واللي بعده مستني.',
    },
    meta: { en: 'Part of every visit', ar: 'جزء من كل زيارة' },
  },
];

// The wide film carries the whole session; the close-up only appears over the
// beard beat, framed as an inset. Swapping in a real shoot means replacing these
// two files (one wide, one close) and nothing else.
const WIDE = '/media/story-a.mp4';
const CLOSE = '/media/story-b.mp4';
const WIDE_SLICES = [
  { from: 0, to: 0.42 },
  { from: 0.42, to: 0.72 },
  { from: 0.72, to: 1 },
];
const CLOSE_BEAT = 1;

const ramp = (x: number) => Math.min(1, Math.max(0, x));

export function StoryScroll() {
  const { pick } = useLang();
  const wrap = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLVideoElement>(null);
  const b = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<'scrub' | 'still'>('still');
  const [ready, setReady] = useState(false);
  const [beat, setBeat] = useState(0);
  const [local, setLocal] = useState(0);
  const [opacity, setOpacity] = useState(0);

  useEffect(() => {
    const decide = () => {
      const wide = window.matchMedia('(min-width: 900px)').matches;
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setMode(wide && !calm ? 'scrub' : 'still');
    };
    decide();
    window.addEventListener('resize', decide);
    return () => window.removeEventListener('resize', decide);
  }, []);

  // The films are only fetched once the section is close to the screen.
  useEffect(() => {
    const el = wrap.current;
    if (!el || mode !== 'scrub') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setReady(true);
          io.disconnect();
        }
      },
      { rootMargin: '500px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [mode]);

  // With preload="metadata" the browser will not fetch a frame until asked, and a
  // film with no metadata cannot be scrubbed, so ask as soon as the section is close.
  useEffect(() => {
    if (!ready) return;
    a.current?.load();
    b.current?.load();
  }, [ready]);

  useEffect(() => {
    if (mode !== 'scrub' || !ready) return;
    const films = [a.current, b.current];
    let frame = 0;
    const paint = () => {
      frame = 0;
      const el = wrap.current;
      if (!el) return;
      const travel = el.offsetHeight - window.innerHeight;
      const passed = Math.min(Math.max(-el.getBoundingClientRect().top, 0), Math.max(travel, 1));
      const p = travel > 0 ? passed / travel : 0;
      const n = BEATS.length;
      const index = Math.min(n - 1, Math.floor(p * n));
      const within = p * n - index;
      setBeat(index);
      setLocal(within);

      const slice = WIDE_SLICES[index];
      const wide = films[0];
      if (wide && wide.duration) {
        const time = (slice.from + (slice.to - slice.from) * within) * wide.duration;
        if (Math.abs(wide.currentTime - time) > 0.05) wide.currentTime = time;
      }
      const close = films[1];
      if (index === CLOSE_BEAT && close && close.duration) {
        const time = within * close.duration;
        if (Math.abs(close.currentTime - time) > 0.05) close.currentTime = time;
      }
      setOpacity(index === CLOSE_BEAT ? ramp(within / 0.12) * ramp((1 - within) / 0.12) : 0);
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [mode, ready]);

  const textOpacity = mode === 'scrub' ? Math.min(ramp(local / 0.1), ramp((1 - local) / 0.1)) : 1;
  const active = BEATS[beat];

  if (mode === 'still') {
    return (
      <section className="mx-auto max-w-6xl px-5 py-20">
        <p className="text-[11px] uppercase tracking-[0.22em] text-brass">{pick('A session in the chair', 'جلسة على الكرسي')}</p>
        <h2 className="mt-3 font-display text-4xl leading-tight md:text-5xl">{pick('One customer, start to finish', 'عميل واحد، من أول لمسة لآخرها')}</h2>
        <div className="mt-10 space-y-6">
          {BEATS.map((b, i) => (
            <article key={b.key} className="card-flush overflow-hidden">
              <img
                src={i === CLOSE_BEAT ? '/media/story-b.jpg' : '/media/story-a.jpg'}
                alt=""
                loading="lazy"
                className="h-56 w-full object-cover opacity-90"
              />
              <div className="p-6">
                <p className="text-[11px] uppercase tracking-[0.2em] text-brass">{pick(b.meta.en, b.meta.ar)}</p>
                <h3 className="mt-2 font-display text-2xl">{pick(b.title.en, b.title.ar)}</h3>
                <p className="mt-2 text-sm text-muted">{pick(b.body.en, b.body.ar)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section ref={wrap} className="relative h-[300vh]" aria-label="A session in the chair">
      <div className="sticky top-0 h-screen overflow-hidden">
        <video
          ref={a}
          className="absolute inset-0 h-full w-full object-cover"
          poster="/media/story-a.jpg"
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          src={ready ? WIDE : undefined}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/75 to-ink/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/40" />

        {/* The close-up angle, framed rather than full-bleed: it was shot tight, so
            it reads as a deliberate second camera instead of a soft background. */}
        <div
          className="pointer-events-none absolute bottom-24 end-6 w-[34%] max-w-md overflow-hidden rounded-lg border border-cream/15 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]"
          style={{ opacity: opacity, transform: `translateY(${(1 - opacity) * 18}px) scale(${0.96 + opacity * 0.04})` }}
          aria-hidden="true"
        >
          <video
            ref={b}
            className="aspect-video h-full w-full object-cover"
            poster="/media/story-b.jpg"
            muted
            playsInline
            preload="metadata"
            tabIndex={-1}
            src={ready ? CLOSE : undefined}
          />
          <span className="absolute bottom-2 start-3 text-[9px] uppercase tracking-[0.2em] text-cream/60">Second camera</span>
        </div>

        <div className="relative mx-auto flex h-full max-w-6xl items-center px-5">
          <div className="max-w-lg" style={{ opacity: textOpacity, transform: `translateY(${(1 - textOpacity) * 14}px)` }}>
            <p className="text-[11px] uppercase tracking-[0.22em] text-brass">
              {String(beat + 1).padStart(2, '0')} / {String(BEATS.length).padStart(2, '0')} · {pick(active.meta.en, active.meta.ar)}
            </p>
            <h2 className="mt-4 font-display text-5xl leading-[0.95] md:text-6xl">{pick(active.title.en, active.title.ar)}</h2>
            <p className="mt-5 text-base leading-relaxed text-cream/75 md:text-lg">{pick(active.body.en, active.body.ar)}</p>
          </div>

          <ol className="absolute bottom-14 start-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.18em] text-cream/40">
            {BEATS.map((b, i) => (
              <li key={b.key} className={i === beat ? 'text-brass' : undefined}>
                <span className="me-2 inline-block h-px w-8 align-middle" style={{ backgroundColor: i <= beat ? 'currentColor' : 'rgba(255,255,255,0.18)' }} />
                {pick(b.title.en, b.title.ar)}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
