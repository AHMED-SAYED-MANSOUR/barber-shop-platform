import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

function useLockScroll(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [open]);
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
}

/** A centred sheet that opens over the page, for one service or one offer. */
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useLockScroll(open);
  useEscape(open, onClose);

  useEffect(() => {
    if (!open) { setShown(false); return; }
    const id = requestAnimationFrame(() => setShown(true));
    panel.current?.focus();
    return () => cancelAnimationFrame(id);
  }, [open]);

  if (!open) return null;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close" className={'overlay-backdrop ' + (shown ? 'is-open' : '')} onClick={onClose} />
      <div ref={panel} tabIndex={-1} className={'overlay-panel ' + (shown ? 'is-open' : '')}>
        <button type="button" onClick={onClose} className="absolute end-4 top-4 rounded-full border border-cream/15 p-2 text-muted transition hover:border-brass/60 hover:text-brass" aria-label="Close">
          <X size={16} />
        </button>
        {children}
      </div>
    </div>
  );
}

export type LightboxItem = { src: string; title: string; subtitle?: string | null };

/** Full-screen photo viewer with arrows and swipe-friendly buttons. */
export function Lightbox({ items, index, onClose, onIndex }: { items: LightboxItem[]; index: number | null; onClose: () => void; onIndex: (next: number) => void }) {
  const open = index !== null;
  useLockScroll(open);
  useEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onIndex(((index ?? 0) + 1) % items.length);
      if (e.key === 'ArrowLeft') onIndex(((index ?? 0) - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, index, items.length, onIndex]);

  if (index === null || items.length === 0) return null;
  const item = items[index];
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={item.title}>
      <button type="button" aria-label="Close" className="overlay-backdrop is-open" onClick={onClose} />
      <figure className="lightbox-figure">
        <img key={item.src} src={item.src} alt={item.title} className="lightbox-img" />
        <figcaption className="mt-4 text-center">
          <p className="font-display text-2xl">{item.title}</p>
          {item.subtitle ? <p className="text-sm text-muted">{item.subtitle}</p> : null}
        </figcaption>
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => onIndex((index - 1 + items.length) % items.length)} className="lightbox-arrow start-2 sm:start-6" aria-label="Previous photo">
              <ChevronLeft size={22} className="rtl-flip" />
            </button>
            <button type="button" onClick={() => onIndex((index + 1) % items.length)} className="lightbox-arrow end-2 sm:end-6" aria-label="Next photo">
              <ChevronRight size={22} className="rtl-flip" />
            </button>
          </>
        )}
        <button type="button" onClick={onClose} className="absolute end-4 top-4 rounded-full border border-cream/20 bg-ink/70 p-2 text-cream transition hover:border-brass/70 hover:text-brass" aria-label="Close">
          <X size={18} />
        </button>
      </figure>
    </div>
  );
}
