/* global window, document */
// Logowanie (nazwa albo adres), rejestracja i przypomnienie hasła. CAPTCHA przy każdej akcji.
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {Brand, Button, Field, useI18n} from '@verseon/shared-ui';
import * as api from './api';
import {Captcha, type CaptchaHandle} from './Captcha';
import {AuthShell, errorKey, Status} from './Shell';
import {LeaseBusy} from './session';
import {isSiteLang, nextTarget} from '@verseon/core';
import {navigate} from '../site/router';

type Mode = 'login' | 'signup' | 'reset';
/** Strona otwarta z aplikacji desktopowej: po zalogowaniu sesja wraca do aplikacji przez 127.0.0.1 (RFC 8252). */
export function desktopHandoff(): {port: number; state: string} | null {
  const q = new URL(window.location.href).searchParams;
  const port = Number(q.get('desktop'));
  const state = q.get('state') || '';
  return Number.isInteger(port) && port >= 1024 && port <= 65535 && /^[A-Za-z0-9_-]{43}$/.test(state) ? {port, state} : null;
}
function handOver(h: {port: number; state: string}, session: api.Session | null) {
  // Sesja przeglądarki nie zostaje: aplikacja wymienia refresh token, co unieważnia tę kopię.
  api.clearSession();
  if (!session) return false;
  window.location.replace(`http://127.0.0.1:${h.port}/callback?state=${h.state}#refresh_token=${encodeURIComponent(session.refresh_token)}`);
  return true;
}

/** Cel po zalogowaniu: ?next= tylko na strony z mapy, domyślnie aplikacja (w języku interfejsu). */
const next = () => {
  const lang = document.documentElement.lang;
  return nextTarget(new URL(window.location.href).searchParams.get('next'), isSiteLang(lang) ? lang : 'pl');
};

