import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Scissors, Users } from 'lucide-react';
import { api } from '../lib/api';
import { SectionTitle } from '../components/ui';

type Snapshot = {
  nowServing: { ticket: number; name: string; service: string } | null;
  calledNext: { ticket: number; name: string } | null;
  waitingCount: number;
  doneToday: number;
  averageMinutes: number;
  estimatedForNewArrival: number;
  queue: { ticket: number; name: string; service: string; ahead: number; estimatedMinutes: number }[];
  services: { id: string; name: string; minutes: number }[];
  updatedAt: string;
};

export function Queue() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['queue'], queryFn: () => api.get<Snapshot>('/queue'), refetchInterval: 30000 });
  const [form, setForm] = useState({ name: '', phone: '', serviceId: '' });
  const [mine, setMine] = useState<{ ticket: number; estimatedMinutes: number } | null>(null);

  // The shop pushes a ping whenever the queue changes, so the screen is live
  // without hammering the API. It falls back to the 30s poll above if SSE drops.
  useEffect(() => {
    const source = new EventSource('/api/queue/stream');
    source.addEventListener('queue', () => qc.invalidateQueries({ queryKey: ['queue'] }));
    return () => source.close();
  }, [qc]);

  const join = useMutation({
    mutationFn: () => api.post<{ entry: { ticket: number }; estimatedMinutes: number }>('/queue/join', {
      name: form.name,
      phone: form.phone || undefined,
      serviceId: form.serviceId || undefined,
    }),
    onSuccess: (res) => {
      setMine({ ticket: res.entry.ticket, estimatedMinutes: res.estimatedMinutes });
      setForm({ name: '', phone: '', serviceId: '' });
      qc.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker="Walk in" title="The queue, live" lead="No appointment? Take a ticket here or at the desk. This page updates itself as the chair frees up." />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Now in the chair</p>
          <p className="mt-2 font-display text-3xl text-brass">{data?.nowServing ? `#${data.nowServing.ticket}` : 'Free'}</p>
          <p className="text-sm text-muted">{data?.nowServing ? `${data.nowServing.name} · ${data.nowServing.service}` : 'The chair is empty right now'}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">Waiting</p>
          <p className="mt-2 font-display text-3xl">{data?.waitingCount ?? 0}</p>
          <p className="text-sm text-muted">{data?.doneToday ?? 0} served today</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">If you join now</p>
          <p className="mt-2 font-display text-3xl">{data?.estimatedForNewArrival ?? 0}<span className="ml-1 text-base text-muted">min</span></p>
          <p className="text-sm text-muted">Average cut {data?.averageMinutes ?? 30} min</p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 className="mb-4 font-display text-2xl">In line</h2>
          {data?.queue.length ? (
            <ol className="space-y-3">
              {data.queue.map((q) => (
                <li key={q.ticket} className="card flex items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-4">
                    <span className="font-display text-2xl text-brass">#{q.ticket}</span>
                    <div>
                      <p className="font-medium">{q.name}</p>
                      <p className="text-xs text-muted">{q.service}</p>
                    </div>
                  </div>
                  <div className="text-right text-sm">
                    <p className="flex items-center justify-end gap-1 text-muted"><Users size={14} /> {q.ahead === 0 ? 'Next up' : `${q.ahead} ahead`}</p>
                    <p className="flex items-center justify-end gap-1"><Clock size={14} /> about {q.estimatedMinutes} min</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="card p-6 text-sm text-muted">Nobody is waiting. Walk in and you are next.</p>
          )}
        </div>

        <div className="card h-fit p-6">
          <h2 className="font-display text-2xl">Take a ticket</h2>
          <p className="mt-1 text-sm text-muted">We hold your place and show your wait here.</p>
          {mine ? (
            <div className="mt-4 rounded-xl border border-brass/30 bg-brass/5 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-brass">Your ticket</p>
              <p className="font-display text-4xl">#{mine.ticket}</p>
              <p className="text-sm text-muted">About {mine.estimatedMinutes} minutes. Watch this page, or listen for your number.</p>
            </div>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join.mutate(); }}>
              <input className="field" placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
              <input className="field" placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <select className="field" value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
                <option value="">Any service</option>
                {(data?.services ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.minutes} min</option>)}
              </select>
              <button className="btn btn-primary w-full" disabled={join.isPending || form.name.trim().length < 2}>
                <Scissors size={16} /> {join.isPending ? 'Taking your place...' : 'Join the queue'}
              </button>
              {join.error ? <p className="text-sm text-red-300">{(join.error as Error).message}</p> : null}
            </form>
          )}
          <p className="mt-4 text-xs text-muted">Updated {data ? new Date(data.updatedAt).toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' }) : '—'} Cairo time.</p>
        </div>
      </div>
    </section>
  );
}
