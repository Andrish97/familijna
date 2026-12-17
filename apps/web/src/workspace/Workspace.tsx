/* global window, navigator, document */
// Przestrzeń robocza aplikacji (§3.1 specyfikacji, ADR-014), ta sama w web, PWA i desktopie. Zalążek z działającymi mechanizmami.
// Pasek w trzech częściach:
//   lewa   — przełącznik Plan/Historia i zwinięcie lewej kolumny (zwinięta albo za wąskie okno: zasłonka po lewej);
//   środek — cztery tryby; w Biblii i Pieśniach dostęp do biblioteki;
//   prawa  — widoki, ustawienia (okno, w nim polityka i regulamin), instrukcja „?” (okno), w web także „Pobierz”.
// Biblioteka i widoki zastępują całą przestrzeń i mają powrót. W desktopie pasek jest paskiem tytułu okna (ADR-009).
import {useEffect, useState, type ReactNode} from 'react';
import {PAGES, type AppInfo, type DisplayInfo} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Brand, Drawer, EmptyState, Icon, LangSwitcher, Modal, ThemeSwitcher, ToggleGroup, consoleWarning, useI18n} from '@verseon/shared-ui';
import {desktop} from '../env';
import {Gallery} from '../Gallery';
import {AppDocDialog, DOCS, DocWindowBody, DownloadMenu, type Doc} from '../site/Site';
import {useNav} from '../site/nav';
import {ContactDialog} from '../support/ContactDialog';

const MODES = ['bible', 'songs', 'announcements', 'media'] as const;
type Mode = (typeof MODES)[number];
type Screen = 'work' | 'library' | 'views';
/** Poniżej tej szerokości lewa kolumna jest zawsze zasłonką. */
const LEFT_INLINE_MIN = 1200;
const STORE = 'verseon.workspace';

