import { digits } from '../lib/utils';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useSmoothScroll() {
  useEffect(() => {
    if (reducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, smoothWheel: true });
    const onScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onScroll);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    document.fonts?.ready.then(refresh).catch(() => undefined);
    return () => {
      window.removeEventListener('load', refresh);
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
}

type RevealProps = { children: ReactNode; className?: string; delay?: number; start?: string };

export function Reveal({ children, className = '', delay = 0, start = 'top 85%' }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const targets = el.querySelectorAll('.line > span');
    const nodes: Element[] = targets.length > 0 ? Array.from(targets) : [el];
    const tween = gsap.fromTo(
      nodes,
      { yPercent: targets.length > 0 ? 110 : 0, y: targets.length > 0 ? 0 : 48, autoAlpha: targets.length > 0 ? 1 : 0 },
      { yPercent: 0, y: 0, autoAlpha: 1, duration: 1.1, ease: 'expo.out', stagger: 0.09, delay, scrollTrigger: { trigger: el, start, once: true } },
    );
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, [delay, start]);
  return <div ref={ref} className={className}>{children}</div>;
}

export function Stagger({ children, className = '', y = 60, start = 'top 82%' }: { children: ReactNode; className?: string; y?: number; start?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const items = el.children;
    if (!items.length) return;
    const tween = gsap.fromTo(items, { y, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: el, start, once: true } });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, [y, start]);
  return <div ref={ref} className={className}>{children}</div>;
}

export function Parallax({ children, speed = 0.18, className = '' }: { children: ReactNode; speed?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const tween = gsap.fromTo(el, { yPercent: -speed * 50 }, {
      yPercent: speed * 50, ease: 'none',
      scrollTrigger: { trigger: el.parentElement ?? el, start: 'top bottom', end: 'bottom top', scrub: true },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, [speed]);
  return <div ref={ref} className={className}>{children}</div>;
}

export function Counter({ to, decimals = 0, suffix = '', prefix = '', className = '', lang = 'en' }: { to: number; decimals?: number; suffix?: string; prefix?: string; className?: string; lang?: 'en' | 'ar' }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const render = (v: number) => { el.textContent = prefix + digits(v.toFixed(decimals), lang) + suffix; };
    if (reducedMotion()) { render(to); return; }
    const state = { value: 0 };
    const tween = gsap.to(state, { value: to, duration: 1.8, ease: 'power2.out', onUpdate: () => render(state.value), scrollTrigger: { trigger: el, start: 'top 92%', once: true } });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, [to, decimals, prefix, suffix, lang]);
  return <span ref={ref} className={className}>{prefix + digits((0).toFixed(decimals), lang) + suffix}</span>;
}

export function HorizontalScroll({ children, className = '', trackClassName = '' }: { children: ReactNode; className?: string; trackClassName?: string }) {
  const section = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sectionEl = section.current;
    const trackEl = track.current;
    if (!sectionEl || !trackEl || reducedMotion()) return;
    const getDistance = () => Math.max(0, trackEl.scrollWidth - window.innerWidth + 40);
    const tween = gsap.to(trackEl, {
      x: () => -getDistance(),
      ease: 'none',
      scrollTrigger: {
        trigger: sectionEl, start: 'top top', end: () => '+' + (getDistance() + window.innerHeight * 0.3),
        pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1,
      },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); gsap.set(trackEl, { x: 0 }); };
  }, []);
  return (
    <div ref={section} className={className}>
      <div ref={track} className={trackClassName}>{children}</div>
    </div>
  );
}

/**
 * A real horizontal strip: the browser scrolls it with a swipe, a trackpad or
 * the scrollbar, and a mouse drags it. Clicks that end a drag are swallowed so
 * dragging never opens a card by accident.
 */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let down = false;
    let startX = 0;
    let startLeft = 0;
    let moved = 0;
    let suppress = false;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return; // touch keeps the browser's own scrolling
      down = true;
      moved = 0;
      startX = e.clientX;
      startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 6) {
        el.scrollLeft = startLeft - dx;
        e.preventDefault();
      }
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      if (moved > 6) {
        suppress = true;
        setTimeout(() => { suppress = false; }, 50);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!suppress) return;
      e.preventDefault();
      e.stopPropagation();
      suppress = false;
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('click', onClick, true);
    };
  }, []);
  return ref;
}

/** A hairline of gold that fills as the page is read. */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(paint); };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={bar} aria-hidden className="scroll-progress" />;
}

export function Magnetic({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || reducedMotion()) return;
    const move = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      gsap.to(el, { x: (e.clientX - rect.left - rect.width / 2) * 0.22, y: (e.clientY - rect.top - rect.height / 2) * 0.22, duration: 0.4 });
    };
    const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.6, ease: 'expo.out' });
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave); };
  }, []);
  return <span ref={ref} className={className} style={{ display: 'inline-block' }}>{children}</span>;
}

export function Cursor() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || reducedMotion()) return;
    const dot = document.createElement('div');
    const ring = document.createElement('div');
    dot.className = 'cursor-dot';
    ring.className = 'cursor-ring';
    document.body.append(dot, ring);
    const move = (e: MouseEvent) => {
      gsap.to(dot, { x: e.clientX - 3, y: e.clientY - 3, duration: 0.08 });
      gsap.to(ring, { x: e.clientX - 17, y: e.clientY - 17, duration: 0.35, ease: 'power3.out' });
    };
    window.addEventListener('mousemove', move);
    return () => { window.removeEventListener('mousemove', move); dot.remove(); ring.remove(); };
  }, []);
  return null;
}

export function PageTransition() {
  const location = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reducedMotion()) { window.scrollTo(0, 0); return; }
    const wipe = document.createElement('div');
    wipe.className = 'wipe';
    wipe.style.visibility = 'visible';
    document.body.appendChild(wipe);
    gsap.fromTo(wipe, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)', duration: 0.65, ease: 'expo.inOut' })
      .then(() => gsap.to(wipe, { autoAlpha: 0, duration: 0.35, onComplete: () => wipe.remove() }));
    window.scrollTo(0, 0);
    ScrollTrigger.refresh();
  }, [location.pathname]);
  return null;
}

export function MaskIn({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    const tween = gsap.fromTo(el, { clipPath: 'inset(0% 0% 100% 0%)', scale: 1.08 }, {
      clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: 1.3, ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}
