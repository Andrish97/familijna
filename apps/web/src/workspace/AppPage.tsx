/* global window */
// Wejście do aplikacji (osobna część paczki): kontrola urządzenia, jedna sesja, przestrzeń robocza.
import {WindowGuard, useI18n} from '@verseon/shared-ui';
import {AuthShell} from '../account/Shell';
import {LeaseBusy, useLease} from '../account/session';
import * as api from '../account/api';
import {desktop} from '../env';
import {sitePath, useNav} from '../site/nav';
import {navigate} from '../site/router';
import {useAppGuard} from '../site/Site';
import {Workspace} from './Workspace';

/**
 * Aplikacja: komputer albo duży tablet (WindowGuard z progiem ekranów roboczych).
 * Jedna sesja na konto (ADR-010): w przeglądarce aplikacja zajmuje konto, a gdy jest otwarte gdzie indziej, pyta o przejęcie.
 */
export function AppPage() {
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