function load(): {left: 'plan' | 'history'; leftOpen: boolean; mode: Mode} {
  try { return {left: 'plan', leftOpen: true, mode: 'bible', ...JSON.parse(localStorage.getItem(STORE) || '{}')}; } catch { return {left: 'plan', leftOpen: true, mode: 'bible'}; }
}

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= LEFT_INLINE_MIN);
  useEffect(() => {
    const update = () => setWide(window.innerWidth >= LEFT_INLINE_MIN);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return wide;
}

export function Workspace() {
  const {lang, t} = useI18n();
  const bridge = desktop();
  const [state, setState] = useState(load);
  const [screen, setScreen] = useState<Screen>('work');
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState(false);
  const [doc, setDoc] = useState<Doc | null>(null);
  const [contact, setContact] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [displays, setDisplays] = useState<DisplayInfo[] | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [gallery, setGallery] = useState(() => window.location.hash === '#/ui');
  const wide = useWide();
  const inline = wide && state.leftOpen;

  useEffect(() => consoleWarning(lang), [lang]);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* tryb prywatny */ } }, [state]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (!bridge) return;
    void bridge.displays().then(setDisplays);
    void bridge.info().then(i => { setInfo(i); document.documentElement.dataset.desktop = i.platform; });
  }, [bridge]);
  useEffect(() => {
    const onHash = () => setGallery(window.location.hash === '#/ui');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const set = (patch: Partial<typeof state>) => setState(s => ({...s, ...patch}));
  const channel = bridge ? t(bridge.channel === 'staging' ? 'app.channel.staging' : 'app.channel.production') : t('app.channel.web');
  const leftToggle = () => (wide ? set({leftOpen: !state.leftOpen}) : setDrawer(d => !d));
  const library = state.mode === 'bible' || state.mode === 'songs';

  if (gallery) {
    return <>
      <header className="topbar app-topbar"><Brand /><span className="topbar-spacer" /><a className="btn sm" href="#/" data-testid="gallery-link">{t('gallery.back')}</a></header>
      <Gallery />
    </>;
  }

  const leftPanel = (
    <div className="ws-panel" data-testid="ws-left">
      <EmptyState>{t(state.left === 'plan' ? 'ws.plan.empty' : 'ws.history.empty')}</EmptyState>
    </div>
  );

  return (
    <>
      <header className="topbar app-topbar ws-bar" data-testid="app-topbar">
        <div className="ws-bar-part ws-bar-left">
          {bridge?.platform !== 'darwin' && <Brand />}
          <button type="button" className="btn sm" onClick={leftToggle} aria-expanded={inline || drawer} data-testid="left-toggle"
            title={t(inline || drawer ? 'ws.left.hide' : 'ws.left.show')} aria-label={t(inline || drawer ? 'ws.left.hide' : 'ws.left.show')}><Icon name="drawer" /></button>
          <ToggleGroup size="sm" value={state.left} onChange={v => { set({left: v as 'plan' | 'history'}); if (!wide) setDrawer(true); }} testId="left-tab"
            options={[{value: 'plan', label: t('ws.plan')}, {value: 'history', label: t('ws.history')}]} />
        </div>
        <div className="ws-bar-part ws-bar-center">
          <ToggleGroup size="sm" value={state.mode} onChange={v => { set({mode: v as Mode}); setScreen('work'); }} testId="modes"
            options={MODES.map(m => ({value: m, label: t(`ws.mode.${m}` as MessageKey)}))} />
          {library && <button type="button" className={'btn sm' + (screen === 'library' ? ' gold' : '')} onClick={() => setScreen(screen === 'library' ? 'work' : 'library')} data-testid="library-open"><Icon name="folder-open" /><span>{t('ws.library')}</span></button>}
        </div>
        <div className="ws-bar-part ws-bar-right">
          <span className="badge" data-testid="channel">{channel}</span>
          {!bridge && <DownloadMenu />}
          <button type="button" className={'btn sm' + (screen === 'views' ? ' gold' : '')} onClick={() => setScreen(screen === 'views' ? 'work' : 'views')} data-testid="views-open"><Icon name="display" /><span>{t('ws.views')}</span></button>
          <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('settings', lang) : setSettings(true))} data-testid="settings-open" title={t('app.settings')} aria-label={t('app.settings')}><Icon name="settings" /></button>
          <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('manual', lang) : setDoc('manual'))} data-testid="manual-open" title={t('nav.page.manual')} aria-label={t('nav.page.manual')}><Icon name="help" /></button>
        </div>
      </header>

      {screen !== 'work' ? (
        <FullScreen title={t(screen === 'library' ? 'ws.library' : 'ws.views')} onBack={() => setScreen('work')} testId={`ws-${screen}`}>
          <EmptyState>{t(screen === 'library' ? (state.mode === 'bible' ? 'ws.library.bible' : 'ws.library.songs') : 'ws.views.empty')}</EmptyState>
        </FullScreen>
      ) : (
        <main className={'ws-grid' + (inline ? '' : ' ws-grid--no-left')} data-testid="ws-work">
          {inline && leftPanel}
          <section className="ws-panel ws-center" data-testid="ws-center">
            <h1 className="app-title">{t(`ws.mode.${state.mode}` as MessageKey)}</h1>
            <p className={online ? 'callout callout--ok' : 'callout callout--warn'} data-testid="network">{t(online ? 'status.online' : 'status.offline')}</p>
            <EmptyState>{t('ws.mode.empty')}</EmptyState>
          </section>
          <aside className="ws-panel ws-right" data-testid="displays" aria-labelledby="displays-title">
            <h2 id="displays-title" className="section-title">{t('ws.outputs')}</h2>
            {!bridge && <p className="hint">{t('displays.empty')}</p>}
            {displays && <>
              <p className="hint">{t('displays.count', {count: displays.length})}</p>
              <ul className="display-list">{displays.map(d => (
                <li key={d.id}>{d.label || `#${d.id}`} · {d.bounds.width}×{d.bounds.height}{d.primary && <span className="badge badge--muted">{t('displays.primary')}</span>}</li>
              ))}</ul>
            </>}
            {info && <p className="hint app-version" data-testid="version">v{info.version} · {info.platform}</p>}
          </aside>
        </main>
      )}

      {!inline && <Drawer open={drawer} onClose={() => setDrawer(false)} label={t(state.left === 'plan' ? 'ws.plan' : 'ws.history')}>{leftPanel}</Drawer>}

      <Modal open={settings} title={t('app.settings')} onClose={() => setSettings(false)} testId="settings-dialog">
        <SettingsBody onContact={() => { setSettings(false); setContact(true); }} onDoc={d => { setSettings(false); setDoc(d); }} onClose={() => setSettings(false)} />
      </Modal>
      <AppDocDialog doc={doc} chapter={doc === 'manual' ? PAGES.app.manual : undefined} onClose={() => setDoc(null)} />
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </>
  );
}