export function LoginPage() {
  const {t, lang} = useI18n();
  const [mode, setMode] = useState<Mode>(() => (new URL(window.location.href).searchParams.get('mode') as Mode) || 'login');
  const [login, setLogin] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const captcha = useRef<CaptchaHandle>(null);
  const [busyElsewhere, setBusyElsewhere] = useState<api.Claim | null>(null);
  const replaced = new URL(window.location.href).searchParams.has('replaced');
  const handoff = desktopHandoff();
  /** Po zalogowaniu: zajęcie konta; gdy otwarte gdzie indziej, pytanie o przejęcie (świeże hasło wystarcza). */
  const enter = async () => {
    if (handoff) { if (handOver(handoff, api.storedSession())) setInfo(t('auth.desktop.handoff')); return; }
    const c = await api.claimSession(false);
    if (c.ok) { navigate(next(), {replace: true}); return; }
    if (c.error === 'session_active_elsewhere') setBusyElsewhere(c);
    else setError(t(errorKey(c.error)));
  };

  useEffect(() => { if (!handoff) void api.session().then(s => { if (s) navigate(next(), {replace: true}); }); }, []);
  const switchTo = (m: Mode) => { setMode(m); setError(''); setInfo(''); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (mode === 'signup' && password !== password2) { setError(t('auth.err.password_mismatch')); return; }
    if (!token) { setError(t('auth.err.captcha_required')); return; }
    setBusy(true);
    try {
      if (mode === 'login') {
        const r = await api.login(login.trim(), password, token);
        if (r.ok) { await enter(); return; }
        setError(t(errorKey(r.data.error)));
      } else if (mode === 'signup') {
        const r = await api.signup({email: email.trim(), password, username: username.trim(), lang}, token);
        if (r.ok && r.data.confirmed) { await enter(); return; }
        if (r.ok) { setInfo(t('auth.signup.sent', {email: email.trim()})); setPassword(''); setPassword2(''); }
        else setError(t(errorKey(r.data.error)));
      } else {
        const r = await api.resetPassword(login.trim(), lang, token);
        if (r.ok && r.data.sent) setInfo(t('auth.reset.sent'));
        else if (r.ok) setInfo(t('auth.reset.cooldown'));
        else setError(t(errorKey(r.data.error)));
      }
    } finally {
      setBusy(false);
      captcha.current?.reset();
    }
  };

  const bridge = (window as {verseon?: import('@verseon/core').DesktopBridge}).verseon;
  if (bridge) return <DesktopLogin bridge={bridge} enter={enter} busyElsewhere={busyElsewhere} />;
  if (busyElsewhere) {
    return <AuthShell testId="login-page"><LeaseBusy other={busyElsewhere} onTakeover={async () => {
      const c = await api.claimSession(true);
      if (c.ok) navigate(next(), {replace: true});
      return c;
    }} /></AuthShell>;
  }
  return (
    <AuthShell testId="login-page">
      <form className="card card--entry auth-card" onSubmit={submit} noValidate data-mode={mode}>
        <Brand className="auth-brand" />
        <h1 className="auth-title">{t(`auth.${mode}.title`)}</h1>
        <p className="auth-intro">{t(`auth.${mode}.intro`)}</p>
        {replaced && mode === 'login' && <Status kind="warn" testId="replaced">{t('session.replaced')}</Status>}
        <div className="form">
          {mode !== 'signup' && (
            <Field label={t(mode === 'login' ? 'auth.field.login' : 'auth.field.loginOrEmail')}>
              {({id}) => <input id={id} className="inp" value={login} onChange={e => setLogin(e.target.value)} autoComplete="username" required data-testid="login-name" />}
            </Field>
          )}
          {mode === 'signup' && (
            <>
              <Field label={t('auth.field.email')}>
                {({id}) => <input id={id} className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required data-testid="signup-email" />}
              </Field>
              <Field label={t('auth.field.username')} hint={t('auth.field.usernameHint')}>
                {({id, describedBy}) => <input id={id} className="inp" value={username} onChange={e => setUsername(e.target.value)} autoComplete="username"
                  aria-describedby={describedBy} pattern="[a-zA-Z0-9_.\-]{3,20}" required data-testid="signup-username" />}
              </Field>
            </>
          )}
          {mode !== 'reset' && (
            <Field label={t('auth.field.password')} hint={mode === 'signup' ? t('auth.field.passwordHint') : undefined}>
              {({id, describedBy}) => <input id={id} className="inp" type="password" value={password} onChange={e => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-describedby={describedBy} required data-testid="password" />}
            </Field>
          )}
          {mode === 'signup' && (
            <Field label={t('auth.field.password2')}>
              {({id}) => <input id={id} className="inp" type="password" value={password2} onChange={e => setPassword2(e.target.value)} autoComplete="new-password" required data-testid="password2" />}
            </Field>
          )}
          <Captcha ref={captcha} action={mode} onToken={setToken} testId="captcha" />
          <Status kind="error" testId="auth-error">{error}</Status>
          <Status kind="ok" testId="auth-info">{info}</Status>
          <div className="auth-actions">
            <Button type="submit" kind="gold" icon={mode === 'reset' ? 'envelope' : 'arrow-right'} busy={busy} data-testid="submit">
              {t(`auth.${mode}.submit`)}
            </Button>
            {mode === 'login' ? <Button icon="plus" onClick={() => switchTo('signup')} data-testid="to-signup">{t('auth.toSignup')}</Button>
              : <Button icon="arrow-left" onClick={() => switchTo('login')} data-testid="to-login">{t('auth.toLogin')}</Button>}
          </div>
          {mode === 'login' && <button type="button" className="btn-plain auth-link" onClick={() => switchTo('reset')} data-testid="to-reset">{t('auth.toReset')}</button>}
        </div>
      </form>
    </AuthShell>
  );
}

/** W aplikacji desktopowej (app://verseon) CAPTCHA nie działa: logowanie przez stronę w przeglądarce systemowej. */
function DesktopLogin({bridge, enter, busyElsewhere}: {bridge: import('@verseon/core').DesktopBridge; enter: () => Promise<void>; busyElsewhere: api.Claim | null}) {
  const {t, lang} = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    setBusy(true); setError('');
    try {
      const r = await bridge.login(lang);
      if (r.ok) { api.saveSession(r.session); await enter(); return; }
      setError(t(errorKey(r.error)));
    } finally {
      setBusy(false);
    }
  };
  if (busyElsewhere) {
    return <AuthShell testId="login-page"><LeaseBusy other={busyElsewhere} onTakeover={async () => {
      const c = await api.claimSession(true);
      if (c.ok) navigate(next(), {replace: true});
      return c;
    }} /></AuthShell>;
  }
  return (
    <AuthShell testId="login-page">
      <div className="card card--entry auth-card" data-mode="desktop">
        <Brand className="auth-brand" />
        <h1 className="auth-title">{t('auth.login.title')}</h1>
        <p className="auth-intro">{t('auth.desktop.intro')}</p>
        <Status kind="info" testId="desktop-waiting">{busy ? t('auth.desktop.waiting') : ''}</Status>
        <Status kind="error" testId="auth-error">{error}</Status>
        <div className="auth-actions">
          <Button kind="gold" icon="arrow-right" busy={busy} onClick={() => void start()} data-testid="desktop-login">{t('auth.desktop.open')}</Button>
          {busy && <Button icon="close" onClick={() => void bridge.cancelLogin()} data-testid="desktop-cancel">{t('ui.cancel')}</Button>}
        </div>
      </div>
    </AuthShell>
  );
}
