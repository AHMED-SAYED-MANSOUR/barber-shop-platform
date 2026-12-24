import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { Button, Card, Input, SectionTitle } from '../components/ui';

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
          {error && <p className="text-sm text-red-400">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? t('auth.signingIn') : t('auth.signIn')}</Button>
        </form>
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
        </form>
        <p className="mt-5 text-sm text-muted">{t('auth.bookedBefore')} <Link to="/login" className="text-brass underline underline-offset-4">{t('auth.signInLink')}</Link></p>
      </Card>
    </section>
  );
}
