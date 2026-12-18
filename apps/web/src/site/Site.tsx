/* global window, navigator, document */
// Strony publiczne (ADR-014): strona główna (tylko bez logowania), instrukcja, polityka, regulamin i 404; „Podłącz” (ADR-017) w connect/.
// Pasek górny z instrukcją, ikonami języka i motywu i „Zaloguj się” na końcu; w stopce tylko kontakt. Polityka i regulamin
// są w przeglądarce dokumentów (przełącznik nad spisem). W aplikacji
// dokumenty otwierają się w oknie (AppDocDialog), a „Pobierz” daje aplikację web albo wersję dla systemu (DownloadMenu).
import {useEffect, useState, type ReactNode} from 'react';
import {PAGES, type PageId} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Brand, DocLayout, Icon, LangSwitcher, Menu, Modal, ThemeSwitcher, ToggleGroup, useI18n} from '@verseon/shared-ui';
import {storedSession} from '../account/api';
import {ContactDialog} from '../support/ContactDialog';
import {useNav} from './nav';
import {navigate, useLocationHref} from './router';

/** Stopka stron, które nie są aplikacją: strona główna, logowanie, instrukcja, polityka, 404. */
export function SiteFooter() {
  const {t} = useI18n();
  const [contact, setContact] = useState(false);
  return (
    <footer className="footer wrap site-footer" data-testid="site-footer">
      <span>{t('site.footer')}</span>
      {/* W stopce tylko kontakt (uwaga właściciela 2026-12-18); polityka i regulamin są w przeglądarce dokumentów. */}
      <a className="link" href="#kontakt" role="button" onClick={e => { e.preventDefault(); setContact(true); }} data-testid="contact-link">{t('contact.open')}</a>
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </footer>
  );
}

export function SiteShell({page, children}: {page: PageId | null; children: ReactNode}) {
  const {t} = useI18n();
  const nav = useNav();
  // „Wstecz” obok znaku jak w poprzednim projekcie: powrót na stronę, z której przyszedł użytkownik (ret).
  const back = page && page !== 'home' ? nav.back(page) : null;
  return (
    <>
      <header className="topbar" data-testid="site-topbar">
        <a href={nav.path('home')} aria-label={t('nav.page.home')}><Brand /></a>
        {back && <a className="btn sm" href={back.href} aria-label={t(`nav.page.${back.page}` as MessageKey)} data-testid="back"><Icon name="arrow-left" /><span className="btn-label">{t(`nav.page.${back.page}` as MessageKey)}</span></a>}
        <span className="topbar-spacer" />
        {page !== 'connect' && <a className="btn sm" href={nav.link('connect')} aria-label={t('nav.page.connect')} data-testid="connect-link"><Icon name="qr-code" /><span className="btn-label">{t('nav.connect')}</span></a>}
        {page !== 'manual' && <a className="btn sm" href={nav.link('manual', {ch: page ? PAGES[page].manual : undefined})} aria-label={t('nav.page.manual')} data-testid="manual-link"><Icon name="help" /><span className="btn-label">{t('nav.page.manual')}</span></a>}
        <ThemeSwitcher className="lang-pick" iconOnly />
        <LangSwitcher className="lang-pick" iconOnly />
        {/* „Zaloguj się” najdalej po prawej. */}
        <a className="btn sm gold" href={nav.link('login', {next: '/app/'})} aria-label={t('home.cta.login')} data-testid="login-link"><Icon name="person" /><span className="btn-label">{t('home.cta.login')}</span></a>
      </header>
      {children}
      <SiteFooter />
    </>
  );
}

// ── Pobieranie ─────────────────────────────────────────────────────
export type Os = 'windows' | 'macos' | 'linux';
export const OSES: Os[] = ['windows', 'macos', 'linux'];
const OS_LABEL: Record<Os, string> = {windows: 'Windows', macos: 'macOS', linux: 'Linux'};
export function detectOs(): Os | null {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(ua) && !/iPhone|iPad/i.test(ua)) return 'macos';
  if (/Linux/i.test(ua) && !/Android/i.test(ua)) return 'linux';
  return null;
}
/** Adresy instalatorów pojawią się w dniu pierwszego wydania (§26). Do tego czasu przyciski są nieaktywne. */
const DOWNLOADS: Partial<Record<Os, string>> = {};

