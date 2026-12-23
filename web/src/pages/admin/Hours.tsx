import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';

type Hour = { dayOfWeek: number; isClosed: boolean; openMinute: number; closeMinute: number; breakStartMinute: number | null; breakEndMinute: number | null };
type Exception = { id: string; date: string; isClosed: boolean; openMinute: number | null; closeMinute: number | null; reason: string | null };

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function AdminHours() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-hours'], queryFn: () => api.get<{ hours: Hour[]; exceptions: Exception[] }>('/admin/hours') });
  const [rows, setRows] = useState<Hour[]>([]);
  const [exDate, setExDate] = useState('');
  const [exReason, setExReason] = useState('');

  useEffect(() => {
    if (!data?.hours) return;
    const sorted = [...data.hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    setRows(days.map((_, i) => sorted.find((h) => h.dayOfWeek === i) ?? { dayOfWeek: i, isClosed: true, openMinute: 600, closeMinute: 1320, breakStartMinute: null, breakEndMinute: null }));
  }, [data]);

  const saveHours = useMutation({ mutationFn: (hours: Hour[]) => api.patch('/admin/hours', { hours }), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-hours'] }) });
  const addException = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post('/admin/exceptions', body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-hours'] }); setExDate(''); setExReason(''); },
  });
  const removeException = useMutation({ mutationFn: (id: string) => api.del(`/admin/exceptions/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-hours'] }) });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Schedule</p>
      <h1 className="mb-6 font-display text-4xl">Opening hours &amp; holidays</h1>
      {isLoading && <p className="text-muted">Loading…</p>}
      <div className="card">
        <p className="mb-4 text-sm text-muted">Weekly pattern, in Cairo time. Bookings outside these windows are refused by the API.</p>
        <div className="grid gap-2">
          {rows.map((h, i) => (
            <div key={h.dayOfWeek} className="grid grid-cols-[110px_auto_1fr_1fr] items-center gap-3 border-b border-cream/5 pb-2 text-sm last:border-0">
              <span>{days[h.dayOfWeek]}</span>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={!h.isClosed} onChange={(e) => setRows(rows.map((r, idx) => (idx === i ? { ...r, isClosed: !e.target.checked } : r)))} />
                open
              </label>
              <input className="field py-1" type="time" value={toTime(h.openMinute)} disabled={h.isClosed} onChange={(e) => setRows(rows.map((r, idx) => (idx === i ? { ...r, openMinute: toMinutes(e.target.value) } : r)))} />
              <input className="field py-1" type="time" value={toTime(h.closeMinute)} disabled={h.isClosed} onChange={(e) => setRows(rows.map((r, idx) => (idx === i ? { ...r, closeMinute: toMinutes(e.target.value) } : r)))} />
            </div>
          ))}
        </div>
        {saveHours.isError && <p className="mt-3 text-sm text-red-400">{(saveHours.error as Error).message}</p>}
        <button className="btn btn-primary mt-4" disabled={saveHours.isPending} onClick={() => saveHours.mutate(rows)}>{saveHours.isPending ? 'Saving…' : 'Save hours'}</button>
      </div>
      <div className="card mt-6">
        <p className="mb-4 text-sm text-muted">Holidays and one-off closures</p>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">Date<input type="date" className="field mt-1 block py-2" value={exDate} onChange={(e) => setExDate(e.target.value)} /></label>
          <label className="min-w-[200px] flex-1 text-xs text-muted">Reason<input className="field mt-1 block py-2" placeholder="Eid, maintenance, staff training…" value={exReason} onChange={(e) => setExReason(e.target.value)} /></label>
          <button className="btn btn-ghost" disabled={!exDate || addException.isPending} onClick={() => addException.mutate({ date: exDate, isClosed: true, reason: exReason || 'Closed' })}>Close that day</button>
        </div>
        {addException.isError && <p className="mb-2 text-sm text-red-400">{(addException.error as Error).message}</p>}
        <div className="grid gap-2">
          {data?.exceptions.length === 0 && <p className="text-sm text-muted">No exceptions — the weekly pattern applies every week.</p>}
          {data?.exceptions.map((e) => (
            <div key={e.id} className="flex items-center justify-between border-b border-cream/5 pb-2 text-sm last:border-0">
              <span>{e.date} · {e.isClosed ? 'closed' : `${toTime(e.openMinute ?? 0)}–${toTime(e.closeMinute ?? 0)}`}{e.reason ? ` · ${e.reason}` : ''}</span>
              <button className="text-xs text-muted hover:text-red-300" onClick={() => removeException.mutate(e.id)}>Remove</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
