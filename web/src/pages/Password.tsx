import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { Button, Card, Input, SectionTitle } from '../components/ui';

export function ForgotPassword() {
  const { t, errorText } = useLang();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-5 pb-24 pt-32">
      <SectionTitle kicker={t('auth.welcomeBack')} title={t('auth.forgotTitle')} />
      <Card>
        {sent ? (
          <div className="grid gap-4">
            <p className="text-sm text-muted">{t('auth.forgotSent')}</p>
            <Link to="/login" className="btn btn-ghost justify-center">{t('auth.backToSignIn')}</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <p className="text-sm text-muted">{t('auth.forgotLead')}</p>
            <Input type="email" required placeholder={t('auth.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? t('auth.sending') : t('auth.sendReset')}</Button>
            <Link to="/login" className="text-sm text-muted underline underline-offset-4">{t('auth.backToSignIn')}</Link>
          </form>
        )}
      </Card>
    </section>
  );
}

export function ResetPassword() {
  const { t, errorText } = useLang();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError(t('auth.passwordsDiffer'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password });
      navigate('/login?reset=1');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-5 pb-24 pt-32">
      <SectionTitle kicker={t('auth.welcomeBack')} title={t('auth.resetTitle')} />
      <Card>
        {token ? (
          <form onSubmit={submit} className="grid gap-4">
            <p className="text-sm text-muted">{t('auth.resetLead')}</p>
            <Input type="password" required minLength={8} placeholder={t('auth.passwordRule')} value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="new-password" />
            <Input type="password" required minLength={8} placeholder={t('auth.confirmPlaceholder')} value={confirm} onChange={(e) => setConfirm(e.target.value)} dir="ltr" autoComplete="new-password" />
            {mismatch && <p className="text-sm text-red-400">{t('auth.passwordsDiffer')}</p>}
            {error && <p className="text-sm text-red-400">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? t('auth.saving') : t('auth.setPassword')}</Button>
          </form>
        ) : (
          <div className="grid gap-4">
            <p className="text-sm text-red-400">{t('auth.resetNoToken')}</p>
            <Link to="/forgot" className="btn btn-ghost justify-center">{t('auth.forgotTitle')}</Link>
          </div>
        )}
      </Card>
    </section>
  );
}
