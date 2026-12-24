import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { Brush, Droplets, Palette, Scissors, Smile, Sparkles, User, Waves, Wind, Zap } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, type GalleryItem } from '../lib/api';
import { Reveal } from '../components/motion';
import { useLang } from '../lib/i18n';
import { digits } from '../lib/utils';
import { resolvePhoto } from '../lib/photos';
import { Photo } from '../components/Photo';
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

/* ---------------------------------------------------------------- blade stop */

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
    speedRef.current = 0.45 + Math.random() * 0.35;
    posRef.current = Math.random(); dirRef.current = Math.random() > 0.5 ? 1 : -1;
    setPos(posRef.current);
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
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.bladeStop')}</p>
          <p className="font-display text-2xl">{t('play.bladeTitle')}</p>
        </div>
        <div className="flex gap-4 text-sm">
          <span>{t('play.score')} <strong className="text-brass">{digits(score, lang)}</strong></span>
          <span>{t('play.streak')} <strong>{digits(streak, lang)}</strong></span>
          <span>{t('play.best')} <strong>{digits(best, lang)}</strong></span>
          <span>{'✂'.repeat(Math.max(0, lives))}</span>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">{t('play.bladeHint')}</p>
      <button onClick={running ? stop : reset} className="relative block h-24 w-full overflow-hidden rounded-2xl border border-cream/15 bg-ink" aria-label={t('play.bladeStop')}>
        <span className="absolute inset-y-0 rounded-lg bg-brass/30" style={{ left: `${(zone.center - zone.width / 2) * 100}%`, width: `${zone.width * 100}%` }} />
        <span className="absolute inset-y-2 w-[3px] rounded bg-cream shadow-glow" style={{ left: `calc(${pos * 100}% - 1px)` }} />
        {!running && (
          <span className="absolute inset-0 flex items-center justify-center font-display text-xl text-cream">
            {lives <= 0 ? t('play.done', { score: digits(score, lang) }) : t('play.tapToStart')}
          </span>
        )}
      </button>
      <p className={'mt-3 h-5 text-sm ' + (result === 'hit' ? 'text-emerald-300' : result === 'miss' ? 'text-red-300' : 'text-muted')}>
        {result === 'hit' ? t('play.cleanCut') : result === 'miss' ? t('play.slipped') : ''}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- style match */

type Icon = ComponentType<{ size?: number | string; className?: string }>;

const STYLES: { key: string; label: string; art: Icon }[] = [
  { key: 'fade', label: 'Skin fade', art: Scissors },
  { key: 'beard', label: 'Beard sculpt', art: Brush },
  { key: 'crop', label: 'Textured crop', art: Wind },
  { key: 'shave', label: 'Hot towel', art: Droplets },
  { key: 'colour', label: 'Beard colour', art: Palette },
  { key: 'kids', label: 'Kids cut', art: Smile },
  { key: 'buzz', label: 'Buzz cut', art: Zap },
  { key: 'classic', label: 'Side part', art: User },
  { key: 'curly', label: 'Curly top', art: Waves },
];

type GameCard = { id: number; key: string; label: string; art: Icon };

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
  const [pairs, setPairs] = useState(6);
  const [best, setBest] = useState(() => Number(localStorage.getItem('fb-match-best') ?? 0));

  // A different handful of styles every deal, so the board is never the same twice.
  const deal = useCallback(() => {
    const howMany = 4 + Math.floor(Math.random() * 3); // 4, 5 or 6 pairs
    const picked = shuffle(STYLES).slice(0, howMany);
    const deck = shuffle(picked.flatMap((s) => [{ ...s }, { ...s }])).map((c, i) => ({ id: i, ...c }));
    setPairs(howMany);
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

  const won = matched.length === pairs && cards.length > 0;
  useEffect(() => {
    if (!won || moves === 0) return;
    if (best === 0 || moves < best) { setBest(moves); localStorage.setItem('fb-match-best', String(moves)); }
  }, [won, moves, best]);

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.styleMatch')}</p>
          <p className="font-display text-2xl">{t('play.matchTitle')}</p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span>{t('play.moves')} <strong className="text-brass">{digits(moves, lang)}</strong></span>
          <span>{t('play.best')} <strong>{best === 0 ? '—' : digits(best, lang)}</strong></span>
          <button onClick={deal} className="rounded-lg border border-cream/15 px-3 py-1 text-xs hover:border-brass/60">{t('play.shuffle')}</button>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">{t('play.pairs', { count: pairs })}</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {cards.map((c) => {
          const isOpen = flipped.includes(c.id) || matched.includes(c.key);
          return (
            <button key={c.id} onClick={() => flip(c)} className={'h-24 rounded-xl border text-center transition ' + (isOpen ? 'border-brass/60 bg-brass/10' : 'border-cream/10 bg-slate2 hover:border-cream/30')} aria-label={isOpen ? c.label : t('play.hiddenCard')}>
              <span className="flex h-full flex-col items-center justify-center gap-1">
                {isOpen ? <c.art size={22} className="text-brass" /> : <Scissors size={20} className="text-muted/60" />}
                <span className={'text-xs ' + (isOpen ? 'text-cream' : 'text-muted')}>{isOpen ? c.label : '?'}</span>
              </span>
            </button>
          );
        })}
      </div>
      {won && <p className="mt-4 font-display text-xl text-brass">{t('play.won', { moves: digits(moves, lang) })}</p>}
    </div>
  );
}

