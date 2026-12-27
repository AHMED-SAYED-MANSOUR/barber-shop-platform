import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { cn, formatMoney } from '../../lib/utils';

type AdminBooking = {
  id: string; reference: string; status: string; date: string; time: string;
  service: { nameEn: string; durationMinutes: number };
  customer: { name: string; phone: string; email: string };
  priceTotal: string; currency: string; paymentStatus: string | null; notes: string | null;
};

const statuses = ['', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
const nextStatus: Record<string, { label: string; status: string }[]> = {
  PENDING: [{ label: 'Confirm', status: 'CONFIRMED' }, { label: 'Cancel', status: 'CANCELLED' }],
  CONFIRMED: [{ label: 'Complete', status: 'COMPLETED' }, { label: 'No-show', status: 'NO_SHOW' }, { label: 'Cancel', status: 'CANCELLED' }],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [{ label: 'Reopen', status: 'CONFIRMED' }],
};

function isoToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function AdminBookings() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState(isoToday(-14));
  const [to, setTo] = useState(isoToday(45));

  const params = new URLSearchParams({ from, to, limit: '200' });
  if (status) params.set('status', status);
  if (q.trim()) params.set('q', q.trim());

  const { data, isLoading } = useQuery({
    queryKey: ['admin-bookings', params.toString()],
    queryFn: () => api.get<{ bookings: AdminBooking[] }>(`/admin/bookings?${params.toString()}`),
  });

  const setBookingStatus = useMutation({
    mutationFn: ({ id, status: next }: { id: string; status: string }) => api.patch(`/admin/bookings/${id}/status`, { status: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      // Completing a visit awards points and a visit count to that customer.
      qc.invalidateQueries({ queryKey: ['admin-customers'] });
      qc.invalidateQueries({ queryKey: ['admin-calendar'] });
    },
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Bookings</p>
      <h1 className="mb-6 font-display text-4xl">The appointment book</h1>

      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <label className="text-xs text-muted">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="field mt-1 block py-2" /></label>
        <label className="text-xs text-muted">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="field mt-1 block py-2" /></label>
        <label className="text-xs text-muted">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="field mt-1 block py-2">
            {statuses.map((s) => <option key={s} value={s}>{s === '' ? 'All' : s.toLowerCase().replace('_', ' ')}</option>)}
          </select>
        </label>
        <label className="min-w-[200px] flex-1 text-xs text-muted">Search
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Reference, name, phone or email" className="field mt-1 block py-2" />
        </label>
      </div>

      {setBookingStatus.isError && <p className="mb-3 text-sm text-red-400">{(setBookingStatus.error as Error).message}</p>}
      {isLoading && <p className="text-muted">Loading…</p>}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10">
              <th className="py-3">When</th><th>Customer</th><th>Service</th><th>Total</th><th>Status</th><th className="text-right">Change</th>
            </tr>
          </thead>
          <tbody>
            {data?.bookings.map((b) => (
              <tr key={b.id} className="border-b border-cream/5 align-top">
                <td className="py-3">
                  <p className="font-display text-base">{b.date}</p>
                  <p className="text-xs text-muted">{b.time} · {b.reference}</p>
                </td>
                <td>
                  <p>{b.customer.name}</p>
                  <p className="text-xs text-muted">{b.customer.phone || b.customer.email}</p>
                </td>
                <td>
                  <p>{b.service.nameEn}</p>
                  <p className="text-xs text-muted">{b.service.durationMinutes} min</p>
                </td>
                <td>
                  <p>{formatMoney(b.priceTotal, b.currency)}</p>
                  <p className="text-xs text-muted">{b.paymentStatus?.toLowerCase() ?? '—'}</p>
                </td>
                <td>
                  <span className={cn('rounded-full px-2 py-1 text-xs', b.status === 'CANCELLED' || b.status === 'NO_SHOW' ? 'bg-red-500/10 text-red-300' : b.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-brass/15 text-brasslight')}>
                    {b.status.toLowerCase().replace('_', ' ')}
                  </span>
                </td>
                <td className="text-right">
                  <div className="flex justify-end gap-1">
                    {(nextStatus[b.status] ?? []).map((a) => (
                      <button key={a.status} onClick={() => setBookingStatus.mutate({ id: b.id, status: a.status })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60 hover:text-brasslight">
                        {a.label}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.bookings.length === 0 && <p className="py-8 text-center text-muted">Nothing in that window.</p>}
      </div>
    </div>
  );
}
