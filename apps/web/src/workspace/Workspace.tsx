/* global window, navigator, document */
// Przestrzeń robocza aplikacji (§3.1 specyfikacji, ADR-014), ta sama w web, PWA i desktopie. Zalążek z działającymi mechanizmami.
// Pasek w trzech częściach:
//   lewa   — przełącznik Plan/Historia i zwinięcie lewej kolumny (zwinięta albo za wąskie okno: zasłonka po lewej);
//   środek — cztery tryby; w Biblii i Pieśniach dostęp do biblioteki;
//   prawa  — widoki, kontakt, ustawienia (okno), „?” dokumenty: instrukcja, polityka, regulamin (okno), w web także „Pobierz”.
// Biblioteka i widoki zastępują całą przestrzeń i mają powrót. W desktopie pasek jest paskiem tytułu okna (ADR-009).
import {useEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {PAGES, type AppInfo, type DisplayInfo} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Brand, Drawer, EmptyState, Icon, LangSwitcher, Modal, Splitter, ThemeSwitcher, ToggleGroup, consoleWarning, useFitBar, useI18n, useStoredWidth} from '@verseon/shared-ui';
import {desktop} from '../env';
import {Gallery} from '../Gallery';
import {AppDocDialog, DocWindowBody, DownloadMenu, SupportButton, type Doc} from '../site/Site';
import {useNav} from '../site/nav';
import {ContactDialog} from '../support/ContactDialog';

const MODES = ['bible', 'songs', 'announcements', 'media'] as const;
type Mode = (typeof MODES)[number];
/** Ikony trybów: te same co na stronie głównej (Biblia, Pieśni), ogłoszenia i multimedia. */
const MODE_ICON: Record<Mode, string> = {bible: 'file-doc', songs: 'text', announcements: 'megaphone', media: 'image'};
type Screen = 'work' | 'library' | 'views';
/** Poniżej tej szerokości lewa kolumna jest zawsze zasłonką. */
const LEFT_INLINE_MIN = 1200;
const STORE = 'verseon.workspace';

function load(): {left: 'plan' | 'history'; leftOpen: boolean; mode: Mode} {
  try { return {left: 'plan', leftOpen: true, mode: 'bible', ...JSON.parse(localStorage.getItem(STORE) || '{}')}; } catch { return {left: 'plan', leftOpen: true, mode: 'bible'}; }
}

function useWindowWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return width;
}

