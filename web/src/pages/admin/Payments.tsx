import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { cn, formatMoney } from '../../lib/utils';

type Payment = { id: string; reference: string; service: string; customer: string; date: string; time: string; amount: string; currency: string; provider: string; status: string; paidAt: string | null };

export function AdminPayments() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-payments'], queryFn: () => api.get<{ payments: Payment[]; totals: { status: string; amount: string; count: number }[] }>('/admin/payments') });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch('/admin/payments/' + id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-payments'] }),
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Money</p>
      <h1 className="mb-6 font-display text-4xl">Payments</h1>
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {(data?.totals ?? []).map((t) => (
          <div key={t.status} className="card p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-muted">{t.status.toLowerCase()}</p>
            <p className="mt-2 font-display text-2xl">{formatMoney(t.amount)}</p>
            <p className="text-xs text-muted">{t.count} bookings</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10"><th className="py-3">When</th><th>Booking</th><th>Customer</th><th>Amount</th><th>Status</th><th className="text-right">Action</th></tr>
          </thead>
          <tbody>
            {data?.payments.map((p) => (
              <tr key={p.id} className="border-b border-cream/5">
                <td className="py-3"><p>{p.date}</p><p className="text-xs text-muted">{p.time}</p></td>
                <td><p>{p.service}</p><p className="text-xs text-muted">{p.reference} · {p.provider.toLowerCase()}</p></td>
                <td>{p.customer}</td>
                <td>{formatMoney(p.amount, p.currency)}</td>
                <td><span className={cn('rounded-full px-2 py-0.5 text-xs', p.status === 'PAID' ? 'bg-emerald-500/10 text-emerald-300' : p.status === 'REFUNDED' ? 'bg-red-500/10 text-red-300' : 'bg-brass/15 text-brasslight')}>{p.status.toLowerCase()}</span></td>
                <td className="text-right">
                  <div className="flex justify-end gap-1">
                    {p.status !== 'PAID' && <button onClick={() => setStatus.mutate({ id: p.id, status: 'PAID' })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60">Mark paid</button>}
                    {p.status === 'PAID' && <button onClick={() => setStatus.mutate({ id: p.id, status: 'REFUNDED' })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-red-400/60 hover:text-red-300">Refund</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
