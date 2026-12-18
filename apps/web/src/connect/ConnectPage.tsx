/* global window, document */
// Strona „Podłącz urządzenie” (ADR-017) jak „Podłącz urządzenie” w poprzednim projekcie: jedno pole na 6-cyfrowy kod,
// link ?k= rozstrzyga kod od razu, na telefonie i tablecie „Skanuj QR”. Kod niesie typ urządzenia (ekran albo pilot),
// a kafelki tylko go wyjaśniają. Strona bez konta, działa także na telefonie (bez WindowGuard).
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {connectUrl, parseConnectCode, CONNECT_CODE_LENGTH, channelConfig} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Button, Field, Icon, useDeviceProfile, useDialogs, useI18n, useToast} from '@verseon/shared-ui';
import {SiteShell} from '../site/Site';
import {navigate, useLocationHref} from '../site/router';
import {Captcha, type CaptchaHandle} from '../account/Captcha';
import {resolveCode, type DeviceType} from './resolve';

const TYPE_ICON: Record<DeviceType, string> = {output: 'display', remote: 'phone'};
const TYPE_LABEL: Record<DeviceType, MessageKey> = {output: 'connect.screen.title', remote: 'connect.remote.title'};
const ERROR: Record<string, MessageKey> = {not_found: 'connect.err.notFound', rate_limited: 'connect.err.rateLimited', captcha: 'connect.err.captcha', network: 'connect.err.network'};

/** Źródła, na które może prowadzić kod QR: ta strona i strony Global obu kanałów. */
const OWN_ORIGINS = () => [window.location.origin, channelConfig('production').siteUrl, channelConfig('staging').siteUrl];

function QrScanner({onResult, onClose}: {onResult: (value: string) => void; onClose: (error?: boolean) => void}) {
  const {t} = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({onResult, onClose});
  handlers.current = {onResult, onClose};
  useEffect(() => {
    const ctl = new AbortController();
    void import('./scan').then(({scanCamera}) => scanCamera(video.current!, ctl.signal))
      .then(v => { if (v) handlers.current.onResult(v); }, () => { if (!ctl.signal.aborted) handlers.current.onClose(true); });
    return () => ctl.abort();
  }, []);
  return (
    <div className="qr-scan" data-testid="qr-scan">
      <video ref={video} className="qr-scan-video" playsInline muted />
      <button type="button" className="btn icon qr-scan-close" aria-label={t('ui.close')} title={t('ui.close')} onClick={() => onClose()}><Icon name="close" /></button>
    </div>
  );
}

