// Panel admina VerseOn (VO-022), jak dawny panel: skrzynka ze zgłoszeniami, wykluczenia, ustawienia maili i logi funkcji poczty.
// Gdy API środowiska nie odpowiada (staging zatrzymany po testach: 502), jeden czytelny stan zamiast błędów w zakładkach.
// Wygląd z @verseon/shared-styles i @verseon/shared-ui: TabsCard i ThemeSwitcher (sama ikona) jak w aplikacji.
import {useEffect, useState} from 'react';
import {BlockingScreen, Brand, DialogProvider, I18nProvider, Icon, TabsCard, ThemeProvider, ThemeSwitcher, ToastProvider, WindowGuard, tabFromUrl, useI18n} from '@verseon/shared-ui';
import {ApiError, get} from './api';
import {ExclusionsTab} from './Exclusions';
import {Mailbox} from './Mailbox';
import {MailSettingsTab} from './MailSettings';
import {Logs} from './Logs';

const TABS = [{id: 'mail', icon: 'envelope'}, {id: 'exclusions', icon: 'filter'}, {id: 'settings', icon: 'settings'}, {id: 'logs', icon: 'categories'}] as const;

// Panel po polsku (bez przełącznika języka); język wiadomości wybiera się przy pisaniu odpowiedzi.
// Tylko komputer albo duży tablet, jak aplikacja (ADR-014): na telefonie blokada WindowGuard.
export function App() {
  return <I18nProvider lang="pl"><WindowGuard><Panel /></WindowGuard></I18nProvider>;
}

function Panel() {
  const {t} = useI18n();
  const [tab, setTab] = useState(() => tabFromUrl('tab', TABS.map(t => t.id), 'mail'));
  const [env, setEnv] = useState<string>('');
  const [down, setDown] = useState(false);
  const check = () => get<{env: string}>('/health').then(r => { setEnv(r.env); setDown(false); },
    e => { setEnv(''); setDown(e instanceof ApiError && (e.status >= 500 || e.code === 'network')); });
  useEffect(() => { void check(); }, []);
  return (
      <ThemeProvider>
        <ToastProvider>
          <DialogProvider>
            <header className="topbar admin-topbar">
              <Brand />
              <span className="admin-title">{t('admin.title')}</span>
              {env && <span className={'tag ' + (env === 'production' ? 'tag--gold' : 'tag--info')} data-testid="env">{t(env === 'production' ? 'admin.env.production' : 'admin.env.staging')}</span>}
              <span className="topbar-spacer" />
              {/* Przełącznik motywu, w rogu wylogowanie z Cloudflare Access (sesja panelu). */}
              <ThemeSwitcher iconOnly />
              <a className="btn sm admin-logout" href="/cdn-cgi/access/logout" data-testid="logout"><Icon name="arrow-right" /><span>{t('admin.logout')}</span></a>
            </header>
            {down && <BlockingScreen icon="warning" title={t('admin.down.title')} message={t('admin.down.text')} testId="admin-down"
              actions={[{key: 'retry', label: t('admin.down.retry'), icon: 'refresh', accent: true, onClick: () => void check()}]} />}
            <main className="admin-main" data-testid={'tab-' + tab}>
              <TabsCard items={TABS.map(x => ({...x, label: t(`admin.tab.${x.id}`)}))} value={tab} onChange={setTab} param="tab" label={t('admin.tabs')} testId="admin-tabs" className={'admin-card admin-card--' + tab}>
                {down ? null : <>
                {tab === 'mail' && <Mailbox />}
                {tab === 'exclusions' && <ExclusionsTab />}
                {tab === 'settings' && <MailSettingsTab />}
                {tab === 'logs' && <Logs />}
                </>}
              </TabsCard>
            </main>
          </DialogProvider>
        </ToastProvider>
      </ThemeProvider>
  );
}
