import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';

type Note = { id: string; channel: string; template: string; status: string; to: string | null; reference: string | null; createdAt: string; sentAt: string | null };

export function AdminNotifications() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['admin-notifications'], queryFn: () => api.get<{ notifications: Note[]; counts: { status: string; count: number }[] }>('/admin/notifications') });
  const drain = useMutation({
    mutationFn: () => api.post('/admin/notifications/drain', {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-notifications'] }),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch('/admin/notifications/' + id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-notifications'] }),
  });

  return (
    <div>
      <p className="text-xs uppercase tracking-[0.3em] text-brass">Outbox</p>
      <h1 className="mb-2 font-display text-4xl">Notifications</h1>
      <p className="mb-6 max-w-2xl text-sm text-muted">Every booking writes a message here. The server sends the queued ones by email through Resend every couple of minutes, and you can push them through now. A booking made without an account has no customer address, so those go to the shop address instead and say so.</p>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={drain.isPending} onClick={() => drain.mutate()}>
          {drain.isPending ? 'Sending...' : 'Send queued now'}
        </button>
        {drain.data ? <span className="text-xs text-muted">Sent {String((drain.data as { sent?: number }).sent ?? 0)}, failed {String((drain.data as { failed?: number }).failed ?? 0)}</span> : null}
        {(data?.counts ?? []).map((c) => (
          <div key={c.status} className="card px-4 py-2 text-sm">
            <span className="text-muted">{c.status.toLowerCase()}</span> <strong className="text-brass">{c.count}</strong>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.14em] text-muted">
            <tr className="border-b border-cream/10"><th className="py-3">Created</th><th>Template</th><th>To</th><th>Booking</th><th>Status</th><th className="text-right">Action</th></tr>
          </thead>
          <tbody>
            {data?.notifications.map((n) => (
              <tr key={n.id} className="border-b border-cream/5">
                <td className="py-3 text-xs text-muted">{new Date(n.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}</td>
                <td>{n.template}<p className="text-xs text-muted">{n.channel.toLowerCase()}</p></td>
                <td className="text-xs">{n.to ?? '—'}</td>
                <td className="text-xs">{n.reference ?? '—'}</td>
                <td><span className={cn('rounded-full px-2 py-0.5 text-xs', n.status === 'SENT' ? 'bg-emerald-500/10 text-emerald-300' : n.status === 'FAILED' ? 'bg-red-500/10 text-red-300' : 'bg-brass/15 text-brasslight')}>{n.status.toLowerCase()}</span></td>
                <td className="text-right">
                  {n.status !== 'SENT' && <button onClick={() => setStatus.mutate({ id: n.id, status: 'SENT' })} className="rounded-lg border border-cream/15 px-2 py-1 text-xs hover:border-brass/60">Mark sent</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
