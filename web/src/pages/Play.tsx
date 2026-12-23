import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Reveal } from '../components/motion';
import { useLang } from '../lib/i18n';
import { digits } from '../lib/utils';
import { Badge } from '../components/ui';

type Wait = { openNow: boolean; nextSlotLabel: string | null; nextSlotDate: string | null; waitMinutes: number | null; queue: number };

function WaitBanner() {
  const { t, lang } = useLang();
  const { data } = useQuery({ queryKey: ['wait'], queryFn: () => api.get<Wait>('/wait'), refetchInterval: 60_000 });
  if (!data) return null;
  const label =
    data.waitMinutes === null
      ? t('play.closed')
      : data.openNow
        ? t('play.freeNow')
        : t('play.nextChair', { time: digits(data.nextSlotLabel ?? '', lang), minutes: data.waitMinutes ?? 0 });
  return (
    <div className="card mb-8 flex flex-wrap items-center justify-between gap-4 border-brass/30">
      <div>
        <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.realQueue')}</p>
        <p className="mt-2 font-display text-2xl">{label}</p>
        <p className="mt-1 text-sm text-muted">
          {data.queue > 0 ? t(data.queue === 1 ? 'play.aheadOne' : 'play.aheadMany', { count: data.queue }) : t('play.noneAhead')} {t('play.updatedLive')}
        </p>
      </div>
      <Link to="/book" className="btn btn-primary">{t('play.bookNext')}</Link>
    </div>
  );
}

function BladeStop() {
  const { t, lang } = useLang();
  const [running, setRunning] = useState(false);
  const [pos, setPos] = useState(0.5);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(3);
  const [zone, setZone] = useState({ center: 0.5, width: 0.28 });
  const [best, setBest] = useState(() => Number(localStorage.getItem('fb-blade-best') ?? 0));
  const [result, setResult] = useState<'hit' | 'miss' | null>(null);
  const posRef = useRef(0.5);
  const dirRef = useRef(1);
  const speedRef = useRef(0.55);
  const zoneRef = useRef(zone);
  const rafRef = useRef<number | null>(null);

  useEffect(() => { zoneRef.current = zone; }, [zone]);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(48, now - last) / 1000;
      last = now;
      let next = posRef.current + dirRef.current * speedRef.current * dt;
      if (next > 1) { next = 1; dirRef.current = -1; }
      if (next < 0) { next = 0; dirRef.current = 1; }
      posRef.current = next;
      setPos(next);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [running]);

  const reset = useCallback(() => {
    setScore(0); setStreak(0); setLives(3); setResult(null);
    setZone({ center: 0.5, width: 0.28 });
    speedRef.current = 0.55;
    posRef.current = 0.5; dirRef.current = 1;
    setPos(0.5);
    setRunning(true);
  }, []);

  const stop = useCallback(() => {
    if (!running) return;
    const z = zoneRef.current;
    const hit = Math.abs(posRef.current - z.center) <= z.width / 2;
    setResult(hit ? 'hit' : 'miss');
    if (hit) {
      const nextScore = score + 10 + streak * 5;
      setScore(nextScore);
      setStreak(streak + 1);
      if (nextScore > best) { setBest(nextScore); localStorage.setItem('fb-blade-best', String(nextScore)); }
      setZone({ center: 0.15 + Math.random() * 0.7, width: Math.max(0.08, z.width - 0.02) });
      speedRef.current = Math.min(1.6, speedRef.current + 0.07);
    } else {
      const nextLives = lives - 1;
      setLives(nextLives);
      setStreak(0);
      if (nextLives <= 0) setRunning(false);
    }
  }, [running, score, streak, lives, best]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); if (running) stop(); else reset(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, stop, reset]);

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.gameOne')}</p>
          <p className="font-display text-2xl">{t('play.bladeStop')}</p>
        </div>
        <div className="flex gap-4 text-sm">
          <span>{t('play.score')} <strong className="text-brass">{digits(score, lang)}</strong></span>
          <span>{t('play.streak')} <strong>{digits(streak, lang)}</strong></span>
          <span>{t('play.best')} <strong>{digits(best, lang)}</strong></span>
          <span>{'✂'.repeat(Math.max(0, lives))}</span>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">Stop the blade inside the gold band. The band narrows and the blade speeds up with every hit. Space or tap.</p>
      <button onClick={running ? stop : reset} className="relative block h-24 w-full overflow-hidden rounded-2xl border border-cream/15 bg-ink" aria-label="Stop the blade">
        <span className="absolute inset-y-0 rounded-lg bg-brass/30" style={{ left: `${(zone.center - zone.width / 2) * 100}%`, width: `${zone.width * 100}%` }} />
        <span className="absolute inset-y-2 w-[3px] rounded bg-cream shadow-glow" style={{ left: `calc(${pos * 100}% - 1px)` }} />
        {!running && (
          <span className="absolute inset-0 flex items-center justify-center font-display text-xl text-cream">
            {lives <= 0 ? 'Done - ' + digits(score, lang) + ' points. Tap to play again.' : 'Tap to start'}
          </span>
        )}
      </button>
      <p className={'mt-3 h-5 text-sm ' + (result === 'hit' ? 'text-emerald-300' : result === 'miss' ? 'text-red-300' : 'text-muted')}>
        {result === 'hit' ? 'Clean cut. Keep the streak.' : result === 'miss' ? 'Slipped. One scissors gone.' : ''}
      </p>
    </div>
  );
}

