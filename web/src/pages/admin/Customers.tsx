import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/utils';

type Customer = { id: string; name: string; email: string; phone: string | null; loyaltyPoints: number; visits: number; spend: string; lastVisit: string | null };

export function AdminCustomers() {
  const [q, setQ] = useState('');
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: string) => api.del('/admin/customers/' + id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-customers'] }),
  });
  const { data, isLoading } = useQuery({
    queryKey: ['admin-customers', q],
    queryFn: () => api.get<{ customers: Customer[] }>(`/admin/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Customers</p>
      <h1 className="mb-6 font-display text-4xl">Who sits in the chair</h1>
      <input className="field mb-4 max-w-sm" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      {isLoading && <p className="text-muted">Loading…</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10"><th className="py-3">Customer</th><th>Visits</th><th>Spend</th><th>Points</th><th>Last visit</th><th className="text-right">Account</th></tr>
          </thead>
          <tbody>
            {data?.customers.map((c) => (
              <tr key={c.id} className="border-b border-cream/5">
                <td className="py-3"><p>{c.name}</p><p className="text-xs text-muted">{c.email}{c.phone ? ` · ${c.phone}` : ''}</p></td>
                <td>{c.visits}</td>
                <td>{formatMoney(c.spend)}</td>
                <td className="text-brass">{c.loyaltyPoints}</td>
                <td>{c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' }) : '—'}</td>
                <td className="text-right">
                  <button
                    type="button"
                    className="text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-red-400 disabled:opacity-40"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (!window.confirm(`Delete ${c.name}'s account? This cannot be undone.`)) return;
                      remove.mutate(c.id, {
                        onError: (err) => window.alert((err as Error).message),
                      });
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.customers.length === 0 && <p className="py-8 text-center text-muted">No customers yet.</p>}
        <p className="mt-4 text-xs text-muted">An account can only be deleted while it holds no bookings, so the shop keeps its diary history.</p>
      </div>
    </div>
  );
}
