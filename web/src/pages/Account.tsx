import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Booking } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { digits, formatDate, formatMoney, formatTime } from '../lib/utils';
import { Button, Card, SectionTitle } from '../components/ui';

export function Account() {
  const { user, loading, logout, reload } = useAuth();
  const qc = useQueryClient();
  const { t, lang, pick, locale, errorText } = useLang();
  // Always refetch on arrival: a visit marked complete in the shop moves the history,
  // the past-visit count and the points, and those happen outside this session.
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: () => api.get<{ bookings: Booking[] }>('/bookings/mine'), enabled: Boolean(user), staleTime: 0, refetchOnMount: 'always' });

  const loyalty = useQuery({
    queryKey: ['loyalty'],
    queryFn: () => api.get<{ points: number; valueEgp: string; pointValue: string; earned: number; spent: number; visits: number; history: { id: string; points: number; reason: string; note: string | null; createdAt: string }[] }>('/loyalty'),
    enabled: Boolean(user),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // The summary strip reads from these queries, never from the cached /auth/me snapshot,
  // so a cancel drops the upcoming count in the same render as the list.
  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cancel`, {}),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bookings'] }),
        qc.invalidateQueries({ queryKey: ['loyalty'] }),
      ]);
      void reload();
    },
  });

  if (loading) return <section className="mx-auto max-w-3xl px-5 pt-32"><Card>{t('account.loading')}</Card></section>;
  if (!user) return <Navigate to="/login?next=/account" replace />;

  const upcoming = bookings.data?.bookings.filter((b) => ['PENDING', 'CONFIRMED'].includes(b.status) && new Date(b.startsAt) > new Date()) ?? [];
  const past = bookings.data?.bookings.filter((b) => !upcoming.includes(b)) ?? [];
  const upcomingCount = bookings.data ? upcoming.length : user.upcomingBookings;
  const pointsCount = loyalty.data?.points ?? user.loyaltyPoints;
  // Past visits means completed visits, the same count the loyalty card shows, so the two
  // numbers on this screen can never tell different stories. The history list below still
  // shows every past booking, cancelled ones included.
  const completedCount = bookings.data ? bookings.data.bookings.filter((b) => b.status === 'COMPLETED').length : null;
  const pastCount = loyalty.data?.visits ?? completedCount;

  return (
    <section className="mx-auto max-w-3xl px-5 pb-24 pt-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SectionTitle kicker={t('account.kicker')} title={user.name} />
        <Button variant="ghost" onClick={() => logout()}>{t('account.signOut')}</Button>
      </div>
      <Card className="mb-8 grid grid-cols-3 gap-4 text-center">
        <div><p className="font-display text-2xl">{digits(upcomingCount, lang)}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">{t('account.upcomingStat')}</p></div>
        <div><p className="font-display text-2xl text-brass">{digits(pointsCount, lang)}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">{t('account.pointsStat')}</p></div>
        <div><p className="font-display text-2xl">{digits(pastCount ?? past.length, lang)}</p><p className="text-xs uppercase tracking-[0.18em] text-muted">{t('account.pastStat')}</p></div>
      </Card>

      <Card className="mb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-brass">{t('account.loyalty')}</p>
            <p className="mt-1 font-display text-3xl">{digits(loyalty.data?.points ?? user.loyaltyPoints, lang)} <span className="text-base text-muted">{t('account.pointsWord')}</span></p>
            <p className="text-sm text-muted">{t('account.worth', { value: formatMoney(loyalty.data?.valueEgp ?? '0', 'EGP', lang) })}</p>
          </div>
          <div className="flex gap-6 text-sm">
            <div><p className="font-display text-xl">{digits(loyalty.data?.earned ?? 0, lang)}</p><p className="text-xs text-muted">{t('account.earned')}</p></div>
            <div><p className="font-display text-xl">{digits(loyalty.data?.spent ?? 0, lang)}</p><p className="text-xs text-muted">{t('account.spent')}</p></div>
            <div><p className="font-display text-xl">{digits(loyalty.data?.visits ?? 0, lang)}</p><p className="text-xs text-muted">{t('account.visits')}</p></div>
          </div>
        </div>
        {(loyalty.data?.history.length ?? 0) > 0 ? (
          <div className="mt-5 space-y-2 border-t border-cream/10 pt-4">
            {loyalty.data!.history.slice(0, 8).map((h) => (
              <div key={h.id} className="flex items-center justify-between text-sm">
                <span className="text-muted">{new Date(h.createdAt).toLocaleDateString(locale, { timeZone: 'Africa/Cairo' })} · {h.note ?? h.reason.toLowerCase().replace('_', ' ')}</span>
                <span className={h.points > 0 ? 'text-emerald-300' : 'text-brass'}>{h.points > 0 ? '+' : ''}{digits(h.points, lang)}</span>
              </div>
            ))}
          </div>
        ) : <p className="mt-4 text-sm text-muted">{t('account.noPoints')}</p>}
      </Card>

      <h3 className="mb-4 font-display text-xl">{t('account.upcomingTitle')}</h3>
      <div className="grid gap-3">
        {upcoming.length === 0 && <Card className="text-sm text-muted">{t('account.nothingBooked')} <Link to="/book" className="text-brass underline underline-offset-4">{t('account.pickTime')}</Link>.</Card>}
        {upcoming.map((b) => (
          <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-lg">{pick(b.service.nameEn, b.service.nameAr)}</p>
              <p className="text-sm text-muted">{formatDate(b.startsAt, lang)} · {formatTime(b.startsAt, lang)} · {b.reference}</p>
            </div>
            <div className="flex items-center gap-4">
              <p className="font-display text-brass">{formatMoney(b.priceTotal, b.currency, lang)}</p>
              <Button variant="ghost" className="px-4 py-2 text-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(b.id)}>{t('account.cancel')}</Button>
            </div>
          </Card>
        ))}
        {cancel.isError && <p className="text-sm text-red-400">{errorText(cancel.error)}</p>}
      </div>

      {past.length > 0 && (
        <>
          <h3 className="mb-4 mt-10 font-display text-xl">{t('account.history')}</h3>
          <div className="grid gap-3">
            {past.map((b) => (
              <Card key={b.id} className="flex items-center justify-between text-sm">
                <span>{formatDate(b.startsAt, lang)} · {pick(b.service.nameEn, b.service.nameAr)}</span>
                <span className="text-muted">{t(`status.${b.status}`)} · {b.reference}</span>
              </Card>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
