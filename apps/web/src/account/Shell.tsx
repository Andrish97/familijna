/* global document */
// Powłoka stron kont (logowanie, potwierdzenie, reset, ustawienia): tło .auth-body, przyciski w rogach, karta (ADR-014).
// Przed zalogowaniem: strzałka na stronę główną, język i motyw jako ikony, stopka stron publicznych.
// Ustawienia konta (po zalogowaniu): strzałka do aplikacji, język i motyw w sekcji „Wygląd”, bez stopki.
// Logowanie i konto tylko na komputerze albo dużym tablecie (WindowGuard).
import {useEffect, type ReactNode} from 'react';
import {Icon, LangSwitcher, ThemeSwitcher, WindowGuard, useI18n} from '@verseon/shared-ui';
import type {MessageKey} from '@verseon/i18n';
import {PAGES} from '@verseon/core';
import {currentPage, sitePath, useNav} from '../site/nav';
import {navigate} from '../site/router';
import {SiteFooter} from '../site/Site';

/** Logowanie i strony z maili: okno od 900 px, bez wymogu wysokości (klawiatura ekranowa na tablecie). */
export const AUTH_GUARD = {minWidth: 900, minHeight: 0};

export function AuthShell({children, wide = false, testId, lang = true}: {children: ReactNode; wide?: boolean; testId?: string; lang?: boolean}) {
  const {t} = useI18n();
  const nav = useNav();
  const page = currentPage();
  useEffect(() => {
    document.body.classList.add('auth-body');
    return () => document.body.classList.remove('auth-body');
  }, []);
  const back = lang ? 'home' : 'app';
  return (
    <WindowGuard rule={lang ? AUTH_GUARD : undefined} onBack={() => navigate(sitePath(back))}>
      <div className="auth-corner auth-corner--left">
        <a className="btn sm" href={sitePath(back)} data-testid="auth-back"><Icon name="arrow-left" /><span>{t(lang ? 'auth.backHome' : 'nav.page.app')}</span></a>
      </div>
      {lang && (
        <div className="auth-corner auth-corner--right">
          {/* „?” jak w poprzednim projekcie: rozdział instrukcji o koncie (manual w mapie stron). */}
          <a className="btn sm icon" href={nav.link('manual', {ch: page ? PAGES[page].manual : undefined})} aria-label={t('nav.page.manual')} title={t('nav.page.manual')} data-testid="manual-link"><Icon name="help" /></a>
          <ThemeSwitcher className="lang-pick" iconOnly /><LangSwitcher className="lang-pick" iconOnly />
        </div>
      )}
      <main className={'auth-shell' + (wide ? ' auth-shell--wide' : '')} data-testid={testId}>{children}</main>
      {lang && <SiteFooter />}
    </WindowGuard>
  );
}

const KNOWN = ['invalid_credentials', 'email_not_confirmed', 'rate_limited', 'captcha_required', 'captcha_failed', 'captcha_unavailable',
  'user_already_exists', 'username_taken', 'username_invalid', 'weak_password', 'signup_disabled', 'unknown_user', 'invalid_email',
  'network', 'invalid_session', 'rate_limited_email', 'invalid_body', 'login_timeout', 'login_cancelled', 'login_busy'];
/** Komunikat dla kodu błędu z API; nieznany kod daje komunikat ogólny. */
export function errorKey(code: string | undefined): MessageKey {
  return (KNOWN.includes(code || '') ? `auth.err.${code}` : 'auth.err.generic') as MessageKey;
}

export function Status({kind, children, testId}: {kind: 'ok' | 'warn' | 'error' | 'info'; children: ReactNode; testId?: string}) {
  if (!children) return null;
  const cls = kind === 'ok' ? 'callout callout--ok' : kind === 'info' ? 'callout' : 'callout callout--warn';
  return <p className={cls} role={kind === 'error' ? 'alert' : 'status'} data-testid={testId}>{children}</p>;
}
