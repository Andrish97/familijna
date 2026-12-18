/* global window */
// Logowanie w aplikacji desktopowej (ADR-018): małe natywne okno #/okno/login z formularzem aplikacji. Pod formularzem
// proces główny kładzie widok strony kanału z samym widżetem CAPTCHA (miejsce podaje ten formularz). Hasło i token
// idą tylko do procesu głównego, który woła funkcję logowania. Rejestracja i reset zostają na stronie w przeglądarce.
import {useEffect, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {Button, Checkbox, Field, useI18n} from '@verseon/shared-ui';
import {desktop} from '../env';
import * as api from './api';
import {LeaseBusy} from './session';
import {errorKey, Status} from './Shell';

export function DesktopLoginWindow() {
  const {t, lang} = useI18n();
  const bridge = desktop()!;
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [elsewhere, setElsewhere] = useState<api.Claim | null>(null);
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => bridge.onCaptcha(setReady), [bridge]);
  // Widok CAPTCHA stoi dokładnie w miejscu pola pod formularzem; przy zmianie układu (okno, język) idzie za nim.
  useLayoutEffect(() => {
    const el = slot.current;
    if (!el) { void bridge.placeCaptcha({x: 0, y: 0, width: 0, height: 0}); return; }
    const place = () => { const r = el.getBoundingClientRect(); void bridge.placeCaptcha({x: r.left, y: r.top, width: r.width, height: r.height}); };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(document.body);
    window.addEventListener('resize', place);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); };
  }, [bridge, elsewhere]);

  const site = api.config().siteUrl;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!ready) { setError(t('auth.err.captcha_required')); return; }
    setBusy(true);
    try {
      const r = await bridge.login(login.trim(), password);
      if (!r.ok) { setError(t(errorKey(r.error))); return; }
      api.saveSession(r.session);
      const c = await api.claimSession(false);
      if (c.ok) { window.close(); return; }
      if (c.error === 'session_active_elsewhere') setElsewhere(c);
      else setError(t(errorKey(c.error)));
    } finally {
      setBusy(false);
    }
  };

  if (elsewhere) {
    return <LeaseBusy other={elsewhere} onTakeover={async () => {
      const c = await api.claimSession(true);
      if (c.ok) window.close();
      return c;
    }} />;
  }
  return (
    <form className="desktop-login" onSubmit={submit} noValidate data-testid="desktop-login">
      <p className="hint">{t('auth.login.intro')}</p>
      <Field label={t('auth.field.login')}>
        {({id}) => <input id={id} className="inp" value={login} onChange={e => setLogin(e.target.value)} autoComplete="username" required data-testid="login-name" />}
      </Field>
      <Field label={t('auth.field.password')}>
        {({id}) => <input id={id} className="inp" type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required data-testid="password" />}
      </Field>
      <Checkbox checked={show} onChange={setShow} label={t('auth.desktop.showPassword')} />
      <div ref={slot} className="desktop-captcha-slot" data-ready={ready || undefined} data-testid="captcha-slot" />
      <Status kind="error" testId="auth-error">{error}</Status>
      <Button type="submit" kind="gold" icon="arrow-right" busy={busy} className="full" data-testid="submit">{t('auth.login.submit')}</Button>
      <div className="cluster cluster--center">
        <a className="link" href={`${site}/${lang}/login/?mode=signup`} target="_blank" rel="noopener" data-testid="to-signup">{t('auth.desktop.signup')}</a>
        <a className="link" href={`${site}/${lang}/login/?mode=reset`} target="_blank" rel="noopener" data-testid="to-reset">{t('auth.desktop.reset')}</a>
      </div>
    </form>
  );
}

/** Konto w ustawieniach aplikacji desktopowej: „Zaloguj się” otwiera okno logowania, po zalogowaniu „Wyloguj”. */
export function DesktopAccount() {
  const {t, lang} = useI18n();
  const bridge = desktop()!;
  const [signedIn, setSignedIn] = useState(() => Boolean(api.storedSession()));
  // Okno logowania zapisuje sesję w tej samej pamięci app://verseon: zdarzenie storage odświeża stan.
  useEffect(() => {
    const update = () => setSignedIn(Boolean(api.storedSession()));
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, []);
  return (
    <>
      <p className="hint" data-testid="desktop-account-state">{t(signedIn ? 'account.desktop.signedIn' : 'account.desktop.signedOut')}</p>
      <div className="cluster">
        {signedIn
          ? <Button icon="close" size="sm" onClick={() => void api.signOut().then(() => setSignedIn(false))} data-testid="desktop-signout">{t('account.signOut')}</Button>
          : <Button icon="person" size="sm" kind="gold" onClick={() => void bridge.openWindow('login', lang)} data-testid="desktop-login-open">{t('home.cta.login')}</Button>}
      </div>
    </>
  );
}