export function ConnectPage() {
  const {t} = useI18n();
  const {confirm} = useDialogs();
  const toast = useToast();
  const profile = useDeviceProfile();
  const href = useLocationHref();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState<{type: DeviceType; label: string} | null>(null);
  const [scanning, setScanning] = useState(false);
  // CAPTCHA dopiero, gdy serwer o nią poprosi (łączny limit nieudanych prób); token jednorazowy.
  const [captchaNeeded, setCaptchaNeeded] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const captcha = useRef<CaptchaHandle>(null);
  const canScan = profile.touch && profile.formFactor !== 'tv';

  useEffect(() => { document.title = `${t('nav.page.connect')} · VerseOn`; }, [t]);

  const submit = async (raw: string) => {
    const parsed = parseConnectCode(raw);
    if (!parsed) { setError('connect.err.format'); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await resolveCode(parsed, captchaToken);
      captcha.current?.reset();
      if (!r.ok) {
        if (r.error === 'captcha') setCaptchaNeeded(true);
        setError(ERROR[r.error] ?? 'connect.err.network');
        return;
      }
      const ok = await confirm({title: t(TYPE_LABEL[r.type]), text: t('connect.confirm.text', {label: r.label, owner: r.owner}), ok: t('connect.code.submit'), cancel: t('ui.cancel')});
      if (ok) setDone({type: r.type, label: r.label});
    } catch {
      setError('connect.err.network');
    } finally {
      setBusy(false);
    }
  };

  // Link ?k=: kod w polu i od razu sprawdzenie; parametr znika z adresu, żeby odświeżenie nie powtarzało próby.
  useEffect(() => {
    const url = new URL(href);
    const k = url.searchParams.get('k');
    if (k == null) return;
    url.searchParams.delete('k');
    navigate(url.pathname + url.search, {replace: true});
    setCode(k.replace(/\D/g, '').slice(0, CONNECT_CODE_LENGTH));
    void submit(k);
  }, [href]); // tylko przy wejściu z linkiem ?k=

  const onScan = (value: string) => {
    setScanning(false);
    const u = connectUrl(value, OWN_ORIGINS());
    if (!u) { toast(t('connect.scan.foreign'), 'error'); return; }
    if (u.origin === window.location.origin) navigate(u.pathname + u.search);
    else window.location.assign(u.href);
  };
  const onScanClose = (failed?: boolean) => {
    setScanning(false);
    if (!failed) return;
    // Bez aparatu (odmowa albo brak): zdjęcie z aparatu albo galerii, jak w poprzednim projekcie.
    void import('./scan').then(({pickPhoto}) => pickPhoto()).then(v => {
      if (v) onScan(v); else toast(t('connect.scan.noQr'), 'error');
    }, () => toast(t('connect.scan.camera'), 'error'));
  };

  const onForm = (e: FormEvent) => { e.preventDefault(); void submit(code); };

  return (
    <SiteShell page="connect">
      <main className="wrap site-main" data-testid="connect-page">
        <div className="connect-head">
          <div>
            <h1 className="site-title">{t('nav.page.connect')}</h1>
            <p className="site-lead">{t('connect.lead')}</p>
          </div>
          {canScan && !done && <Button icon="camera" onClick={() => setScanning(true)} data-testid="connect-scan">{t('connect.scan')}</Button>}
        </div>
        <div className="connect-grid">
          <section className="card site-feature" aria-labelledby="connect-code-title" data-testid="connect-card">
            {done ? (
              <div className="connect-done" role="status" data-testid="connect-done">
                <h2 id="connect-code-title"><Icon name={TYPE_ICON[done.type]} />{t('connect.done.title', {type: t(TYPE_LABEL[done.type])})}</h2>
                <p className="hint">{t('connect.done.text', {label: done.label})}</p>
                <div className="cluster"><Button icon="refresh" onClick={() => { setDone(null); setCode(''); }} data-testid="connect-again">{t('connect.done.again')}</Button></div>
              </div>
            ) : (
              <form className="connect-form" onSubmit={onForm} noValidate>
                <h2 id="connect-code-title"><Icon name="qr-code" />{t('connect.code.title')}</h2>
                <Field label={t('connect.code.label')} hint={t('connect.code.hint')} error={error ? t(error) : undefined}>
                  {({id, describedBy, invalid}) => (
                    <div className="connect-row">
                      <input id={id} className="inp code" value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, CONNECT_CODE_LENGTH)); setError(null); }}
                        inputMode="numeric" autoComplete="one-time-code" maxLength={CONNECT_CODE_LENGTH} placeholder="000000" spellCheck={false}
                        aria-describedby={describedBy} aria-invalid={invalid || undefined} data-testid="connect-code" />
                      <Button type="submit" kind="gold" icon="arrow-right" busy={busy} data-testid="connect-submit">{t('connect.code.submit')}</Button>
                    </div>
                  )}
                </Field>
                {captchaNeeded && <Captcha ref={captcha} action="connect" onToken={setCaptchaToken} testId="connect-captcha" />}
                {busy && <p className="hint" role="status">{t('connect.checking')}</p>}
              </form>
            )}
          </section>
          <div className="connect-types">
            {(['output', 'remote'] as DeviceType[]).map(type => (
              <article key={type} className="card site-feature" data-testid={`connect-type-${type}`}>
                <h3><Icon name={TYPE_ICON[type]} />{t(TYPE_LABEL[type])}</h3>
                <p className="hint">{t(type === 'output' ? 'connect.screen.text' : 'connect.remote.text')}</p>
              </article>
            ))}
          </div>
        </div>
      </main>
      {scanning && <QrScanner onResult={onScan} onClose={onScanClose} />}
    </SiteShell>
  );
}
