/* global window, navigator, document */
// Przestrzeń robocza aplikacji (§3.1 specyfikacji, ADR-014), ta sama w web, PWA i desktopie. Zalążek z działającymi mechanizmami.
// Pasek w trzech częściach:
//   lewa   — przełącznik Plan/Historia i zwinięcie lewej kolumny (zwinięta albo za wąskie okno: zasłonka po lewej);
//   środek — cztery tryby; w Biblii i Pieśniach dostęp do biblioteki;
//   prawa  — widoki, kontakt, ustawienia (okno), „?” dokumenty: instrukcja, polityka, regulamin (okno), w web także „Pobierz”.
// Biblioteka i widoki zastępują całą przestrzeń i mają powrót. W desktopie pasek jest paskiem tytułu okna (ADR-009).
import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {PAGES, SAMPLE_OUTPUTS, columnOutputs, type AppInfo, type DisplayInfo} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Brand, Drawer, EmptyState, Icon, LangSwitcher, Modal, OutputCard, Splitter, ThemeSwitcher, ToggleGroup, consoleWarning, useI18n, useStoredWidth} from '@verseon/shared-ui';
import {currentChannel} from '../account/api';
import {DesktopAccount, DesktopLoginWindow} from '../account/DesktopLogin';
import {desktop} from '../env';
import {Gallery} from '../Gallery';
import {AppDocDialog, DocWindowBody, DownloadMenu, SupportButton, type Doc} from '../site/Site';
import {useNav} from '../site/nav';
import {ContactDialog} from '../support/ContactDialog';