/** Granice szerokości kolumn (uwaga właściciela 2026-12-18: przeciąganie „w granicach rozsądku”); środek nie węższy niż CENTER_MIN. */
const LEFT = {initial: 280, min: 200, max: 440};
const RIGHT = {initial: 300, min: 240, max: 480};
const CENTER_MIN = 420;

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
  const winW = useWindowWidth();
  const wide = winW >= LEFT_INLINE_MIN;
  const inline = wide && state.leftOpen;
  const [rightW, setRightW] = useStoredWidth('verseon.ws.right', RIGHT.initial, RIGHT.min, Math.min(RIGHT.max, winW - (inline ? LEFT.min : 0) - CENTER_MIN));
  const [leftW, setLeftW] = useStoredWidth('verseon.ws.left', LEFT.initial, LEFT.min, Math.min(LEFT.max, winW - rightW - CENTER_MIN));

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

  // Pasek bez nakładania się części (zasada „nic uciętego”): gdy pełne napisy się nie mieszczą, same ikony z podpowiedziami.
  // Naturalną szerokość mierzymy w trybie pomiaru (data-measure: bez kurczenia i z napisami), zanim przeglądarka narysuje pasek.
  const bar = useRef<HTMLElement>(null);
  const compact = useFitBar(bar, [lang, library, screen, gallery]);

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
      <header ref={bar} className="topbar app-topbar ws-bar" data-compact={compact || undefined} data-testid="app-topbar">
        <div className="ws-bar-part ws-bar-left">
          {bridge?.platform !== 'darwin' && <Brand />}
          <button type="button" className="btn sm" onClick={leftToggle} aria-expanded={inline || drawer} data-testid="left-toggle"
            title={t(inline || drawer ? 'ws.left.hide' : 'ws.left.show')} aria-label={t(inline || drawer ? 'ws.left.hide' : 'ws.left.show')}><Icon name="drawer" /></button>
          <ToggleGroup size="sm" value={state.left} onChange={v => { set({left: v as 'plan' | 'history'}); if (!wide) setDrawer(true); }} testId="left-tab"
            options={[{value: 'plan', label: t('ws.plan'), icon: 'calendar', title: t('ws.plan')}, {value: 'history', label: t('ws.history'), icon: 'hourglass', title: t('ws.history')}]} />
        </div>
        <div className="ws-bar-part ws-bar-center">
          <ToggleGroup size="sm" value={state.mode} onChange={v => { set({mode: v as Mode}); setScreen('work'); }} testId="modes"
            options={MODES.map(m => ({value: m, label: t(`ws.mode.${m}` as MessageKey), icon: MODE_ICON[m], title: t(`ws.mode.${m}` as MessageKey)}))} />
          {library && <button type="button" className={'btn sm' + (screen === 'library' ? ' gold' : '')} onClick={() => setScreen(screen === 'library' ? 'work' : 'library')} data-testid="library-open" title={t('ws.library')} aria-label={t('ws.library')}><Icon name="folder-open" /><span>{t('ws.library')}</span></button>}
        </div>
        <div className="ws-bar-part ws-bar-right">
          <span className="badge" data-testid="channel">{channel}</span>
          {!bridge && <DownloadMenu />}
          <button type="button" className={'btn sm' + (screen === 'views' ? ' gold' : '')} onClick={() => setScreen(screen === 'views' ? 'work' : 'views')} data-testid="views-open" title={t('ws.views')} aria-label={t('ws.views')}><Icon name="display" /><span>{t('ws.views')}</span></button>
          {/* Kontakt w widocznym miejscu (uwaga właściciela 2026-12-18), tylko tutaj. */}
          <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('contact', lang) : setContact(true))} data-testid="contact-link" title={t('contact.open')} aria-label={t('contact.open')}><Icon name="envelope" /></button>
          <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('settings', lang) : setSettings(true))} data-testid="settings-open" title={t('app.settings')} aria-label={t('app.settings')}><Icon name="settings" /></button>
          <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('manual', lang) : setDoc('manual'))} data-testid="manual-open" title={t('nav.page.manual')} aria-label={t('nav.page.manual')}><Icon name="help" /></button>
        </div>
      </header>

      {screen !== 'work' ? (
        <FullScreen title={t(screen === 'library' ? 'ws.library' : 'ws.views')} onBack={() => setScreen('work')} testId={`ws-${screen}`}>
          <EmptyState>{t(screen === 'library' ? (state.mode === 'bible' ? 'ws.library.bible' : 'ws.library.songs') : 'ws.views.empty')}</EmptyState>
        </FullScreen>
      ) : (
        <main className={'ws-grid' + (inline ? '' : ' ws-grid--no-left')} data-testid="ws-work"
          style={{'--ws-left': leftW + 'px', '--ws-right': rightW + 'px'} as CSSProperties}>
          {inline && <>{leftPanel}<Splitter value={leftW} onChange={setLeftW} initial={LEFT.initial} min={LEFT.min} max={Math.min(LEFT.max, winW - rightW - CENTER_MIN)}
            label={t('ws.resize.left')} testId="split-left" /></>}
          <section className="ws-panel ws-center" data-testid="ws-center">
            <h1 className="app-title">{t(`ws.mode.${state.mode}` as MessageKey)}</h1>
            <p className={online ? 'callout callout--ok' : 'callout callout--warn'} data-testid="network">{t(online ? 'status.online' : 'status.offline')}</p>
            <EmptyState>{t('ws.mode.empty')}</EmptyState>
          </section>
          <Splitter value={rightW} onChange={setRightW} initial={RIGHT.initial} min={RIGHT.min} max={Math.min(RIGHT.max, winW - (inline ? leftW : 0) - CENTER_MIN)}
            side="after" label={t('ws.resize.right')} testId="split-right" />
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
        <SettingsBody onClose={() => setSettings(false)} />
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

/** Treść ustawień (zalążek): wygląd i język, konto. Wspólna dla Modal i okna desktopu. */
function SettingsBody({onClose}: {onClose: () => void}) {
  const {t} = useI18n();
  const nav = useNav();
  const bridge = desktop();
  return (
    <div className="ws-settings" data-testid="settings-body">
      <h3 className="section-title">{t('ws.settings.look')}</h3>
      <div className="cluster"><ThemeSwitcher /><LangSwitcher /></div>
      <h3 className="section-title">{t('account.title')}</h3>
      <div className="cluster">
        {!bridge && <a className="btn sm" href={nav.link('account')} data-testid="account-link"><Icon name="person" /><span>{t('account.title')}</span></a>}
        {!bridge && <a className="btn sm" href="#/ui" onClick={onClose} data-testid="gallery-open"><Icon name="categories" /><span>{t('gallery.open')}</span></a>}
      </div>
      <h3 className="section-title">{t('support.title')}</h3>
      <p className="hint">{t('support.text')}</p>
      <div className="cluster"><SupportButton /></div>
    </div>
  );
}

/**
 * Natywne okno desktopu (ADR-014): app://verseon/index.html#/okno/<rodzaj>. Pasek okna jest paskiem tytułu
 * z systemowymi przyciskami; treść ta sama co w oknach Modal aplikacji web.
 */
export function ToolWindowPage({kind}: {kind: string}) {
  const {t} = useI18n();
  const bridge = desktop();
  useEffect(() => { if (bridge) document.documentElement.dataset.desktop = bridge.platform; }, [bridge]);
  const title = kind === 'manual' ? t('doc.switch') : kind === 'contact' ? t('contact.title') : t('app.settings');
  useEffect(() => { document.title = `${title} · VerseOn`; }, [title]);
  return (
    <>
      <header className="topbar app-topbar" data-testid="tool-window-bar"><span className="topbar-title">{title}</span></header>
      <main className="wrap ws-full tool-window" data-testid={`tool-window-${kind}`}>
        {kind === 'manual' ? <DocWindowBody doc="manual" chapter={PAGES.app.manual} />
          : kind === 'contact' ? <ContactDialog open inline onClose={() => window.close()} />
          : <SettingsBody onClose={() => window.close()} />}
      </main>
    </>
  );
}
