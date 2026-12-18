import {lazy, Suspense, useEffect, type ComponentType} from 'react';
import {DialogProvider, I18nProvider, ThemeProvider, ToastProvider, TooltipLayer, useDeviceAttributes} from '@verseon/shared-ui';
import type {PageId} from '@verseon/core';
import {desktop} from './env';
import {currentPage} from './site/nav';
import {useLinkInterception, useLocationHref} from './site/router';

// Podział kodu (wydajność, jak w poprzednim projekcie): strony publiczne, konto i aplikacja to osobne części paczki.
// Wspólne moduły Vite pobiera równolegle (modulepreload), a po pokazaniu strony w tle pobieramy część,
// do której użytkownik najpewniej przejdzie: strona główna → logowanie → aplikacja.
const parts = {
  site: () => import('./site/Site'),
  connect: () => import('./connect/ConnectPage'),
  login: () => import('./account/LoginPage'),
  links: () => import('./account/LinkPages'),
  captcha: () => import('./account/DesktopCaptcha'),
  account: () => import('./account/AccountPage'),
  app: () => import('./workspace/AppPage'),
  workspace: () => import('./workspace/Workspace'),
};
const part = <M, K extends keyof M>(load: () => Promise<M>, name: K) =>
  lazy(async () => ({default: (await load())[name] as unknown as ComponentType}));
const HomePage = part(parts.site, 'HomePage');
const ManualPage = part(parts.site, 'ManualPage');
const PrivacyPage = part(parts.site, 'PrivacyPage');
const TermsPage = part(parts.site, 'TermsPage');
const NotFoundPage = part(parts.site, 'NotFoundPage');
const ConnectPage = part(parts.connect, 'ConnectPage');
const DesktopCaptchaPage = part(parts.captcha, 'DesktopCaptchaPage');
const LoginPage = part(parts.login, 'LoginPage');
const ConfirmPage = part(parts.links, 'ConfirmPage');
const ResetPage = part(parts.links, 'ResetPage');
const AccountPage = part(parts.account, 'AccountPage');
const AppPage = part(parts.app, 'AppPage');
const Workspace = part(parts.workspace, 'Workspace');
const ToolWindowPage = lazy(async () => {
  const {ToolWindowPage: Tool} = await parts.workspace();
  const kind = /^#\/okno\/(settings|manual|contact|login)$/.exec(window.location.hash)?.[1] ?? 'manual';
  return {default: () => <Tool kind={kind} />};
});

/** Co pobrać w tle po pokazaniu strony. */
const NEXT: Partial<Record<PageId, (keyof typeof parts)[]>> = {
  home: ['login', 'app'], manual: ['login'], privacy: ['login'], terms: ['login'], login: ['app'], account: ['app'], app: ['account'],
};
function usePrefetch(page: PageId | null) {
  useEffect(() => {
    const next = page ? NEXT[page] : undefined;
    if (!next) return;
    const idle = (window as {requestIdleCallback?: (cb: () => void) => number}).requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 300));
    idle(() => { for (const key of next) void parts[key]().catch(() => {}); });
  }, [page]);
}

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <DialogProvider>
          <ToastProvider>
            <Suspense fallback={null}><Page /></Suspense>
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
  usePrefetch(page);
  // Natywne okno desktopu (ustawienia, dokumenty, kontakt): ta sama paczka, widok z #/okno/<rodzaj>.
  if (desktop() && /^#\/okno\/(settings|manual|contact|login)$/.test(window.location.hash)) return <ToolWindowPage />;
  // Aplikacja desktopowa startuje z app://verseon/index.html: korzeń to od razu aplikacja.
  if (desktop() && page === 'home') return <Workspace />;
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
    case 'connect': return <ConnectPage />;
    case 'desktopCaptcha': return <DesktopCaptchaPage />;
    default: return <NotFoundPage />;
  }
}