const MODES = ['bible', 'songs', 'announcements', 'media'] as const;
type Mode = (typeof MODES)[number];
/** Ikony trybów: te same co na stronie głównej (Biblia, Pieśni), ogłoszenia i multimedia. */
const MODE_ICON: Record<Mode, string> = {bible: 'bible', songs: 'music', announcements: 'megaphone', media: 'image'};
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
  // Najmniejsze szerokości kolumn: nie węższe niż ich część paska w wersji z samymi ikonami (mierzone niżej).
  const [mins, setMins] = useState({l: LEFT.min, c: CENTER_MIN, r: RIGHT.min});
  const minL = Math.max(LEFT.min, mins.l);
  const minR = Math.max(RIGHT.min, mins.r);
  const minC = Math.max(CENTER_MIN, mins.c);
  const maxR = Math.min(RIGHT.max, winW - (inline ? minL : 0) - minC);
  const [rightW, setRightW] = useStoredWidth('verseon.ws.right', RIGHT.initial, minR, maxR);
  const maxL = Math.min(LEFT.max, winW - rightW - minC);
  const [leftW, setLeftW] = useStoredWidth('verseon.ws.left', LEFT.initial, minL, maxL);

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
  const outputs = currentChannel() === 'staging' ? columnOutputs(SAMPLE_OUTPUTS) : [];
  const channel = bridge ? t(bridge.channel === 'staging' ? 'app.channel.staging' : 'app.channel.production') : '';
  // Kolumna planu (uwagi właściciela 2026-12-18) ma dwa tryby. Przypięta: w pasku Plan/Historia i przycisk trybu („zasłonka”).
  // Zasłonka: w pasku przycisk wysuwający (przy wysuniętej X) i na szerokim oknie przycisk trybu („przypnij”);
  // Plan/Historia są w środku zasłonki. Wąskie okno to zawsze zasłonka. Każdy przycisk w jednym miejscu.
  // Przejście trybu kolumny animowane (View Transitions): kolumny i części paska przesuwają się razem.
  // Bez wsparcia przeglądarki albo przy ograniczeniu ruchu zmiana jest natychmiastowa.
  const animate = (fn: () => void) => {
    const doc = document as Document & {startViewTransition?: (cb: () => void) => unknown};
    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { fn(); return; }
    doc.startViewTransition(() => flushSync(fn));
  };
  const unpin = () => animate(() => { setDrawer(false); set({leftOpen: false}); });
  const pin = () => animate(() => { setDrawer(false); set({leftOpen: true}); });
  const leftTabs = <ToggleGroup size="sm" value={state.left} onChange={v => { set({left: v as 'plan' | 'history'}); }} testId="left-tab"
    options={[{value: 'plan', label: t('ws.plan'), icon: 'calendar', title: t('ws.plan')}, {value: 'history', label: t('ws.history'), icon: 'hourglass', title: t('ws.history')}]} />;
  const library = state.mode === 'bible' || state.mode === 'songs';

  // Pasek podzielony jak kolumny (uwaga właściciela 2026-12-18): części paska mają szerokości kolumn pod nimi, rozdzielniki
  // przechodzą przez pasek. Każda część osobno: gdy pełne napisy się nie mieszczą, same ikony z podpowiedziami.
  // Naturalne szerokości (z napisami i z samymi ikonami) mierzymy w trybie pomiaru, zanim przeglądarka narysuje pasek.
  const bar = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState({l: false, c: false, r: false});
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      const parts = [...el.querySelectorAll<HTMLElement>(':scope > .ws-bar-part')];
      const was = parts.map(p => p.hasAttribute('data-compact'));
      el.setAttribute('data-measure', '');
      const natural = parts.map(p => { p.removeAttribute('data-compact'); return p.offsetWidth; });
      const icons = parts.map(p => { p.setAttribute('data-compact', ''); return p.offsetWidth; });
      el.removeAttribute('data-measure');
      parts.forEach((p, i) => (was[i] ? p.setAttribute('data-compact', '') : p.removeAttribute('data-compact')));
      // Wysokość paska dla zasłonki pod paskiem i wysokości kolumn.
      document.documentElement.style.setProperty('--app-bar-h', el.offsetHeight + 'px');
      const fits = parts.map((p, i) => natural[i]! <= p.clientWidth + 1);
      setCompact({l: !fits[0], c: !fits[1], r: !fits[2]});
      setMins(m => (m.l === icons[0] && m.c === icons[1] && m.r === icons[2] ? m : {l: icons[0] ?? 0, c: icons[1] ?? 0, r: icons[2] ?? 0}));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [lang, library, screen, gallery, inline, leftW, rightW, info]);

  if (gallery) {
    return <>
      <header className="topbar app-topbar"><Brand /><span className="topbar-spacer" /><a className="btn sm" href="#/" data-testid="gallery-link">{t('gallery.back')}</a></header>
      <Gallery />
    </>;
  }

  // Jedne wartości dla paska i kolumn: rozdzielnik w pasku i pod nim to ta sama linia (da się chwycić w obu miejscach).
  const cols = {'--ws-left': inline ? leftW + 'px' : 'max-content', '--ws-right': rightW + 'px'} as CSSProperties;
  const splitLeft = (id: string) => <Splitter value={leftW} onChange={setLeftW} initial={LEFT.initial} min={minL} max={maxL} label={t('ws.resize.left')} testId={id} />;
  const splitRight = (id: string) => <Splitter value={rightW} onChange={setRightW} initial={RIGHT.initial} min={minR} max={maxR} side="after" label={t('ws.resize.right')} testId={id} />;

  const leftPanel = (
    <div key={state.left} className="ws-panel ws-swap" data-testid="ws-left">
      <EmptyState>{t(state.left === 'plan' ? 'ws.plan.empty' : 'ws.history.empty')}</EmptyState>
    </div>
  );

  return (
    <>
      <header ref={bar} className="topbar app-topbar ws-bar" data-testid="app-topbar" style={cols}>
        {/* Zasada paska (uwaga właściciela 2026-12-18): w każdej części po lewej to, co dotyczy kolumny pod nią, po prawej reszta. */}
        <div className="ws-bar-part ws-bar-left" data-compact={compact.l || undefined}>
          {/* Przy przypiętej kolumnie: Plan/Historia. W trybie zasłonki: wysuń/schowaj (X przy wysuniętej), Plan/Historia w zasłonce. */}
          {inline ? leftTabs : (
            <button type="button" className={'btn sm' + (drawer ? ' gold' : '')} onClick={() => setDrawer(d => !d)} aria-expanded={drawer} data-testid="left-toggle"
              title={t(drawer ? 'ws.left.close' : 'ws.left.open')} aria-label={t(drawer ? 'ws.left.close' : 'ws.left.open')}>
              <Icon key={drawer ? 'x' : 'o'} className="ico-swap" name={drawer ? 'close' : 'sidebar-open'} /></button>
          )}
          <span className="ws-bar-spacer" />
          {/* Jeden przycisk trybu w tym samym miejscu: kolumna przypięta (wciśnięty) albo zasłonka. Wąskie okno: zawsze zasłonka. */}
          {wide && <button type="button" className={'btn sm' + (inline ? ' gold' : '')} onClick={inline ? unpin : pin} aria-pressed={inline} data-testid="left-mode"
            title={t(inline ? 'ws.left.unpin' : 'ws.left.pin')} aria-label={t(inline ? 'ws.left.unpin' : 'ws.left.pin')}>
            <Icon key={inline ? 'p' : 'u'} className="ico-swap" name={inline ? 'sidebar-close' : 'pin'} /></button>}
        </div>
        {inline ? splitLeft('split-left-bar') : <span className="ws-bar-line" aria-hidden="true" />}
        <div className="ws-bar-part ws-bar-center" data-compact={compact.c || undefined}>
          <ToggleGroup size="sm" value={state.mode} onChange={v => { set({mode: v as Mode}); setScreen('work'); }} testId="modes"
            options={MODES.map(m => ({value: m, label: t(`ws.mode.${m}` as MessageKey), icon: MODE_ICON[m], title: t(`ws.mode.${m}` as MessageKey)}))} />
          <span className="ws-bar-spacer" />
          {library && <button type="button" className={'btn sm' + (screen === 'library' ? ' gold' : '')} onClick={() => setScreen(screen === 'library' ? 'work' : 'library')} data-testid="library-open" title={t('ws.library')} aria-label={t('ws.library')}><Icon name="folder-open" /><span>{t('ws.library')}</span></button>}
        </div>
        {splitRight('split-right-bar')}
        <div className="ws-bar-part ws-bar-right" data-compact={compact.r || undefined}>
          <button type="button" className={'btn sm' + (screen === 'views' ? ' gold' : '')} onClick={() => setScreen(screen === 'views' ? 'work' : 'views')} data-testid="views-open" title={t('ws.views')} aria-label={t('ws.views')}><Icon name="display" /><span>{t('ws.views')}</span></button>
          <span className="ws-bar-spacer" />
          {/* Kanał tylko w desktopie (w przeglądarce znaczek był zbędny). „Pobierz” osobną grupą, potem kontakt, dokumenty i ustawienia w rogu. */}
          {bridge && <span className="badge" data-testid="channel">{channel}</span>}
          {!bridge && <span className="ws-bar-group"><DownloadMenu /></span>}
          <span className="ws-bar-group">
            {/* Kontakt w widocznym miejscu (uwaga właściciela 2026-12-18), tylko tutaj. */}
            <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('contact', lang) : setContact(true))} data-testid="contact-link" title={t('contact.open')} aria-label={t('contact.open')}><Icon name="envelope" /></button>
            <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('manual', lang) : setDoc('manual'))} data-testid="manual-open" title={t('nav.page.manual')} aria-label={t('nav.page.manual')}><Icon name="help" /></button>
            <button type="button" className="btn sm" onClick={() => (bridge ? void bridge.openWindow('settings', lang) : setSettings(true))} data-testid="settings-open" title={t('app.settings')} aria-label={t('app.settings')}><Icon name="settings" /></button>
          </span>
        </div>
      </header>

      {screen !== 'work' ? (
        <FullScreen title={t(screen === 'library' ? 'ws.library' : 'ws.views')} onBack={() => setScreen('work')} testId={`ws-${screen}`}>
          <EmptyState>{t(screen === 'library' ? (state.mode === 'bible' ? 'ws.library.bible' : 'ws.library.songs') : 'ws.views.empty')}</EmptyState>
        </FullScreen>
      ) : (
        <main className={'ws-grid' + (inline ? '' : ' ws-grid--no-left')} data-testid="ws-work" style={cols}>
          {inline && <>{leftPanel}{splitLeft('split-left')}</>}
          <section key={state.mode} className="ws-panel ws-center ws-swap" data-testid="ws-center">
            <h1 className="app-title">{t(`ws.mode.${state.mode}` as MessageKey)}</h1>
            <p className={online ? 'callout callout--ok' : 'callout callout--warn'} data-testid="network">{t(online ? 'status.online' : 'status.offline')}</p>
            <EmptyState>{t('ws.mode.empty')}</EmptyState>
          </section>
          {splitRight('split-right')}
          <aside className="ws-panel ws-right" data-testid="displays" aria-labelledby="displays-title">
            <h2 id="displays-title" className="section-title">{t('ws.outputs')}</h2>
            {/* ADR-016: karty włączonych wyjść, cztery mieszczą się w kolumnie, dalsze przewijaniem. Do czasu runtime prezentacji
                dane testowe tylko na stagingu i lokalnie; produkcja pokazuje pusty stan. */}
            {outputs.length ? (
              <div className="output-list" data-testid="output-list">{outputs.map(o => <OutputCard key={o.id} output={o} />)}</div>
            ) : <EmptyState>{t('ws.outputs.none')}</EmptyState>}
            {bridge && (displays || info) && <p className="hint app-version" data-testid="version">
              {displays && t('displays.count', {count: displays.length})}{displays && info && ' · '}{info && `v${info.version} · ${info.platform}`}
            </p>}
          </aside>
        </main>
      )}

      {!inline && <Drawer open={drawer} onClose={() => setDrawer(false)} side="left" below label={t(state.left === 'plan' ? 'ws.plan' : 'ws.history')}>
        <div className="ws-drawer-head" data-testid="drawer-head">
          {leftTabs}
        </div>
        {leftPanel}
      </Drawer>}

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
      {bridge && <DesktopAccount />}
      {!bridge && <div className="cluster">
        <a className="btn sm" href={nav.link('account')} data-testid="account-link"><Icon name="person" /><span>{t('account.title')}</span></a>
        <a className="btn sm" href="#/ui" onClick={onClose} data-testid="gallery-open"><Icon name="categories" /><span>{t('gallery.open')}</span></a>
      </div>}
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
  const title = kind === 'manual' ? t('doc.switch') : kind === 'contact' ? t('contact.title') : kind === 'login' ? t('auth.login.title') : t('app.settings');
  useEffect(() => { document.title = `${title} · VerseOn`; }, [title]);
  return (
    <>
      <header className="topbar app-topbar" data-testid="tool-window-bar"><span className="topbar-title">{title}</span></header>
      <main className="wrap ws-full tool-window" data-testid={`tool-window-${kind}`}>
        {kind === 'manual' ? <DocWindowBody doc="manual" chapter={PAGES.app.manual} />
          : kind === 'contact' ? <ContactDialog open inline onClose={() => window.close()} />
          : kind === 'login' ? <DesktopLoginWindow />
          : <SettingsBody onClose={() => window.close()} />}
      </main>
    </>
  );
}