/** Przyciski instalatorów dla wszystkich systemów; bieżący system wyróżniony. */
function OsButtons() {
  const {t} = useI18n();
  const os = detectOs();
  return (
    <>
      <div className="cluster" data-testid="os-buttons">
        {OSES.map(o => {
          const href = DOWNLOADS[o];
          const label = <><Icon name="download" /><span>{OS_LABEL[o]}</span>{o === os && <span className="badge badge--muted">{t('home.download.yours')}</span>}</>;
          return href
            ? <a key={o} className={'btn' + (o === os ? ' gold' : '')} href={href}>{label}</a>
            : <button key={o} type="button" className={'btn' + (o === os ? ' gold' : '')} disabled>{label}</button>;
        })}
      </div>
      {!Object.keys(DOWNLOADS).length && <p className="hint">{t('home.download.soon')}</p>}
    </>
  );
}

// Instalacja aplikacji web: przeglądarka zgłasza beforeinstallprompt, gdy strona spełnia warunki (manifest).
type InstallPrompt = Event & {prompt: () => Promise<void>};
let installPrompt: InstallPrompt | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e as InstallPrompt; });
}

/** „Pobierz” na pasku aplikacji web: aplikacja web, wersja dla tego systemu, okno z innymi systemami. */
export function DownloadMenu() {
  const {t} = useI18n();
  const os = detectOs();
  const [dialog, setDialog] = useState<'systems' | 'web' | null>(null);
  const items = [
    {id: 'web', label: t('download.web'), icon: 'display'},
    {id: 'mine', label: os ? t('download.mine', {os: OS_LABEL[os]}) : t('download.systems'), icon: 'download', disabled: !os || !DOWNLOADS[os]},
    {id: 'systems', label: t('download.systems'), icon: 'more'},
  ];
  const select = async (id: string) => {
    if (id === 'web') {
      if (installPrompt) { await installPrompt.prompt(); installPrompt = null; } else setDialog('web');
    } else if (id === 'mine' && os && DOWNLOADS[os]) window.location.assign(DOWNLOADS[os]);
    else setDialog('systems');
  };
  return (
    <>
      <Menu label={t('download.title')} text={t('download.title')} icon="download" items={items} onSelect={id => void select(id)} testId="download-menu" />
      <Modal open={dialog === 'systems'} title={t('download.systems')} onClose={() => setDialog(null)} testId="download-dialog">
        <p className="hint">{t('home.download.text')}</p>
        <OsButtons />
      </Modal>
      <Modal open={dialog === 'web'} title={t('download.web')} text={t('download.webHint')} onClose={() => setDialog(null)} testId="install-dialog" />
    </>
  );
}

// ── Wsparcie („Postaw kawę”) ───────────────────────────────────────
/** Adres profilu wsparcia pojawi się po założeniu profilu (VO-006). Do tego czasu przycisk jest nieaktywny. */
const SUPPORT_URL = '';
/** Przycisk „Postaw kawę”: na stronie głównej (karta „Wesprzyj VerseOn”) i w Ustawieniach aplikacji. */
export function SupportButton() {
  const {t} = useI18n();
  return SUPPORT_URL
    ? <a className="btn" href={SUPPORT_URL} target="_blank" rel="noopener" data-testid="support"><Icon name="coffee" /><span>{t('support.button')}</span></a>
    : <button type="button" className="btn" disabled title={t('support.soon')} data-testid="support"><Icon name="coffee" /><span>{t('support.button')}</span></button>;
}

// ── Strona główna ──────────────────────────────────────────────────
const FEATURES = ['bible', 'songs', 'screens', 'offline'] as const;
const FEATURE_ICON: Record<(typeof FEATURES)[number], string> = {bible: 'bible', songs: 'music', screens: 'display', offline: 'shield'};

