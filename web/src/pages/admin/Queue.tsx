import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';

type Entry = { id: string; ticket: number; name: string; phone: string | null; status: string; service: string | null; joinedAt: string };
type Payload = { entries: Entry[]; snapshot: { nowServing: { ticket: number } | null; waitingCount: number; doneToday: number; averageMinutes: number } };

const ACTIONS: Record<string, { label: string; action: string }[]> = {
  WAITING: [{ label: 'Call', action: 'call' }, { label: 'Cancel', action: 'cancel' }],
  CALLED: [{ label: 'Start', action: 'start' }, { label: 'Cancel', action: 'cancel' }],
  IN_SERVICE: [{ label: 'Done', action: 'done' }],
};

export function AdminQueue() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-queue'], queryFn: () => api.get<Payload>('/admin/queue'), refetchInterval: 20000 });
  const [form, setForm] = useState({ name: '', phone: '' });

  const move = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) => api.post(`/admin/queue/${id}/${action}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-queue'] }),
  });
  const add = useMutation({
    mutationFn: () => api.post('/admin/queue', { name: form.name, phone: form.phone || undefined }),
    onSuccess: () => { setForm({ name: '', phone: '' }); qc.invalidateQueries({ queryKey: ['admin-queue'] }); },
  });

  const live = (data?.entries ?? []).filter((e) => ['WAITING', 'CALLED', 'IN_SERVICE'].includes(e.status));

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Walk-ins</p>
      <h1 className="mb-2 font-display text-4xl">Queue</h1>
      <p className="mb-6 max-w-2xl text-sm text-muted">The board the desk works from. Every change reaches the customer's phone on the queue page within a second.</p>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-3 text-sm"><span className="text-muted">In the chair</span> <strong className="text-brass">{data?.snapshot.nowServing ? `#${data.snapshot.nowServing.ticket}` : 'free'}</strong></div>
        <div className="card px-4 py-3 text-sm"><span className="text-muted">Waiting</span> <strong className="text-brass">{data?.snapshot.waitingCount ?? 0}</strong></div>
        <div className="card px-4 py-3 text-sm"><span className="text-muted">Served today</span> <strong className="text-brass">{data?.snapshot.doneToday ?? 0}</strong></div>
      </div>

      <form className="mb-6 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <div><label className="mb-1 block text-xs text-muted">Name</label><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} /></div>
        <div><label className="mb-1 block text-xs text-muted">Phone</label><input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <button className="btn btn-primary" disabled={add.isPending || form.name.trim().length < 2}>Add walk-in</button>
        {add.error ? <span className="text-sm text-red-300">{(add.error as Error).message}</span> : null}
      </form>

      <div className="space-y-3">
        {live.map((e) => (
          <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-4">
              <span className="font-display text-2xl text-brass">#{e.ticket}</span>
              <div>
                <p className="font-medium">{e.name}</p>
                <p className="text-xs text-muted">{e.service ?? 'Any service'}{e.phone ? ` · ${e.phone}` : ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={cn('rounded-full px-2 py-0.5 text-xs', e.status === 'IN_SERVICE' ? 'bg-emerald-500/10 text-emerald-300' : e.status === 'CALLED' ? 'bg-brass/15 text-brasslight' : 'bg-cream/5 text-muted')}>{e.status.toLowerCase().replace('_', ' ')}</span>
              {(ACTIONS[e.status] ?? []).map((a) => (
                <button key={a.action} className="btn btn-ghost text-xs" disabled={move.isPending} onClick={() => move.mutate({ id: e.id, action: a.action })}>{a.label}</button>
              ))}
            </div>
          </div>
        ))}
        {live.length === 0 ? <p className="card p-6 text-sm text-muted">Nobody in line.</p> : null}
      </div>
      {move.error ? <p className="mt-4 text-sm text-red-300">{(move.error as Error).message}</p> : null}
    </div>
  );
}
