import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
}

export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(
      el.querySelectorAll('.line > span'),
      { yPercent: 110 },
      { yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay, immediateRender: false, scrollTrigger: { trigger: el, start: 'top 88%', once: true } },
    );
    return () => { tween.scrollTrigger?.kill(); tween.kill(); };
  }, [delay]);
  return <div ref={ref} className={className}>{children}</div>;
}

export function Magnetic({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      gsap.to(el, { x: (e.clientX - rect.left - rect.width / 2) * 0.18, y: (e.clientY - rect.top - rect.height / 2) * 0.18, duration: 0.4 });
    };
    const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: 'expo.out' });
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave); };
  }, []);
  return <span ref={ref} className={className} style={{ display: 'inline-block' }}>{children}</span>;
}

export function Cursor() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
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
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wipe = document.createElement('div');
    wipe.className = 'wipe';
    wipe.style.visibility = 'visible';
    document.body.appendChild(wipe);
    gsap.fromTo(wipe, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)', duration: 0.6, ease: 'expo.inOut' })
      .then(() => gsap.to(wipe, { autoAlpha: 0, duration: 0.3, onComplete: () => wipe.remove() }));
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return null;
}