/** Ekran zastępujący przestrzeń roboczą (biblioteka, widoki) z powrotem. */
function FullScreen({title, onBack, children, testId}: {title: string; onBack: () => void; children: ReactNode; testId: string}) {
  const {t} = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.overlay')) onBack(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onBack]);
  return (
    <main className="wrap ws-full" data-testid={testId}>
      <div className="cluster"><button type="button" className="btn sm" onClick={onBack} data-testid="ws-back"><Icon name="arrow-left" /><span>{t('ws.back')}</span></button><h1 className="app-title">{title}</h1></div>
      {children}
    </main>
  );
}

/** Treść ustawień (zalążek): wygląd i język, konto, informacje (kontakt, polityka, regulamin). Wspólna dla Modal i okna desktopu. */
function SettingsBody({onContact, onDoc, onClose}: {onContact: () => void; onDoc: (d: Doc) => void; onClose: () => void}) {
  const {t, lang} = useI18n();
  const nav = useNav();
  const bridge = desktop();
  return (
    <div className="ws-settings" data-testid="settings-body">
      <h3 className="section-title">{t('ws.settings.look')}</h3>
      <div className="cluster"><ThemeSwitcher /><LangSwitcher /></div>
      <h3 className="section-title">{t('account.title')}</h3>
      <div className="cluster">
        {!bridge && <a className="btn sm" href={nav.link('account')} data-testid="account-link"><Icon name="person" /><span>{t('account.title')}</span></a>}
        {!bridge && <a className="btn sm" href="#/ui" onClick={onClose} data-testid="gallery-open">{t('gallery.open')}</a>}
      </div>
      {/* Polityka i regulamin w aplikacji tylko tutaj; otwierają okno z układem instrukcji (w desktopie natywne). */}
      <h3 className="section-title">{t('ws.settings.info')}</h3>
      <div className="cluster">
        <button type="button" className="btn sm" onClick={onContact} data-testid="contact-link"><Icon name="envelope" /><span>{t('contact.open')}</span></button>
        <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('privacy', lang) : onDoc('privacy'))} data-testid="privacy-open"><Icon name="shield" /><span>{t('nav.page.privacy')}</span></button>
        <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('terms', lang) : onDoc('terms'))} data-testid="terms-open"><Icon name="file-doc" /><span>{t('nav.page.terms')}</span></button>
      </div>
    </div>
  );
}

/**
 * Natywne okno desktopu (ADR-014): app://verseon/index.html#/okno/<rodzaj>. Pasek okna jest paskiem tytułu
 * z systemowymi przyciskami; treść ta sama co w oknach Modal aplikacji web.
 */
export function ToolWindowPage({kind}: {kind: string}) {
  const {t} = useI18n();
  const [contact, setContact] = useState(false);
  const bridge = desktop();
  const doc = (DOCS as string[]).includes(kind) ? kind as Doc : null;
  useEffect(() => { if (bridge) document.documentElement.dataset.desktop = bridge.platform; }, [bridge]);
  const title = doc ? t(`nav.page.${doc}`) : t('app.settings');
  useEffect(() => { document.title = `${title} · VerseOn`; }, [title]);
  return (
    <>
      <header className="topbar app-topbar" data-testid="tool-window-bar"><span className="topbar-title">{title}</span></header>
      <main className="wrap ws-full tool-window" data-testid={`tool-window-${kind}`}>
        {doc ? <DocWindowBody doc={doc} />
          : <SettingsBody onContact={() => setContact(true)} onDoc={d => void bridge?.openWindow(d, document.documentElement.lang)} onClose={() => window.close()} />}
      </main>
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </>
  );
}
