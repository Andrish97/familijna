import {useEffect, useState} from 'react';
import type {AppInfo, DisplayInfo} from '@verseon/core';
import {Brand, DialogProvider, I18nProvider, Icon, LangSwitcher, ThemeProvider, ToastProvider, TooltipLayer, WindowGuard, consoleWarning, useDeviceAttributes, useI18n} from '@verseon/shared-ui';
import {AccountPage} from './account/AccountPage';
import {ConfirmPage, ResetPage} from './account/LinkPages';
import {LoginPage} from './account/LoginPage';
import {desktop} from './env';
import {Gallery} from './Gallery';
import {ContactDialog} from './support/ContactDialog';
import {currentPage, useNav} from './site/nav';
import {AppDocDialog, DownloadMenu, HomePage, ManualPage, NotFoundPage, PrivacyPage, useAppGuard} from './site/Site';
import {navigate, useLinkInterception, useLocationHref} from './site/router';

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

/** Widok z adresu według mapy stron (@verseon/core): /pl/, /en/login/ itd. Adres spoza mapy to strona 404. */
function Page() {
  useLocationHref();
  useLinkInterception();
  useDeviceAttributes();
  const page = currentPage();
  // Aplikacja desktopowa startuje z app://verseon/index.html: korzeń to od razu aplikacja.
  if (desktop() && page === 'home') return <Shell />;
  switch (page) {
    case 'home': return <HomePage />;
    case 'app': return <AppPage />;
    case 'login': return <LoginPage />;
    case 'loginConfirm': return <ConfirmPage />;
    case 'loginReset': return <ResetPage />;
    case 'account': return <AccountPage />;
    case 'manual': return <ManualPage />;
    case 'privacy': return <PrivacyPage />;
    default: return <NotFoundPage />;
  }
}

/** Aplikacja: komputer albo duży tablet (WindowGuard z progiem ekranów roboczych). */
function AppPage() {
  const nav = useNav();
  const ok = useAppGuard(!desktop());
  // Galeria komponentów (#/ui) to narzędzie deweloperskie: sprawdzamy ją także w wąskim oknie.
  if (!ok) return null;
  return window.location.hash === '#/ui' ? <Shell /> : <WindowGuard onBack={() => navigate(nav.path('home'))}><Shell /></WindowGuard>;
}

function Shell() {
  const {lang, t} = useI18n();
  const route = useRoute();
  const [doc, setDoc] = useState<'manual' | 'privacy' | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [displays, setDisplays] = useState<DisplayInfo[] | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [contact, setContact] = useState(false);
  const bridge = desktop();
  const nav = useNav();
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
        {!bridge && <DownloadMenu />}
        <button type="button" className="btn sm" onClick={() => setDoc('manual')} data-testid="manual-open">{t('nav.page.manual')}</button>
        <button type="button" className="btn sm" onClick={() => setContact(true)} data-testid="contact-link">{t('contact.open')}</button>
        {/* Po zalogowaniu język i motyw są w ustawieniach (ADR-014). Desktop do czasu ekranu ustawień ma przełącznik języka. */}
        <a className="btn sm" href={nav.link('account')} data-testid="account-link"><Icon name="settings" />{t('app.settings')}</a>
        {bridge && <LangSwitcher className="lang-pick" iconOnly />}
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
      <AppDocDialog doc={doc} onClose={() => setDoc(null)} onOpen={setDoc} />
    </>
  );
}
