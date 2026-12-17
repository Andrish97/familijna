/* global window, navigator, document */
// Strony publiczne (ADR-014): strona główna (tylko bez logowania), instrukcja, polityka prywatności i 404.
// Pasek górny z ikonami języka i motywu, stopka jak w poprzednim projekcie. W aplikacji instrukcja i polityka
// otwierają się w oknie (AppDocDialog), a „Pobierz” daje aplikację web albo wersję dla systemu (DownloadMenu).
import {useEffect, useState, type ReactNode} from 'react';
import type {PageId} from '@verseon/core';
import type {MessageKey} from '@verseon/i18n';
import {Brand, Icon, LangSwitcher, Menu, Modal, ThemeSwitcher, useI18n} from '@verseon/shared-ui';
import {storedSession} from '../account/api';
import {ContactDialog} from '../support/ContactDialog';
import {useNav} from './nav';
import {navigate} from './router';

/** Stopka stron, które nie są aplikacją: strona główna, logowanie, instrukcja, polityka, 404. */
export function SiteFooter() {
  const {t} = useI18n();
  const nav = useNav();
  const [contact, setContact] = useState(false);
  return (
    <footer className="footer wrap site-footer" data-testid="site-footer">
      <span>{t('site.footer')}</span>
      <span className="cluster">
        <a className="link" href={nav.link('manual')}>{t('nav.page.manual')}</a>
        <a className="link" href={nav.link('privacy')} data-testid="privacy-link">{t('nav.page.privacy')}</a>
        <a className="link" href={nav.link('terms')} data-testid="terms-link">{t('nav.page.terms')}</a>
        <a className="link" href="#kontakt" role="button" onClick={e => { e.preventDefault(); setContact(true); }} data-testid="contact-link">{t('contact.open')}</a>
      </span>
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </footer>
  );
}

function SiteShell({page, children}: {page: PageId | null; children: ReactNode}) {
  const {t} = useI18n();
  const nav = useNav();
  return (
    <>
      <header className="topbar" data-testid="site-topbar">
        <a href={nav.path('home')} aria-label={t('nav.page.home')}><Brand /></a>
        <span className="topbar-spacer" />
        {page !== 'manual' && <a className="btn sm" href={nav.link('manual')} data-testid="manual-link">{t('nav.page.manual')}</a>}
        <a className="btn sm gold" href={nav.link('login', {next: '/app/'})} data-testid="login-link">{t('home.cta.login')}</a>
        <ThemeSwitcher className="lang-pick" iconOnly />
        <LangSwitcher className="lang-pick" iconOnly />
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
          const label = <><Icon name="download" />{OS_LABEL[o]}{o === os && <span className="badge badge--muted">{t('home.download.yours')}</span>}</>;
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

// ── Strona główna ──────────────────────────────────────────────────
const FEATURES = ['bible', 'songs', 'screens', 'offline'] as const;
const FEATURE_ICON: Record<(typeof FEATURES)[number], string> = {bible: 'file-doc', songs: 'text', screens: 'display', offline: 'shield'};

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
          <div className="cluster">
            <a className="btn gold" href={nav.link('login', {next: '/app/'})} data-testid="hero-login"><Icon name="person" />{t('home.cta.login')}</a>
            <a className="btn" href="#download"><Icon name="download" />{t('home.cta.download')}</a>
          </div>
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
            <div className="cluster"><a className="btn" href={nav.link('login', {next: '/app/'})}>{t('home.cta.login')}</a></div>
          </article>
        </section>
      </main>
    </SiteShell>
  );
}