/* ------------------------------------------------------------ guess the cut */

function GuessTheCut() {
  const { t, lang, pick } = useLang();
  const { data } = useQuery({ queryKey: ['gallery'], queryFn: () => api.get<{ items: GalleryItem[] }>('/gallery') });
  const items = data?.items ?? [];
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [question, setQuestion] = useState<{ item: GalleryItem; options: GalleryItem[] } | null>(null);

  const title = (g: GalleryItem) => pick(g.title, g.titleAr ?? g.title);

  const nextQuestion = useCallback(() => {
    if (items.length < 4) return;
    const item = items[Math.floor(Math.random() * items.length)];
    const others = shuffle(items.filter((g) => g.id !== item.id)).slice(0, 3);
    setQuestion({ item, options: shuffle([item, ...others]) });
    setAnswer(null);
  }, [items]);

  useEffect(() => { if (!question && items.length >= 4) nextQuestion(); }, [items, question, nextQuestion]);

  const choose = (g: GalleryItem) => {
    if (!question || answer) return;
    setAnswer(g.id);
    if (g.id === question.item.id) {
      setScore((s) => s + 10 + streak * 5);
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
    setTimeout(() => { setRound((r) => r + 1); nextQuestion(); }, 1100);
  };

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.guessCut')}</p>
          <p className="font-display text-2xl">{t('play.guessTitle')}</p>
        </div>
        <div className="flex gap-4 text-sm">
          <span>{t('play.score')} <strong className="text-brass">{digits(score, lang)}</strong></span>
          <span>{t('play.streak')} <strong>{digits(streak, lang)}</strong></span>
          <span>{t('play.round')} <strong>{digits(round + 1, lang)}</strong></span>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">{t('play.guessHint')}</p>
      {question ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-cream/10">
            <Photo src={resolvePhoto(question.item.imageUrl, question.item.styleTag)} alt="" className="h-44 w-full object-cover" />
          </div>
          <div className="grid gap-2">
            {question.options.map((g) => {
              const isRight = answer ? g.id === question.item.id : false;
              const isWrongPick = answer === g.id && g.id !== question.item.id;
              return (
                <button
                  key={g.id}
                  onClick={() => choose(g)}
                  className={
                    'rounded-xl border px-3 py-3 text-start text-sm transition ' +
                    (isRight ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-200' : isWrongPick ? 'border-red-400/60 bg-red-400/10 text-red-200' : 'border-cream/10 bg-slate2 hover:border-brass/60')
                  }
                >
                  {title(g)}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">{t('play.guessWaiting')}</p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- repeat the tools */

const TOOLS: { key: string; art: Icon }[] = [
  { key: 'scissors', art: Scissors },
  { key: 'sparkle', art: Sparkles },
  { key: 'wind', art: Wind },
  { key: 'towel', art: Droplets },
];

function ToolSequence() {
  const { t, lang } = useLang();
  const [sequence, setSequence] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(false);
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  const [message, setMessage] = useState<'idle' | 'right' | 'wrong'>('idle');
  const timers = useRef<number[]>([]);

  const play = useCallback((seq: number[]) => {
    setShowing(true);
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    seq.forEach((tool, i) => {
      timers.current.push(window.setTimeout(() => setLit(tool), i * 620));
      timers.current.push(window.setTimeout(() => setLit(null), i * 620 + 380));
    });
    timers.current.push(window.setTimeout(() => { setShowing(false); setStep(0); }, seq.length * 620 + 120));
  }, []);

  const start = useCallback(() => {
    const first = [Math.floor(Math.random() * TOOLS.length)];
    setSequence(first);
    setRound(1);
    setMessage('idle');
    play(first);
  }, [play]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const tap = (index: number) => {
    if (showing || sequence.length === 0) return;
    setLit(index);
    window.setTimeout(() => setLit(null), 180);
    if (sequence[step] !== index) {
      setMessage('wrong');
      setSequence([]);
      return;
    }
    const nextStep = step + 1;
    if (nextStep === sequence.length) {
      setMessage('right');
      const grown = [...sequence, Math.floor(Math.random() * TOOLS.length)];
      setSequence(grown);
      setRound((r) => r + 1);
      window.setTimeout(() => play(grown), 700);
    } else {
      setStep(nextStep);
    }
  };

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-brass">{t('play.toolSequence')}</p>
          <p className="font-display text-2xl">{t('play.sequenceTitle')}</p>
        </div>
        <div className="flex gap-4 text-sm">
          <span>{t('play.level')} <strong className="text-brass">{digits(round, lang)}</strong></span>
          <span>{t('play.length')} <strong>{digits(sequence.length, lang)}</strong></span>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted">{t('play.sequenceHint')}</p>
      <div className="grid grid-cols-4 gap-3">
        {TOOLS.map((tool, i) => (
          <button
            key={tool.key}
            onClick={() => tap(i)}
            disabled={showing || sequence.length === 0}
            className={'h-20 rounded-xl border text-2xl transition ' + (lit === i ? 'border-brass bg-brass/30 scale-105' : 'border-cream/10 bg-slate2 hover:border-cream/30')}
            aria-label={tool.key}
          >
            <tool.art size={24} className="mx-auto text-cream/80" />
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className={'text-sm ' + (message === 'right' ? 'text-emerald-300' : message === 'wrong' ? 'text-red-300' : 'text-muted')}>
          {sequence.length === 0 ? (message === 'wrong' ? t('play.sequenceOver', { level: digits(round, lang) }) : t('play.tapToStart')) : showing ? t('play.watch') : t('play.yourTurn')}
        </p>
        <button onClick={start} className="rounded-lg border border-cream/15 px-3 py-1 text-xs hover:border-brass/60">{t('play.replay')}</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ rotation */

const GAMES = [
  { id: 'blade', Component: BladeStop },
  { id: 'match', Component: StyleMatch },
  { id: 'guess', Component: GuessTheCut },
  { id: 'sequence', Component: ToolSequence },
];

function pickPair(exclude: string[] = []): string[] {
  const pool = shuffle(GAMES.map((g) => g.id).filter((id) => !exclude.includes(id)));
  const first = pool.slice(0, 2);
  return first.length === 2 ? first : shuffle(GAMES.map((g) => g.id)).slice(0, 2);
}

function GameRotation() {
  const { t } = useLang();
  const [pair, setPair] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('fb-games') ?? 'null') as string[] | null;
      if (saved && saved.length === 2 && saved.every((id) => GAMES.some((g) => g.id === id))) return saved;
    } catch {
      // A blocked sessionStorage just means a fresh pair each visit.
    }
    return pickPair();
  });

  const save = (next: string[]) => {
    setPair(next);
    try { sessionStorage.setItem('fb-games', JSON.stringify(next)); } catch { /* ignore */ }
  };

  const swap = (index: number) => {
    const other = pair[1 - index];
    const options = shuffle(GAMES.map((g) => g.id).filter((id) => id !== other && !pair.includes(id)));
    const next = [...pair];
    next[index] = options[0] ?? pair[index];
    save(next);
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t('play.rotating')}</p>
        <button onClick={() => save(pickPair(pair))} className="rounded-lg border border-cream/15 px-3 py-1 text-xs hover:border-brass/60">{t('play.otherTwo')}</button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {pair.map((id, index) => {
          const game = GAMES.find((g) => g.id === id) ?? GAMES[0];
          const Game = game.Component;
          return (
            <div key={id} className="relative">
              <Game />
              <button onClick={() => swap(index)} className="absolute end-4 top-4 rounded-lg border border-cream/15 px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-muted hover:border-brass/60 hover:text-brass">
                {t('play.swap')}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function Play() {
  const { t } = useLang();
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
        <GameRotation />
        <p className="mt-6 text-xs text-muted">{t('play.parents')}</p>
      </div>
    </section>
  );
}
