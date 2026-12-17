import {useEffect, useState} from 'react';
import type {AppInfo, DisplayInfo} from '@verseon/core';
import {Brand, DialogProvider, I18nProvider, LangSwitcher, ThemeProvider, ToastProvider, TooltipLayer, consoleWarning, useDeviceAttributes, useI18n} from '@verseon/shared-ui';
import {AccountPage} from './account/AccountPage';
import {ConfirmPage, ResetPage} from './account/LinkPages';
import {LoginPage} from './account/LoginPage';
import {desktop} from './env';
import {Gallery} from './Gallery';
import {ContactDialog} from './support/ContactDialog';

const useRoute = () => {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
};

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <DialogProvider>
          <ToastProvider>
            <Page />
            <TooltipLayer />
          </ToastProvider>
        </DialogProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}

/** Strony kont mają własne adresy (linki z maili): /login/, /login/confirm/, /login/reset/, /account/. */
function Page() {
  const path = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  if (path === '/login/') return <LoginPage />;
  if (path === '/login/confirm/') return <ConfirmPage />;
  if (path === '/login/reset/') return <ResetPage />;
  if (path === '/account/') return <AccountPage />;
  return <Shell />;
}

function Shell() {
  const {lang, t} = useI18n();
  useDeviceAttributes();
  const route = useRoute();
  const [online, setOnline] = useState(navigator.onLine);
  const [displays, setDisplays] = useState<DisplayInfo[] | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [contact, setContact] = useState(false);
  const bridge = desktop();
  useEffect(() => consoleWarning(lang), [lang]);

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
        <Brand />
        <span className="badge" data-testid="channel">{channel}</span>
        <span className="topbar-spacer" />
        <a className="btn sm" href={route === '#/ui' ? '#/' : '#/ui'} data-testid="gallery-link">{t(route === '#/ui' ? 'gallery.back' : 'gallery.open')}</a>
        <button type="button" className="btn sm" onClick={() => setContact(true)} data-testid="contact-link">{t('contact.open')}</button>
        <a className="btn sm" href="/account/" data-testid="account-link">{t('account.title')}</a>
        <LangSwitcher className="lang-pick" />
      </header>
      {route === '#/ui' ? <Gallery /> : <main className="wrap app-main">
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
      </main>}
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </>
  );
}
