import {useEffect, useState} from 'react';
import type {AppInfo, DisplayInfo} from '@verseon/core';
import {LANG_LABELS, LANGS, normalizeLang, translate, type Lang, type MessageKey} from '@verseon/i18n';
import {desktop} from './env';

const LANG_KEY = 'verseon.lang';

function initialLang(): Lang {
  const url = new URL(window.location.href).searchParams.get('lang');
  return normalizeLang(url ?? localStorage.getItem(LANG_KEY) ?? navigator.language);
}

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [online, setOnline] = useState(navigator.onLine);
  const [displays, setDisplays] = useState<DisplayInfo[] | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const bridge = desktop();
  const t = (key: MessageKey, params?: Record<string, string | number>) => translate(lang, key, params);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (!bridge) return;
    void bridge.displays().then(setDisplays);
    void bridge.info().then(setInfo);
  }, [bridge]);

  const channel = bridge ? t(bridge.channel === 'staging' ? 'app.channel.staging' : 'app.channel.production') : t('app.channel.web');

  return (
    <>
      <header className="topbar">
        <span className="brand">{t('app.name')}</span>
        <span className="badge" data-testid="channel">{channel}</span>
        <span className="topbar-spacer" />
        <label className="lang-pick">
          <span className="sr-only">{t('lang.label')}</span>
          <select className="inp sm" value={lang} onChange={e => setLang(normalizeLang(e.target.value))} data-testid="lang">
            {LANGS.map(code => <option key={code} value={code}>{LANG_LABELS[code]}</option>)}
          </select>
        </label>
      </header>
      <main className="wrap app-main">
        <h1 className="app-title">{t('app.tagline')}</h1>
        <p className={online ? 'callout callout--ok' : 'callout callout--warn'} data-testid="network">
          {t(online ? 'status.online' : 'status.offline')}
        </p>
        <section className="card" aria-labelledby="displays-title" data-testid="displays">
          <h2 id="displays-title">{t('displays.title')}</h2>
          {!bridge && <p className="hint">{t('displays.empty')}</p>}
          {displays && (
            <>
              <p className="hint">{t('displays.count', {count: displays.length})}</p>
              <ul className="display-list">
                {displays.map(d => (
                  <li key={d.id}>
                    {d.label || `#${d.id}`} · {d.bounds.width}×{d.bounds.height}
                    {d.primary && <span className="badge badge--muted">{t('displays.primary')}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        {info && <p className="hint app-version" data-testid="version">v{info.version} · {info.platform}</p>}
      </main>
    </>
  );
}
