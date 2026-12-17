// Panel admina VerseOn (VO-022), jak dawny panel: skrzynka ze zgłoszeniami, ustawienia maili i logi funkcji poczty.
// Wygląd z @verseon/shared-styles i @verseon/shared-ui. Panel po polsku; maile do użytkowników w ich języku.
import {useEffect, useState} from 'react';
import {Brand, DialogProvider, I18nProvider, TabsCard, ThemeProvider, ThemeSwitcher, ToastProvider, tabFromUrl} from '@verseon/shared-ui';
import {get} from './api';
import {Mailbox} from './Mailbox';
import {MailSettingsTab} from './MailSettings';
import {Logs} from './Logs';

const TABS = [
  {id: 'mail', label: 'Skrzynka', icon: 'envelope'},
  {id: 'settings', label: 'Ustawienia maili', icon: 'settings'},
  {id: 'logs', label: 'Logi', icon: 'categories'},
];

export function App() {
  const [tab, setTab] = useState(() => tabFromUrl('tab', TABS.map(t => t.id), 'mail'));
  const [env, setEnv] = useState<string>('');
  useEffect(() => { get<{env: string}>('/health').then(r => setEnv(r.env), () => setEnv('')); }, []);
  return (
    <I18nProvider lang="pl">
      <ThemeProvider>
        <ToastProvider>
          <DialogProvider>
            <header className="topbar admin-topbar">
              <Brand />
              <span className="admin-title">Administracja</span>
              {env && <span className={'tag ' + (env === 'production' ? 'tag--gold' : 'tag--info')} data-testid="env">{env === 'production' ? 'produkcja' : 'staging'}</span>}
              <span className="topbar-spacer" />
              <ThemeSwitcher className="lang-pick" />
            </header>
            <main className="admin-main" data-testid={'tab-' + tab}>
              <TabsCard items={TABS} value={tab} onChange={setTab} param="tab" label="Sekcje panelu" testId="admin-tabs" className={'admin-card admin-card--' + tab}>
                {tab === 'mail' && <Mailbox />}
                {tab === 'settings' && <MailSettingsTab />}
                {tab === 'logs' && <Logs />}
              </TabsCard>
            </main>
          </DialogProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
