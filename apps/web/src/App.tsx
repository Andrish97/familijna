import {DialogProvider, I18nProvider, ThemeProvider, ToastProvider, TooltipLayer, WindowGuard, useDeviceAttributes, useI18n} from '@verseon/shared-ui';
import {AccountPage} from './account/AccountPage';
import {ConfirmPage, ResetPage} from './account/LinkPages';
import {LoginPage} from './account/LoginPage';
import {AuthShell} from './account/Shell';
import {LeaseBusy, useLease} from './account/session';
import * as api from './account/api';
import {desktop} from './env';
import {currentPage, sitePath, useNav} from './site/nav';
import {navigate, useLinkInterception, useLocationHref} from './site/router';
import {HomePage, ManualPage, NotFoundPage, PrivacyPage, TermsPage, useAppGuard} from './site/Site';
import {ToolWindowPage, Workspace} from './workspace/Workspace';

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
  // Natywne okno desktopu (ustawienia, instrukcja): ta sama paczka, widok z #/okno/<rodzaj>.
  const tool = /^#\/okno\/(settings|manual)$/.exec(window.location.hash)?.[1];
  if (desktop() && tool) return <ToolWindowPage kind={tool} />;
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
  return window.location.hash === '#/ui' ? <Workspace /> : <WindowGuard onBack={() => navigate(nav.path('home'))}><Workspace /></WindowGuard>;
}
