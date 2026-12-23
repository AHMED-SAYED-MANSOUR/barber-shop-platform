import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import { Photo } from './Photo';

type Props = {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  hint?: string;
};

// Upload a photo straight from the admin dashboard. The file is stored with the
// shop's own data and served from the shop's own domain, so nothing here depends
// on an outside image host.
export function ImageField({ value, onChange, label = 'Photo', hint }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('That file could not be read'));
        reader.readAsDataURL(file);
      });
      const res = await api.post<{ media: { url: string } }>('/media/upload', { filename: file.name, dataUrl });
      onChange(res.media.url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <p className="mb-2 text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
      <div className="flex items-start gap-4">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-cream/10 bg-coal">
          {value ? (
            <Photo src={value} alt={label} className="h-full w-full object-cover" loading="eager" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted"><ImagePlus size={20} /></div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-lg border border-cream/15 px-3 py-2 text-sm hover:border-brass/60 hover:text-brasslight disabled:opacity-50"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? <span className="flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Uploading</span> : value ? 'Replace photo' : 'Upload photo'}
            </button>
            {value ? (
              <button type="button" className="flex items-center gap-1 text-xs text-muted underline underline-offset-4" onClick={() => onChange('')}>
                <X size={12} /> Remove
              </button>
            ) : null}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <input
            className="field mt-2"
            placeholder="or paste an image address"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">{error ?? hint ?? 'JPEG, PNG or WebP, up to 4 MB. Shown on the public site as soon as you save.'}</p>
        </div>
      </div>
    </div>
  );
}
