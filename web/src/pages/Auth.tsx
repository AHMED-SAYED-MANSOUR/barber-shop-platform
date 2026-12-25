import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { Button, Card, Input, SectionTitle } from '../components/ui';
import { api } from '../lib/api';


function GoogleButton({ label }: { label: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.get<{ google: boolean }>('/auth/providers').then((r) => setReady(r.google)).catch(() => setReady(false));
  }, []);
  if (!ready) return null;
  return (
    <a href="/api/auth/google" className="btn btn-ghost mt-3 w-full justify-center gap-3">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-17.5z" />
        <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-2.9-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C1 16.4 0 20.1 0 24s1 7.6 2.6 10.8l7.8-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.9l-7.6-5.9c-2 1.4-4.7 2.4-8.3 2.4-6.4 0-11.7-3.7-13.6-9.1l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
      </svg>
      {label}
    </a>
  );
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { t, errorText } = useLang();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(params.get('next') ?? '/account');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-5 pb-24 pt-32">
      <SectionTitle kicker={t('auth.welcomeBack')} title={t('auth.signIn')} />
      <Card>
        <form onSubmit={submit} className="grid gap-4">
          <Input type="email" required placeholder={t('auth.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
          <Input type="password" required placeholder={t('auth.passwordPlaceholder')} value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
          <Link to="/forgot" className="text-xs text-muted underline underline-offset-4 hover:text-brass">{t('auth.forgotLink')}</Link>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? t('auth.signingIn') : t('auth.signIn')}</Button>
        </form>
        <GoogleButton label={t('auth.google')} />
        <p className="mt-5 text-sm text-muted">{t('auth.newHere')} <Link to="/register" className="text-brass underline underline-offset-4">{t('auth.createLink')}</Link></p>
      </Card>
    </section>
  );
}

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { t, errorText } = useLang();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mismatch = form.confirm.length > 0 && form.confirm !== form.password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) {
      setError(t('auth.passwordsDiffer'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await register({ name: form.name, email: form.email, phone: form.phone || undefined, password: form.password });
      navigate('/account');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-5 pb-24 pt-32">
      <SectionTitle kicker={t('auth.firstVisit')} title={t('auth.createAccount')} lead={t('auth.registerLead')} />
      <Card>
        <form onSubmit={submit} className="grid gap-4">
          <Input required placeholder={t('auth.fullName')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input type="email" required placeholder={t('auth.emailPlaceholder')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} dir="ltr" />
          <Input placeholder={t('auth.phoneOptional')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" />
          <Input type="password" required minLength={8} placeholder={t('auth.passwordRule')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} dir="ltr" autoComplete="new-password" />
          <Input
            type="password"
            required
            minLength={8}
            placeholder={t('auth.confirmPlaceholder')}
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            dir="ltr"
            autoComplete="new-password"
            aria-invalid={mismatch}
            className={mismatch ? 'border-red-400/70' : undefined}
          />
          {mismatch && <p className="text-sm text-red-400">{t('auth.passwordsDiffer')}</p>}
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? t('auth.creating') : t('auth.createAccount')}</Button>
          <GoogleButton label={t('auth.google')} />
        </form>
        <p className="mt-5 text-sm text-muted">{t('auth.bookedBefore')} <Link to="/login" className="text-brass underline underline-offset-4">{t('auth.signInLink')}</Link></p>
      </Card>
    </section>
  );
}
