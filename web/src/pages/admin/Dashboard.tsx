import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/utils';

type Overview = {
  currency: string;
  totals: { revenue: string; discounts: string; bookings: number; delivered: number; upcoming: number; newCustomers: number; totalCustomers: number; cancellations: number; cancellationRate: number; averageTicket: string };
  byDay: { date: string; revenue: string; bookings: number }[];
  byStatus: { status: string; count: number }[];
  byService: { serviceId: string; name: string; bookings: number; revenue: string }[];
};

const ranges = [7, 30, 90];
const tooltip = { background: '#15151A', border: '1px solid #2a2a33', borderRadius: 12 } as const;

export function Dashboard() {
  const [days, setDays] = useState(30);
  const { data, isLoading, isError } = useQuery({ queryKey: ['admin-overview', days], queryFn: () => api.get<Overview>(`/admin/overview?days=${days}`) });

  if (isLoading) return <p className="text-muted">Loading the numbers…</p>;
  if (isError || !data) return <p className="text-red-400">Could not load the dashboard.</p>;

  const t = data.totals;
  const cards = [
    { label: `Revenue (${days}d)`, value: formatMoney(t.revenue, data.currency), sub: `${t.delivered} delivered visits` },
    { label: 'Bookings', value: String(t.bookings), sub: `${t.upcoming} still upcoming` },
    { label: 'Average ticket', value: formatMoney(t.averageTicket, data.currency), sub: `${formatMoney(t.discounts, data.currency)} in offers` },
    { label: 'Cancellation rate', value: `${t.cancellationRate}%`, sub: `${t.cancellations} cancelled` },
    { label: 'New customers', value: String(t.newCustomers), sub: `${t.totalCustomers} in total` },
  ];
  const maxRevenue = Math.max(...data.byService.map((s) => Number(s.revenue)), 1);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brass">Overview</p>
          <h1 className="font-display text-4xl">The shop, in numbers</h1>
        </div>
        <div className="glass flex gap-1 rounded-full p-1">
          {ranges.map((r) => (
            <button key={r} onClick={() => setDays(r)} className={r === days ? 'rounded-full bg-brass px-4 py-1.5 text-sm text-ink' : 'rounded-full px-4 py-1.5 text-sm text-cream/70'}>
              {r}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-muted">{c.label}</p>
            <p className="mt-2 font-display text-2xl">{c.value}</p>
            <p className="mt-1 text-xs text-muted">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <p className="mb-4 text-sm text-muted">Revenue per day</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.byDay.map((d) => ({ ...d, revenue: Number(d.revenue) }))}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C8A24A" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#C8A24A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#2a2a33" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#9C978C', fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} stroke="#2a2a33" />
                <YAxis tick={{ fill: '#9C978C', fontSize: 11 }} stroke="#2a2a33" width={44} />
                <Tooltip contentStyle={tooltip} />
                <Area type="monotone" dataKey="revenue" stroke="#C8A24A" strokeWidth={2} fill="url(#rev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <p className="mb-4 text-sm text-muted">Bookings per day</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byDay}>
                <CartesianGrid stroke="#2a2a33" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#9C978C', fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} stroke="#2a2a33" />
                <YAxis tick={{ fill: '#9C978C', fontSize: 11 }} stroke="#2a2a33" width={28} allowDecimals={false} />
                <Tooltip contentStyle={tooltip} />
                <Bar dataKey="bookings" fill="#8E7BC8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <p className="mb-4 text-sm text-muted">Revenue by service</p>
          <div className="grid gap-3">
            {data.byService.length === 0 && <p className="text-sm text-muted">No delivered bookings in this range yet.</p>}
            {data.byService.map((s) => (
              <div key={s.serviceId}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{s.name}</span>
                  <span className="text-brass">{formatMoney(s.revenue, data.currency)} · {s.bookings}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate2">
                  <div className="h-full rounded-full bg-brass" style={{ width: `${(Number(s.revenue) / maxRevenue) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <p className="mb-4 text-sm text-muted">Bookings by status</p>
          <div className="grid gap-2">
            {data.byStatus.map((s) => (
              <div key={s.status} className="flex items-center justify-between border-b border-cream/10 pb-2 text-sm last:border-0">
                <span className="capitalize text-cream/80">{s.status.toLowerCase().replace('_', ' ')}</span>
                <span className="font-display text-lg">{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
