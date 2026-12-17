import {useEffect, useState} from 'react';
import type {AppInfo, DisplayInfo} from '@verseon/core';
import {Brand, DialogProvider, I18nProvider, Icon, LangSwitcher, Menu, ThemeProvider, ToastProvider, TooltipLayer, WindowGuard, consoleWarning, useDeviceAttributes, useI18n} from '@verseon/shared-ui';
import {AccountPage} from './account/AccountPage';
import {ConfirmPage, ResetPage} from './account/LinkPages';
import {LoginPage} from './account/LoginPage';
import {desktop} from './env';
import {Gallery} from './Gallery';
import {ContactDialog} from './support/ContactDialog';
import {currentPage, useNav} from './site/nav';
import {AppDocDialog, DownloadMenu, HomePage, ManualPage, NotFoundPage, PrivacyPage, TermsPage, useAppGuard, type Doc} from './site/Site';
import {AuthShell} from './account/Shell';
import {LeaseBusy, useLease} from './account/session';
import * as api from './account/api';
import {sitePath} from './site/nav';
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
    case 'terms': return <TermsPage />;
    default: return <NotFoundPage />;
  }
}

/**
 * Aplikacja: komputer albo duży tablet (WindowGuard z progiem ekranów roboczych).
 * Jedna sesja na konto (ADR-010): w przeglądarce aplikacja zajmuje konto, a gdy jest otwarte gdzie indziej, pyta o przejęcie.
 */
function AppPage() {
  const {t} = useI18n();
  const nav = useNav();
  const web = !desktop();
  const ok = useAppGuard(web);
  const lease = useLease(ok && web);
  if (!ok) return null;
  if (web && lease.state === 'checking') return <AuthShell lang={false} testId="app-loading"><p className="hint">{t('auth.confirm.busy')}</p></AuthShell>;
  if (web && lease.state === 'busy') {
    return <AuthShell lang={false} testId="app-busy">
      <LeaseBusy other={lease.other} onTakeover={async () => {
        const c = await lease.claim(true);
        if (c.error === 'reauth_required') { await api.signOut(); navigate(sitePath('login') + '?next=/app/&takeover=1', {replace: true}); }
        return c;
      }} />
    </AuthShell>;
  }
  // Galeria komponentów (#/ui) to narzędzie deweloperskie: sprawdzamy ją także w wąskim oknie.
  return window.location.hash === '#/ui' ? <Shell /> : <WindowGuard onBack={() => navigate(nav.path('home'))}><Shell /></WindowGuard>;
}

function Shell() {
  const {lang, t} = useI18n();
  const route = useRoute();
  const [doc, setDoc] = useState<Doc | null>(null);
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
    void bridge.info().then(i => { setInfo(i); document.documentElement.dataset.desktop = i.platform; });
  }, [bridge]);

  const channel = bridge ? t(bridge.channel === 'staging' ? 'app.channel.staging' : 'app.channel.production') : t('app.channel.web');

  return (
    <>
      {/* Pasek aplikacji z §3.1 specyfikacji: nawigacja i ustawienia (później cztery tryby). Ten sam w web, PWA i desktopie,
          gdzie łączy się z systemowym paskiem tytułu (ADR-009). Język i motyw są w ustawieniach (ADR-014). */}
      <header className="topbar app-topbar" data-testid="app-topbar">
        {/* Na macOS nazwa jest w systemowym pasku menu, a po lewej są przyciski okna (ADR-014). */}
        {info?.platform !== 'darwin' && <Brand />}
        <span className="badge" data-testid="channel">{channel}</span>
        <span className="topbar-spacer" />
        <a className="btn sm" href={route === '#/ui' ? '#/' : '#/ui'} data-testid="gallery-link">{t(route === '#/ui' ? 'gallery.back' : 'gallery.open')}</a>
        {!bridge && <DownloadMenu />}
        <Menu label={t('help.title')} text={t('help.title')} icon="help" testId="help-menu" onSelect={id => (id === 'contact' ? setContact(true) : setDoc(id as Doc))} items={[
          {id: 'manual', label: t('nav.page.manual'), icon: 'help'},
          {id: 'privacy', label: t('nav.page.privacy'), icon: 'shield'},
          {id: 'terms', label: t('nav.page.terms'), icon: 'file-doc'},
          {id: 'contact', label: t('contact.open'), icon: 'envelope'},
        ]} />
        <a className="btn sm" href={nav.link('account')} data-testid="account-link"><Icon name="settings" />{t('app.settings')}</a>
        {/* Desktop do czasu ekranu ustawień ma przełącznik języka. */}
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
