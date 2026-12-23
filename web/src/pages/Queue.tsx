import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Scissors, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { digits } from '../lib/utils';
import { SectionTitle } from '../components/ui';

type Snapshot = {
  nowServing: { ticket: number; name: string; service: string } | null;
  calledNext: { ticket: number; name: string } | null;
  waitingCount: number;
  doneToday: number;
  averageMinutes: number;
  estimatedForNewArrival: number;
  queue: { ticket: number; name: string; service: string; ahead: number; estimatedMinutes: number }[];
  services: { id: string; name: string; minutes: number }[];
  updatedAt: string;
};

export function Queue() {
  const qc = useQueryClient();
  const { t, lang, locale, errorText } = useLang();
  const { data } = useQuery({ queryKey: ['queue'], queryFn: () => api.get<Snapshot>('/queue'), refetchInterval: 30000 });
  const [form, setForm] = useState({ name: '', phone: '', serviceId: '' });
  const [mine, setMine] = useState<{ ticket: number; estimatedMinutes: number } | null>(null);

  // The shop pushes a ping whenever the queue changes, so the screen is live
  // without hammering the API. It falls back to the 30s poll above if SSE drops.
  useEffect(() => {
    const source = new EventSource('/api/queue/stream');
    source.addEventListener('queue', () => qc.invalidateQueries({ queryKey: ['queue'] }));
    return () => source.close();
  }, [qc]);

  const join = useMutation({
    mutationFn: () => api.post<{ entry: { ticket: number }; estimatedMinutes: number }>('/queue/join', {
      name: form.name,
      phone: form.phone || undefined,
      serviceId: form.serviceId || undefined,
    }),
    onSuccess: (res) => {
      setMine({ ticket: res.entry.ticket, estimatedMinutes: res.estimatedMinutes });
      setForm({ name: '', phone: '', serviceId: '' });
      qc.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <SectionTitle kicker={t('queue.kicker')} title={t('queue.title')} lead={t('queue.lead')} />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">{t('queue.nowServing')}</p>
          <p className="mt-2 font-display text-3xl text-brass">{data?.nowServing ? `#${data.nowServing.ticket}` : t('queue.free')}</p>
          <p className="text-sm text-muted">{data?.nowServing ? `${data.nowServing.name} · ${data.nowServing.service}` : t('queue.chairEmpty')}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">{t('queue.waiting')}</p>
          <p className="mt-2 font-display text-3xl">{digits(data?.waitingCount ?? 0, lang)}</p>
          <p className="text-sm text-muted">{t('queue.servedToday', { count: data?.doneToday ?? 0 })}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-muted">{t('queue.ifYouJoin')}</p>
          <p className="mt-2 font-display text-3xl">{digits(data?.estimatedForNewArrival ?? 0, lang)}<span className="ms-1 text-base text-muted">{t('queue.min')}</span></p>
          <p className="text-sm text-muted">{t('queue.averageCut', { minutes: data?.averageMinutes ?? 30 })}</p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 className="mb-4 font-display text-2xl">{t('queue.inLine')}</h2>
          {data?.queue.length ? (
            <ol className="space-y-3">
              {data.queue.map((q) => (
                <li key={q.ticket} className="card flex items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-4">
                    <span className="font-display text-2xl text-brass">#{digits(q.ticket, lang)}</span>
                    <div>
                      <p className="font-medium">{q.name}</p>
                      <p className="text-xs text-muted">{q.service}</p>
                    </div>
                  </div>
                  <div className="text-end text-sm">
                    <p className="flex items-center justify-end gap-1 text-muted"><Users size={14} /> {q.ahead === 0 ? t('queue.nextUp') : t('queue.ahead', { count: q.ahead })}</p>
                    <p className="flex items-center justify-end gap-1"><Clock size={14} /> {t('queue.aboutMin', { minutes: q.estimatedMinutes })}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="card p-6 text-sm text-muted">{t('queue.nobody')}</p>
          )}
        </div>

        <div className="card h-fit p-6">
          <h2 className="font-display text-2xl">{t('queue.takeTicket')}</h2>
          <p className="mt-1 text-sm text-muted">{t('queue.takeTicketLead')}</p>
          {mine ? (
            <div className="mt-4 rounded-xl border border-brass/30 bg-brass/5 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-brass">{t('queue.yourTicket')}</p>
              <p className="font-display text-4xl">#{digits(mine.ticket, lang)}</p>
              <p className="text-sm text-muted">{t('queue.ticketWait', { minutes: mine.estimatedMinutes })}</p>
            </div>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); join.mutate(); }}>
              <input className="field" placeholder={t('queue.namePlaceholder')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
              <input className="field" placeholder={t('auth.phoneOptional')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <select className="field" value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
                <option value="">{t('queue.anyService')}</option>
                {(data?.services ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} · {digits(s.minutes, lang)} {t('services.minutes')}</option>)}
              </select>
              <button className="btn btn-primary w-full" disabled={join.isPending || form.name.trim().length < 2}>
                <Scissors size={16} /> {join.isPending ? t('queue.joining') : t('queue.join')}
              </button>
              {join.error ? <p className="text-sm text-red-300">{errorText(join.error)}</p> : null}
            </form>
          )}
          <p className="mt-4 text-xs text-muted">{t('queue.updated', { time: data ? new Date(data.updatedAt).toLocaleTimeString(locale, { timeZone: 'Africa/Cairo' }) : '—' })}</p>
        </div>
      </div>
    </section>
  );
}
