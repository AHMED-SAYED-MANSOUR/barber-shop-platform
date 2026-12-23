import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/utils';
import { Reveal } from './motion';

export function Button({ className, variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' }) {
  return <button className={cn('btn', variant === 'primary' ? 'btn-primary' : 'btn-ghost', className)} {...props} />;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('field', className)} {...props} />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card', className)}>{children}</div>;
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full border border-brass/40 px-3 py-1 text-xs uppercase tracking-[0.18em] text-brasslight', className)}>{children}</span>;
}

export function SectionTitle({ kicker, title, lead }: { kicker?: string; title: string; lead?: string }) {
  return (
    <div className="mb-10 max-w-2xl">
      {kicker && <p className="mb-3 text-xs uppercase tracking-[0.3em] text-brass">{kicker}</p>}
      <h2 className="font-display text-4xl leading-[1.05] md:text-5xl">
        <Reveal><span className="line"><span>{title}</span></span></Reveal>
      </h2>
      {lead && <p className="mt-4 text-muted">{lead}</p>}
    </div>
  );
}
