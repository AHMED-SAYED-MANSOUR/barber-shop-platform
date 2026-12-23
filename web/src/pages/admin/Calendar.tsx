import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { cn, formatMoney } from '../../lib/utils';

type AdminBooking = {
  id: string; reference: string; status: string; date: string; time: string;
  service: { nameEn: string; durationMinutes: number };
  customer: { name: string; phone: string; email: string };
  priceTotal: string; currency: string;
};

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const iso = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const startOffset = (first.getUTCDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: startOffset }, () => null);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  for (let d = 1; d <= daysInMonth; d += 1) {
    days.push(year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'));
  }
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

export function AdminCalendar() {
  const qc = useQueryClient();
  const today = new Date();
  const [cursor, setCursor] = useState({ year: Number(iso(today).slice(0, 4)), month: Number(iso(today).slice(5, 7)) - 1 });
  const [selected, setSelected] = useState<string>(iso(today));

  const days = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const from = days.find((d) => d) ?? iso(today);
  const to = [...days].reverse().find((d) => d) ?? iso(today);

  const { data } = useQuery({
    queryKey: ['admin-calendar', from, to],
    queryFn: () => api.get<{ bookings: AdminBooking[] }>('/admin/bookings?from=' + from + '&to=' + to + '&limit=200'),
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch('/admin/bookings/' + id + '/status', { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-calendar'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
    },
  });

  const byDay = useMemo(() => {
    const map = new Map<string, AdminBooking[]>();
    for (const b of data?.bookings ?? []) {
      const list = map.get(b.date) ?? [];
      list.push(b);
      map.set(b.date, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [data]);

  const monthName = new Date(Date.UTC(cursor.year, cursor.month, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const selectedList = byDay.get(selected) ?? [];
  const shift = (delta: number) => {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brass">Calendar</p>
          <h1 className="font-display text-4xl">{monthName}</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => shift(-1)} className="btn btn-ghost px-4 py-2 text-sm">Previous</button>
          <button onClick={() => { setCursor({ year: Number(iso(today).slice(0, 4)), month: Number(iso(today).slice(5, 7)) - 1 }); setSelected(iso(today)); }} className="btn btn-ghost px-4 py-2 text-sm">Today</button>
          <button onClick={() => shift(1)} className="btn btn-ghost px-4 py-2 text-sm">Next</button>
        </div>
      </div>

      <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs uppercase tracking-[0.14em] text-muted">
        {WEEK.map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day, i) => {
          if (!day) return <div key={'empty-' + i} className="min-h-[92px] rounded-xl bg-coal/30" />;
          const list = byDay.get(day) ?? [];
          const revenue = list.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status)).reduce((sum, b) => sum + Number(b.priceTotal), 0);
          return (
            <button key={day} onClick={() => setSelected(day)} className={cn('min-h-[92px] rounded-xl border p-2 text-left transition', selected === day ? 'border-brass bg-brass/10' : 'border-cream/10 bg-coal/50 hover:border-cream/25')}>
              <span className="flex items-baseline justify-between">
                <span className="font-display text-base">{Number(day.slice(8))}</span>
                {list.length > 0 && <span className="text-[10px] text-brass">{list.length}</span>}
              </span>
              {list.slice(0, 2).map((b) => (
                <span key={b.id} className="mt-1 block truncate text-[11px] text-cream/70">{b.time} {b.customer.name.split(' ')[0]}</span>
              ))}
              {list.length > 2 && <span className="mt-1 block text-[10px] text-muted">+{list.length - 2} more</span>}
              {revenue > 0 && <span className="mt-1 block text-[10px] text-brass/80">{formatMoney(revenue, list[0].currency)}</span>}
            </button>
          );
        })}
      </div>

      <div className="card mt-6">
        <p className="mb-3 font-display text-xl">{selected}</p>
        {selectedList.length === 0 && <p className="text-sm text-muted">Nothing booked that day.</p>}
        <div className="grid gap-2">
          {selectedList.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/5 pb-2 text-sm last:border-0">
              <span className="w-14 text-muted">{b.time}</span>
              <span className="flex-1">{b.customer.name} · {b.service.nameEn} <span className="text-muted">({b.reference})</span></span>
              <span className={cn('rounded-full px-2 py-0.5 text-xs', b.status === 'CANCELLED' ? 'bg-red-500/10 text-red-300' : b.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-brass/15 text-brasslight')}>{b.status.toLowerCase()}</span>
              <span className="flex gap-1">
                {b.status !== 'COMPLETED' && <button onClick={() => setStatus.mutate({ id: b.id, status: 'COMPLETED' })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60">Complete</button>}
                {b.status !== 'CANCELLED' && <button onClick={() => setStatus.mutate({ id: b.id, status: 'CANCELLED' })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-red-400/60 hover:text-red-300">Cancel</button>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
