// Panel admina VerseOn (VO-022), jak dawny panel: skrzynka ze zgłoszeniami, wykluczenia, ustawienia maili i logi funkcji poczty.
// Gdy API środowiska nie odpowiada (staging zatrzymany po testach: 502), jeden czytelny stan zamiast błędów w zakładkach.
// Wygląd jak aplikacja (uwaga właściciela 2026-12-18): zakładki jako przyciski na górnym pasku, treść na całą szerokość, bez karty.
import {useEffect, useRef, useState} from 'react';
import {BlockingScreen, Brand, Button, DialogProvider, I18nProvider, Icon, ThemeProvider, ThemeSwitcher, ToastProvider, ToggleGroup, WindowGuard, tabFromUrl, useDeviceAttributes, useFitBar, useGuardState, useI18n} from '@verseon/shared-ui';
import {ApiError, get} from './api';
import {ExclusionsTab} from './Exclusions';
import {Mailbox} from './Mailbox';
import {MailSettingsTab} from './MailSettings';
import {Logs} from './Logs';
import {NotificationsDialog} from './Notifications';

const TABS = [{id: 'mail', icon: 'envelope'}, {id: 'exclusions', icon: 'filter'}, {id: 'settings', icon: 'settings'}, {id: 'logs', icon: 'categories'}] as const;

// Panel po polsku (bez przełącznika języka); język wiadomości wybiera się przy pisaniu odpowiedzi.
// Tylko komputer albo duży tablet, jak aplikacja (ADR-014): na telefonie blokada WindowGuard. Wyjątek: powiadomienia
// (krok 6a) da się włączyć na telefonie z ekranu blokady, bo tam przydają się najbardziej (PWA na iPhonie i Androidzie).
export function App() {
  return <I18nProvider lang="pl"><ThemeProvider><ToastProvider><DialogProvider><Shell /></DialogProvider></ToastProvider></ThemeProvider></I18nProvider>;
}

function Shell() {
  const {t} = useI18n();
  useDeviceAttributes();
  const [push, setPush] = useState(false);
  // Blokada leży nad wszystkim (--z-block): okno powiadomień otwarte z niej zastępuje ją do zamknięcia.
  const blocked = useGuardState() !== 'ok';
  return (
    <>
      {!(blocked && push) && <WindowGuard actions={[{key: 'push', label: t('admin.push.open'), icon: 'bell', onClick: () => setPush(true)}]}>
        <Panel onPush={() => setPush(true)} />
      </WindowGuard>}
      <NotificationsDialog open={push} onClose={() => setPush(false)} />
    </>
  );
}

function Panel({onPush}: {onPush: () => void}) {
  const {t} = useI18n();
  const [tab, setTab] = useState(() => tabFromUrl('tab', TABS.map(t => t.id), 'mail'));
  const [env, setEnv] = useState<string>('');
  const [down, setDown] = useState(false);
  const check = () => get<{env: string}>('/health').then(r => { setEnv(r.env); setDown(false); },
    e => { setEnv(''); setDown(e instanceof ApiError && (e.status >= 500 || e.code === 'network')); });
  useEffect(() => { void check(); }, []);
  // Pasek zawsze się mieści: z napisami albo same ikony z podpowiedziami (useFitBar, jak w aplikacji).
  const bar = useRef<HTMLElement>(null);
  const compact = useFitBar(bar, [env]);
  const choose = (id: string) => {
    setTab(id as typeof tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState(null, '', url.pathname + url.search);
  };
  return (
    <>
    {/* Pasek jak w aplikacji: znak i środowisko, zakładki jako przyciski na środku, motyw i wylogowanie po prawej. */}
    <header ref={bar} className="topbar admin-bar" data-compact={compact || undefined} data-testid="admin-bar">
      <div className="admin-bar-part">
        <Brand />
        <span className="admin-title">{t('admin.title')}</span>
        {env && <span className={'tag ' + (env === 'production' ? 'tag--gold' : 'tag--info')} data-testid="env">{t(env === 'production' ? 'admin.env.production' : 'admin.env.staging')}</span>}
      </div>
      <ToggleGroup value={tab} onChange={choose} label={t('admin.tabs')} testId="admin-tabs"
        options={TABS.map(x => ({value: x.id, label: t(`admin.tab.${x.id}`), icon: x.icon, title: t(`admin.tab.${x.id}`)}))} />
      <div className="admin-bar-part admin-bar-right">
        <Button icon="bell" size="sm" aria-label={t('admin.push.open')} onClick={onPush} data-testid="push-open" />
        <ThemeSwitcher iconOnly />
        <a className="btn sm" href="/cdn-cgi/access/logout" title={t('admin.logout')} aria-label={t('admin.logout')} data-testid="logout"><Icon name="arrow-right" /><span>{t('admin.logout')}</span></a>
      </div>
    </header>
    {down && <BlockingScreen icon="warning" title={t('admin.down.title')} message={t('admin.down.text')} testId="admin-down"
      actions={[{key: 'retry', label: t('admin.down.retry'), icon: 'refresh', accent: true, onClick: () => void check()}]} />}
    <main className={'admin-main admin-main--' + tab} data-testid={'tab-' + tab}>
      {!down && <>
        {tab === 'mail' && <Mailbox />}
        {tab === 'exclusions' && <ExclusionsTab />}
        {tab === 'settings' && <MailSettingsTab />}
        {tab === 'logs' && <Logs />}
      </>}
    </main>
    </>
  );
}