const STYLES = [
  { key: 'fade', label: 'Skin fade', art: '✂️' },
  { key: 'beard', label: 'Beard sculpt', art: '🧔' },
  { key: 'crop', label: 'Textured crop', art: '💈' },
  { key: 'shave', label: 'Hot towel', art: '🪒' },
  { key: 'colour', label: 'Beard colour', art: '🎨' },
  { key: 'kids', label: 'Kids cut', art: '🧒' },
];

type GameCard = { id: number; key: string; label: string; art: string };

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function StyleMatch() {
  const { t, lang } = useLang();
  const [cards, setCards] = useState<GameCard[]>([]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('fb-match-best') ?? 0));

  const deal = useCallback(() => {
    const deck = shuffle(STYLES.flatMap((s) => [{ ...s }, { ...s }])).map((c, i) => ({ id: i, ...c }));
    setCards(deck);
    setFlipped([]);
    setMatched([]);
    setMoves(0);
  }, []);

  useEffect(() => { deal(); }, [deal]);

  const flip = (card: GameCard) => {
    if (flipped.length === 2 || flipped.includes(card.id) || matched.includes(card.key)) return;
    const next = [...flipped, card.id];
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const a = cards.find((c) => c.id === next[0])!;
      const b = cards.find((c) => c.id === next[1])!;
      if (a.key === b.key) {
        setTimeout(() => { setMatched((m) => [...m, a.key]); setFlipped([]); }, 450);
      } else {
        setTimeout(() => setFlipped([]), 800);
      }
    }
  };

  const won = matched.length === STYLES.length;
  useEffect(() => {
    if (!won || moves === 0) return;
    if (best === 0 || moves < best) { setBest(moves); localStorage.setItem('fb-match-best', String(moves)); }
  }, [won, moves, best]);

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.gameTwo')}</p>
          <p className="font-display text-2xl">{t('play.styleMatch')}</p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span>{t('play.moves')} <strong className="text-brass">{moves}</strong></span>
          <span>Best <strong>{best === 0 ? '—' : best}</strong></span>
          <button onClick={deal} className="rounded-lg border border-cream/15 px-3 py-1 text-xs hover:border-brass/60">{t('play.shuffle')}</button>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">{t('play.pairs')}</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {cards.map((c) => {
          const isOpen = flipped.includes(c.id) || matched.includes(c.key);
          return (
            <button key={c.id} onClick={() => flip(c)} className={'h-24 rounded-xl border text-center transition ' + (isOpen ? 'border-brass/60 bg-brass/10' : 'border-cream/10 bg-slate2 hover:border-cream/30')} aria-label={isOpen ? c.label : 'Hidden card'}>
              <span className="flex h-full flex-col items-center justify-center gap-1">
                <span className="text-2xl">{isOpen ? c.art : '💈'}</span>
                <span className={'text-xs ' + (isOpen ? 'text-cream' : 'text-muted')}>{isOpen ? c.label : '?'}</span>
              </span>
            </button>
          );
        })}
      </div>
      {won && <p className="mt-4 font-display text-xl text-brass">{t('play.won', { moves })}</p>}
    </div>
  );
}

export function Play() {
  const { t, lang } = useLang();
  return (
    <section className="mx-auto max-w-5xl px-5 pb-24 pt-32">
      <Badge>{t('play.kicker')}</Badge>
      <h1 className="mt-4 font-display text-5xl leading-[1.02] md:text-6xl">
        <Reveal>
          <span className="line"><span>{t('play.line1')}</span></span>
          <span className="line"><span className="text-brass">{t('play.line2')}</span></span>
        </Reveal>
      </h1>
      <p className="mt-4 max-w-xl text-muted">{t('play.lead')}</p>
      <div className="mt-8">
        <WaitBanner />
        <div className="grid gap-4 lg:grid-cols-2">
          <BladeStop />
          <StyleMatch />
        </div>
        <p className="mt-6 text-xs text-muted">{t('play.parents')}</p>
      </div>
    </section>
  );
}