/** Strona główna tylko bez logowania: zalogowany trafia od razu do aplikacji. */
export function HomePage() {
  const {t} = useI18n();
  const nav = useNav();
  const signedIn = Boolean(storedSession());
  useEffect(() => { if (signedIn) navigate(nav.path('app'), {replace: true}); }, [signedIn, nav]);
  if (signedIn) return null;
  return (
    <SiteShell page="home">
      <main className="wrap site-main" data-testid="home-page">
        <section className="card site-hero">
          <h1 className="site-title">{t('home.title')}</h1>
          <p className="site-lead">{t('home.lead')}</p>
          <p className="callout callout--info site-status">{t('home.status')}</p>
        </section>
        <section aria-labelledby="features-title" className="site-section">
          <h2 id="features-title" className="section-title">{t('home.features.title')}</h2>
          <div className="site-grid">
            {FEATURES.map(f => (
              <article key={f} className="card site-feature">
                <h3><Icon name={FEATURE_ICON[f]} />{t(`home.f.${f}.title` as MessageKey)}</h3>
                <p className="hint">{t(`home.f.${f}.text` as MessageKey)}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="download" className="site-grid site-section" data-testid="download">
          <article className="card site-feature">
            <h2>{t('home.download.title')}</h2>
            <p className="hint">{t('home.download.text')}</p>
            <OsButtons />
          </article>
          <article className="card site-feature">
            <h2>{t('home.web.title')}</h2>
            <p className="hint">{t('home.web.text')}</p>
          </article>
        </section>
        <section className="card site-feature site-section" data-testid="support-card">
          <h2><Icon name="coffee" />{t('support.title')}</h2>
          <p className="hint">{t('support.text')}</p>
          <div className="cluster"><SupportButton /></div>
        </section>
      </main>
    </SiteShell>
  );
}

// ── Dokumenty: instrukcja, polityka, regulamin ─────────────────────
// Jeden układ jak instrukcja w poprzednim projekcie (DocLayout z shared-ui). W strefie bez logowania to strony
// (rozdział w ?ch=), w aplikacji okna: instrukcja pod „?” na pasku, polityka i regulamin z okna Ustawień.
/** Treść z akapitami (pusta linia) i listami (linie „- ”). Teksty są w @verseon/i18n, bez HTML. */
function Body({text}: {text: string}) {
  return <>{text.split('\n\n').map((block, i) => {
    const lines = block.split('\n');
    const items = lines.filter(l => l.startsWith('- '));
    const lead = lines.filter(l => !l.startsWith('- ')).join(' ');
    const list = items.length ? <ul>{items.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul> : null;
    if (!lead) return <div key={i}>{list}</div>;
    return list ? <div key={i}><p>{lead}</p>{list}</div> : <p key={i}>{lead}</p>;
  })}</>;
}

export type Doc = 'manual' | 'privacy' | 'terms';
export const DOCS: Doc[] = ['manual', 'privacy', 'terms'];
const SECTIONS: Record<Doc, string[]> = {
  terms: ['general', 'services', 'requirements', 'account', 'rules', 'complaints', 'final'],
  privacy: ['general', 'admin', 'data', 'purpose', 'processors', 'retention', 'rights', 'security', 'cookies'],
  manual: ['start', 'account', 'desktop', 'prefs', 'connect', 'contact'],
};
const INTRO: Record<Doc, MessageKey> = {privacy: 'privacy.updated', manual: 'manual.lead', terms: 'terms.updated'};
const firstChapter = (doc: Doc): string => SECTIONS[doc][0] ?? '';
const validChapter = (doc: Doc, ch: string | null | undefined) => (ch && SECTIONS[doc].includes(ch) ? ch : firstChapter(doc));

/** Dokument w układzie instrukcji; rozdział podaje strona (adres) albo okno (stan). */
const DOC_ICON: Record<Doc, string> = {manual: 'help', privacy: 'shield', terms: 'file-doc'};

/** Dokument w układzie instrukcji z przełącznikiem „Instrukcja · Prywatność · Regulamin” nad spisem (jedno miejsce dokumentów). */
export function DocView({doc, chapter, onChapter, onDoc}: {doc: Doc; chapter: string; onChapter: (ch: string) => void; onDoc: (d: Doc) => void}) {
  const {t} = useI18n();
  const chapters = SECTIONS[doc].map(s => ({id: s, title: t(`${doc}.${s}.title` as MessageKey), body: <Body text={t(`${doc}.${s}.body` as MessageKey)} />}));
  const top = <ToggleGroup value={doc} onChange={v => onDoc(v as Doc)} label={t('doc.switch')} testId="doc-switch"
    options={DOCS.map(d => ({value: d, label: t(`doc.tab.${d}`), icon: DOC_ICON[d]}))} />;
  return <DocLayout title={t(`nav.page.${doc}`)} lead={t(INTRO[doc])} chapters={chapters} current={validChapter(doc, chapter)} onSelect={onChapter} top={top} testId={`doc-${doc}`} />;
}

function DocPage({doc}: {doc: Doc}) {
  const {t} = useI18n();
  const nav = useNav();
  const href = useLocationHref();
  const chapter = validChapter(doc, new URL(href).searchParams.get('ch'));
  useEffect(() => { document.title = `${t(`nav.page.${doc}`)} · VerseOn`; }, [doc, t]);
  const select = (ch: string) => {
    const url = new URL(window.location.href);
    if (ch === firstChapter(doc)) url.searchParams.delete('ch'); else url.searchParams.set('ch', ch);
    navigate(url.pathname + url.search, {replace: true});
  };
  // Inny dokument: ta sama strefa stron, ten sam powrót (ret), pierwszy rozdział.
  const openDoc = (d: Doc) => {
    const ret = new URL(window.location.href).searchParams.get('ret');
    navigate(nav.path(d) + (ret ? '?ret=' + encodeURIComponent(ret) : ''));
  };
  return (
    <SiteShell page={doc}>
      <main className="wrap site-main" data-testid={`${doc}-page`}>
        <DocView doc={doc} chapter={chapter} onChapter={select} onDoc={openDoc} />
      </main>
    </SiteShell>
  );
}

export const PrivacyPage = () => <DocPage doc="privacy" />;
export const ManualPage = () => <DocPage doc="manual" />;
export const TermsPage = () => <DocPage doc="terms" />;

/** Treść okna dokumentu: wspólna dla Modal aplikacji web i natywnego okna desktopu. */
export function DocWindowBody({doc: initial, chapter}: {doc: Doc; chapter?: string}) {
  const [doc, setDoc] = useState<Doc>(initial);
  const [ch, setCh] = useState(() => validChapter(initial, chapter));
  useEffect(() => { setDoc(initial); setCh(validChapter(initial, chapter)); }, [initial, chapter]);
  return <DocView doc={doc} chapter={ch} onChapter={setCh} onDoc={d => { setDoc(d); setCh(firstChapter(d)); }} />;
}

/** W aplikacji web dokument w oknie Modal z X (ADR-014). W desktopie ta sama treść w natywnym oknie (workspace/ToolWindow). */
export function AppDocDialog({doc, chapter, onClose}: {doc: Doc | null; chapter?: string; onClose: () => void}) {
  const {t} = useI18n();
  return (
    <Modal open={doc !== null} title={t('doc.switch')} onClose={onClose} size="doc" testId="doc-dialog">
      {doc && <DocWindowBody doc={doc} chapter={chapter} />}
    </Modal>
  );
}

/** 404: adres zostaje w pasku, Worker odpowiada kodem 404 (jak w poprzednim projekcie). */
export function NotFoundPage() {
  const {t} = useI18n();
  const nav = useNav();
  useEffect(() => { document.title = `${t('notFound.title')} · VerseOn`; }, [t]);
  return (
    <SiteShell page={null}>
      <main className="block-main" data-testid="not-found">
        <section className="block-card" role="status">
          <div className="block-card-top">
            <h1 className="block-title">{t('notFound.title')}</h1>
            <p className="block-text">{t('notFound.text')}</p>
            <div className="cluster cluster--center">
              <a className="btn gold" href={nav.path('home')} data-testid="not-found-home"><Icon name="home" /><span>{t('nav.page.home')}</span></a>
              <a className="btn" href={nav.path('manual')}>{t('nav.page.manual')}</a>
            </div>
          </div>
        </section>
      </main>
    </SiteShell>
  );
}

/** Aplikacja w przeglądarce wymaga zalogowania: bez sesji logowanie z powrotem do aplikacji. */
export function useAppGuard(enabled: boolean): boolean {
  const nav = useNav();
  const ok = !enabled || Boolean(storedSession());
  useEffect(() => { if (!ok) navigate(nav.path('login') + '?next=' + encodeURIComponent('/app/'), {replace: true}); }, [ok, nav]);
  return ok;
}
