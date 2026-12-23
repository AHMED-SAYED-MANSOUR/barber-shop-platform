import { useState } from 'react';

type Props = {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
};

// A photo that fails to load still leaves something deliberate on the page: the
// shop mark on a dark panel, never a broken icon or an empty box.
export function Photo({ src, alt, className = '', loading = 'lazy' }: Props) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} flex items-center justify-center bg-gradient-to-br from-coal via-ink to-coal`}
      >
        <span className="font-display text-xs tracking-[0.3em] text-brass/70">F&amp;B</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
