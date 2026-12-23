import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Booking } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/utils';
import { Button, Card, SectionTitle } from '../components/ui';

export function Account() {
  const { user, loading, logout } = useAuth();
  const qc = useQueryClient();
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: () => api.get<{ bookings: Booking[] }>('/bookings/mine'), enabled: Boolean(user) });

  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cancel`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bookings'] }),
  });

  if (loading) return <section className="mx-auto max-w-3xl px-5 pt-32"><Card>Loading…</Card></section>;
  if (!user) return <Navigate to="/login?next=/account" replace />;

  const upcoming = bookings.data?.bookings.filter((b) => ['PENDING', 'CONFIRMED'].includes(b.status) && new Date(b.startsAt) > new Date()) ?? [];
  const past = bookings.data?.bookings.filter((b) => !upcoming.includes(b)) ?? [];

  return (
    <section className="mx-auto max-w-3xl px-5 pb-24 pt-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SectionTitle kicker="Your account" title={user.name} />
        <Button variant="ghost" onClick={() => logout()}>Sign out</Button>
      </div>
      <Card className="mb-8 grid grid-cols-3 gap-4 text-center">
        <div><p className="font-display text-2xl">{user.upcomingBookings}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">Upcoming</p></div>
        <div><p className="font-display text-2xl text-brass">{user.loyaltyPoints}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">Points</p></div>
        <div><p className="font-display text-2xl">{past.length}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">Past visits</p></div>
      </Card>

      <h3 className="mb-4 font-display text-xl">Upcoming</h3>
      <div className="grid gap-3">
        {upcoming.length === 0 && <Card className="text-sm text-muted">Nothing booked yet. <Link to="/book" className="text-brass underline underline-offset-4">Pick a time</Link>.</Card>}
        {upcoming.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-lg">{b.service.nameEn}</p>
              <p className="text-sm text-muted">{b.date} at {b.time} · {b.reference}</p>
            </div>
            <div className="flex items-center gap-4">
              <p className="font-display text-brass">{formatMoney(b.priceTotal, b.currency)}</p>
              <Button variant="ghost" className="px-4 py-2 text-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(b.id)}>Cancel</Button>
            </div>
          </Card>
        ))}
        {cancel.isError && <p className="text-sm text-red-400">{(cancel.error as Error).message}</p>}
      </div>

      {past.length > 0 && (
        <>
          <h3 className="mb-4 mt-10 font-display text-xl">History</h3>
          <div className="grid gap-3">
            {past.map((b) => (
              <Card key={b.id} className="flex items-center justify-between text-sm">
                <span>{b.date} · {b.service.nameEn}</span>
                <span className="text-muted">{b.status.toLowerCase()} · {b.reference}</span>
              </Card>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
