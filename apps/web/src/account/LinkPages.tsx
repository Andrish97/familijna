/* global window */
// Strony z linków w mailach: /login/confirm/ (rejestracja, zmiana adresu) i /login/reset/ (nowe hasło).
// Weryfikacja token_hash tak jak verifyOtp: POST /auth/v1/verify. Link działa raz.
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {Brand, Button, Field, useI18n} from '@verseon/shared-ui';
import * as api from './api';
import {AuthShell, errorKey, Status} from './Shell';
import {sitePath} from '../site/nav';

const params = () => new URL(window.location.href).searchParams;
type State = 'busy' | 'ok' | 'invalid';

function useVerify(expected: string[]) {
  const [state, setState] = useState<State>('busy');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const p = params();
    const type = p.get('type') || '';
    const hash = p.get('token_hash') || '';
    if (!expected.includes(type) || !/^[A-Za-z0-9_-]{16,200}$/.test(hash)) { setState('invalid'); return; }
    // Token w adresie nie zostaje w historii po użyciu.
    void api.verify(type, hash).then(r => {
      const u = new URL(window.location.href);
      u.searchParams.delete('token_hash');
      window.history.replaceState(null, '', u);
      setState(r.ok ? 'ok' : 'invalid');
    });
  }, [expected]);
  return state;
}

const CONFIRM_TYPES = ['signup', 'email_change', 'email'];
export function ConfirmPage() {
  const {t} = useI18n();
  const state = useVerify(CONFIRM_TYPES);
  const type = params().get('type');
  const to = params().get('to') || '';
  return (
    <AuthShell testId="confirm-page">
      <div className="card card--entry auth-card">
        <Brand className="auth-brand" />
        <h1 className="auth-title">{t(type === 'email_change' ? 'auth.confirm.emailTitle' : 'auth.confirm.title')}</h1>
        {state === 'busy' && <Status kind="info">{t('auth.confirm.busy')}</Status>}
        {state === 'ok' && <Status kind="ok" testId="confirm-ok">{type === 'email_change' ? t('auth.confirm.emailOk', {email: to}) : t('auth.confirm.ok')}</Status>}
        {state === 'invalid' && <Status kind="error" testId="confirm-invalid">{t('auth.confirm.invalid')}</Status>}
        <div className="auth-actions">
          <a className="btn gold" href={sitePath(state === 'ok' ? 'account' : 'login')}>{t(state === 'ok' ? 'auth.toAccount' : 'auth.toLogin')}</a>
        </div>
      </div>
    </AuthShell>
  );
}

const RESET_TYPES = ['recovery'];
export function ResetPage() {
  const {t} = useI18n();
  const state = useVerify(RESET_TYPES);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError(t('auth.err.weak_password')); return; }
    if (password !== password2) { setError(t('auth.err.password_mismatch')); return; }
    setBusy(true);
    const r = await api.updateUser({password});
    setBusy(false);
    if (r.ok) setDone(true);
    else setError(t(r.data.error === 'weak_password' || String(r.data.error_code || '') === 'weak_password' ? 'auth.err.weak_password' : errorKey(r.data.error)));
  };
  return (
    <AuthShell testId="reset-page">
      <form className="card card--entry auth-card" onSubmit={submit} noValidate>
        <Brand className="auth-brand" />
        <h1 className="auth-title">{t('auth.newPassword.title')}</h1>
        {state === 'busy' && <Status kind="info">{t('auth.confirm.busy')}</Status>}
        {state === 'invalid' && (
          <>
            <Status kind="error" testId="reset-invalid">{t('auth.newPassword.invalid')}</Status>
            <div className="auth-actions"><a className="btn gold" href={sitePath('login') + '?mode=reset'}>{t('auth.toReset')}</a></div>
          </>
        )}
        {state === 'ok' && !done && (
          <div className="form">
            <Field label={t('auth.field.newPassword')} hint={t('auth.field.passwordHint')}>
              {({id, describedBy}) => <input id={id} className="inp" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" aria-describedby={describedBy} data-testid="new-password" />}
            </Field>
            <Field label={t('auth.field.password2')}>
              {({id}) => <input id={id} className="inp" type="password" value={password2} onChange={e => setPassword2(e.target.value)} autoComplete="new-password" data-testid="new-password2" />}
            </Field>
            <Status kind="error" testId="auth-error">{error}</Status>
            <div className="auth-actions"><Button type="submit" kind="gold" icon="save" busy={busy} data-testid="submit">{t('auth.newPassword.submit')}</Button></div>
          </div>
        )}
        {done && (
          <>
            <Status kind="ok" testId="reset-ok">{t('auth.newPassword.ok')}</Status>
            <div className="auth-actions"><a className="btn gold" href={sitePath('account')}>{t('auth.toAccount')}</a></div>
          </>
        )}
      </form>
    </AuthShell>
  );
}