// ── Dokumenty: instrukcja i polityka ───────────────────────────────
/** Treść z akapitami (pusta linia) i listami (linie „- ”). Teksty są w @verseon/i18n, bez HTML. */
function Body({text}: {text: string}) {
  return <>{text.split('\n\n').map((block, i) => {
    const lines = block.split('\n');
    const items = lines.filter(l => l.startsWith('- '));
    const lead = lines.filter(l => !l.startsWith('- ')).join(' ');
    const list = items.length ? <ul className="site-list">{items.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul> : null;
    if (!lead) return <div key={i}>{list}</div>;
    return list ? <div key={i}><p>{lead}</p>{list}</div> : <p key={i}>{lead}</p>;
  })}</>;
}

export type Doc = 'manual' | 'privacy' | 'terms';
const SECTIONS: Record<Doc, string[]> = {
  terms: ['general', 'services', 'requirements', 'account', 'rules', 'complaints', 'final'],
  privacy: ['general', 'admin', 'data', 'purpose', 'processors', 'retention', 'rights', 'security', 'cookies'],
  manual: ['start', 'account', 'desktop', 'prefs', 'contact'],
};
const INTRO: Record<Doc, MessageKey> = {privacy: 'privacy.updated', manual: 'manual.lead', terms: 'terms.updated'};

function DocContent({doc, heading = true}: {doc: Doc; heading?: boolean}) {
  const {t} = useI18n();
  const sections = SECTIONS[doc];
  return (
    <>
      {heading && <h1 className="site-title">{t(`nav.page.${doc}`)}</h1>}
      <p className="hint">{t(INTRO[doc])}</p>
      <nav aria-label={t('doc.toc')} className="site-toc">
        <h2 className="section-title">{t('doc.toc')}</h2>
        <ol>{sections.map(s => <li key={s}><a className="link" href={`#${doc}-${s}`}>{t(`${doc}.${s}.title` as MessageKey).replace(/^\d+\.\s*/, '')}</a></li>)}</ol>
      </nav>
      {sections.map(s => (
        <section key={s} id={`${doc}-${s}`} className="site-doc-section">
          <h2>{t(`${doc}.${s}.title` as MessageKey)}</h2>
          <Body text={t(`${doc}.${s}.body` as MessageKey)} />
        </section>
      ))}
    </>
  );
}

function DocPage({doc}: {doc: Doc}) {
  const {t} = useI18n();
  const nav = useNav();
  const back = nav.back(doc);
  useEffect(() => { document.title = `${t(`nav.page.${doc}`)} · VerseOn`; }, [doc, t]);
  return (
    <SiteShell page={doc}>
      <main className="wrap site-main site-doc" data-testid={`${doc}-page`}>
        {back && <a className="btn sm site-back" href={back.href} data-testid="back"><Icon name="arrow-left" />{t(`nav.page.${back.page}` as MessageKey)}</a>}
        <article className="card"><DocContent doc={doc} /></article>
      </main>
    </SiteShell>
  );
}

export const PrivacyPage = () => <DocPage doc="privacy" />;
export const ManualPage = () => <DocPage doc="manual" />;
export const TermsPage = () => <DocPage doc="terms" />;

/** Treść okna instrukcji: na górze przejście do polityki i regulaminu, z nich powrót do instrukcji. Wspólna dla Modal i okna desktopu. */
export function DocWindowBody({doc, onOpen}: {doc: Doc; onOpen: (d: Doc) => void}) {
  const {t} = useI18n();
  const [fromManual, setFromManual] = useState(false);
  const go = (d: Doc) => { setFromManual(doc === 'manual'); onOpen(d); };
  return (
    <div className="site-doc">
      <div className="cluster" data-testid="doc-nav">
        {doc === 'manual'
          ? <>
              <button type="button" className="btn sm" onClick={() => go('privacy')}><Icon name="shield" />{t('nav.page.privacy')}</button>
              <button type="button" className="btn sm" onClick={() => go('terms')}><Icon name="file-doc" />{t('nav.page.terms')}</button>
            </>
          : fromManual && <button type="button" className="btn sm" onClick={() => { setFromManual(false); onOpen('manual'); }} data-testid="doc-back"><Icon name="arrow-left" />{t('nav.page.manual')}</button>}
      </div>
      <DocContent doc={doc} heading={false} />
    </div>
  );
}

/** W aplikacji web instrukcja w oknie Modal z X (ADR-014). W desktopie ta sama treść w natywnym oknie (workspace/ToolWindow). */
export function AppDocDialog({doc, onClose, onOpen}: {doc: Doc | null; onClose: () => void; onOpen: (d: Doc) => void}) {
  const {t} = useI18n();
  return (
    <Modal open={doc !== null} title={doc ? t(`nav.page.${doc}`) : ''} onClose={onClose} className="site-doc-modal" testId="doc-dialog">
      {doc && <DocWindowBody doc={doc} onOpen={onOpen} />}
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
              <a className="btn gold" href={nav.path('home')} data-testid="not-found-home"><Icon name="home" />{t('nav.page.home')}</a>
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
