// Jedna mapa stron strony i aplikacji web, jak nav-map poprzedniego projektu: adres z tagiem języka (/pl/, /en/, /uk/),
// dokąd prowadzi „Wstecz” (parent), skąd wolno wrócić przez ?ret= (from) i mapa dawnych adresów (REDIRECTS).
// Używają jej Worker strony (przekierowania i 404) i interfejs (linki, powroty). Bez zależności od DOM.
// ?ret= niesie pełny adres bieżącej strony bez tagu języka (razem z jego własnym ret), więc łańcuch powrotów
// odtwarza się krok po kroku. Każdy poziom jest sprawdzany z listą from. Obcy, zepsuty albo za długi ret oznacza parent.

export const SITE_LANGS = ['pl', 'en', 'uk'] as const;
export type SiteLang = (typeof SITE_LANGS)[number];

export type PageId = 'home' | 'app' | 'login' | 'loginConfirm' | 'loginReset' | 'account' | 'manual' | 'privacy' | 'terms' | 'connect' | 'desktopCaptcha';
export interface PageSpec {
  /** Adres bez tagu języka, zawsze z końcowym „/”. */
  path: string;
  /** Dokąd „Wstecz” bez poprawnego ?ret= (null: brak). */
  parent: PageId | null;
  /** Strony, na które wolno wrócić przez ?ret=. */
  from: PageId[];
  /** Strona wymaga zalogowania w przeglądarce (aplikacja desktopowa ma własne zasady). */
  auth?: boolean;
  /** Rozdział instrukcji dla tego miejsca: „?” otwiera go od razu (jak manualHref w poprzednim projekcie). Brak: pierwszy rozdział. */
  manual?: string;
}

export const PAGES: Record<PageId, PageSpec> = {
  home: {path: '/', parent: null, from: []},
  app: {path: '/app/', parent: 'home', from: [], auth: true},
  login: {path: '/login/', parent: 'home', from: ['home', 'manual', 'privacy', 'terms'], manual: 'account'},
  // Jednorazowe linki z maili: nie są celem powrotu.
  loginConfirm: {path: '/login/confirm/', parent: null, from: [], manual: 'account'},
  loginReset: {path: '/login/reset/', parent: null, from: [], manual: 'account'},
  account: {path: '/account/', parent: 'app', from: ['app', 'home', 'manual', 'privacy'], manual: 'account'},
  manual: {path: '/manual/', parent: 'home', from: ['home', 'app', 'account', 'login', 'privacy', 'terms', 'connect']},
  privacy: {path: '/privacy/', parent: 'home', from: ['home', 'app', 'account', 'login', 'manual', 'terms', 'connect']},
  terms: {path: '/terms/', parent: 'home', from: ['home', 'app', 'account', 'login', 'manual', 'privacy', 'connect']},
  // Podłączanie ekranów i pilotów kodem albo linkiem (ADR-017): bez konta, działa także na telefonie.
  connect: {path: '/connect/', parent: 'home', from: ['home', 'manual', 'privacy', 'terms'], manual: 'connect'},
  // Sam widżet CAPTCHA dla okna logowania aplikacji desktopowej (ADR-018): bez paska i stopki, nie jest celem powrotu.
  desktopCaptcha: {path: '/desktop-captcha/', parent: null, from: []},
};

/** Dawne i skrócone adresy (bez tagu języka) → strona. Zostają na stałe, żeby stare linki działały. */
export const REDIRECTS: Record<string, PageId> = {
  '/index.html': 'home',
  '/logowanie/': 'login',
  '/konto/': 'account',
  '/ustawienia/': 'account',
  '/aplikacja/': 'app',
  '/instrukcja/': 'manual',
  '/pomoc/': 'manual',
  '/help/': 'manual',
  '/polityka-prywatnosci/': 'privacy',
  '/prywatnosc/': 'privacy',
  '/privacy-policy/': 'privacy',
  '/regulamin/': 'terms',
  '/warunki/': 'terms',
  '/podlacz/': 'connect',
  '/pilot/': 'connect',
};

export const MAX_RET_DEPTH = 4;
const ORIGIN = 'https://nav.invalid';

export const isSiteLang = (v: string | null | undefined): v is SiteLang => SITE_LANGS.includes(v as SiteLang);

/** Język z nagłówka Accept-Language (pierwszy obsługiwany według wagi), inaczej polski. */
export function langFromAccept(header: string | null | undefined): SiteLang {
  const items = String(header || '').split(',').map((part, i) => {
    const [tag = '', ...params] = part.trim().toLowerCase().split(';');
    const q = Number(params.find(p => p.trim().startsWith('q='))?.split('=')[1] ?? 1);
    return {tag, q: Number.isFinite(q) ? q : 0, i};
  }).filter(x => x.tag && x.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  for (const {tag} of items) {
    const base = tag.split('-')[0];
    if (base === 'ua') return 'uk';
    if (isSiteLang(base)) return base;
  }
  return 'pl';
}

const withSlash = (p: string) => (p.endsWith('/') ? p : p + '/');

/** Strona dla adresu bez tagu języka (z końcowym „/” albo bez). */
export function pageForPath(path: string): PageId | null {
  const p = withSlash(path);
  return (Object.keys(PAGES) as PageId[]).find(id => PAGES[id].path === p) ?? null;
}

/** Rozbiór ścieżki: tag języka i reszta (bez tagu, od „/”). */
export function splitLang(pathname: string): {lang: SiteLang | null; rest: string} {
  const m = /^\/(pl|en|uk)(\/.*)?$/.exec(pathname);
  return m ? {lang: m[1] as SiteLang, rest: m[2] || '/'} : {lang: null, rest: pathname};
}

/** Adres strony w danym języku: /en/login/. */
export const pagePath = (page: PageId, lang: SiteLang) => `/${lang}${PAGES[page].path}`;

function parseInternal(raw: string | null | undefined): URL | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  // eslint-disable-next-line no-control-regex -- znaki sterujące w adresie powrotu są odrzucane
  if (!s.startsWith('/') || s.startsWith('//') || s.startsWith('/\\') || /[\u0000-\u001f]/.test(s)) return null;
  try {
    const u = new URL(s, ORIGIN);
    return u.origin === ORIGIN ? u : null;
  } catch {
    return null;
  }
}
const rel = (u: URL) => u.pathname + u.search + u.hash;
const allowedFrom = (target: PageId, source: PageId) => PAGES[target].from.includes(source);

/** Adres bieżącej strony bez tagu języka (do ?ret=), z łańcuchem przyciętym do poprawnych poziomów. */
function sanitize(u: URL, owner: PageId, budget: number) {
  const raw = u.searchParams.get('ret');
  if (raw == null) return;
  const inner = budget > 0 ? parseInternal(raw) : null;
  const id = inner ? pageForPath(inner.pathname) : null;
  if (!inner || !id || !allowedFrom(owner, id)) { u.searchParams.delete('ret'); return; }
  sanitize(inner, id, budget - 1);
  u.searchParams.set('ret', rel(inner));
}

export interface NavContext {
  /** Bieżący adres (pathname + search + hash), z tagiem języka albo bez. */
  href: string;
  lang: SiteLang;
}

/** Adres strony z parametrami; ret = bieżący adres, gdy bieżąca strona jest na liście from celu. */
export function linkTo(page: PageId, params: Record<string, string | null | undefined> = {}, ctx: NavContext): string {
  const u = new URL(pagePath(page, ctx.lang), ORIGIN);
  for (const [k, v] of Object.entries(params)) if (v != null && k !== 'hash') u.searchParams.set(k, v);
  if (params.hash) u.hash = params.hash.startsWith('#') ? params.hash : '#' + params.hash;
  const cur = parseInternal(ctx.href);
  if (cur) {
    cur.pathname = splitLang(cur.pathname).rest;
    const id = pageForPath(cur.pathname);
    if (id && allowedFrom(page, id)) {
      cur.searchParams.delete('lang');
      cur.hash = '';
      sanitize(cur, id, MAX_RET_DEPTH - 1);
      u.searchParams.set('ret', rel(cur));
    }
  }
  return rel(u);
}

/** Cel „Wstecz” strony: poziom z ?ret= dozwolony przez from, inaczej parent (null: brak). */
function resolveRet(owner: PageId, raw: string | null): {page: PageId; url: URL} | null {
  let first: {page: PageId; url: URL} | null = null;
  for (let depth = 1; raw != null; depth++) {
    if (depth > MAX_RET_DEPTH) return null;
    const u = parseInternal(raw);
    const id = u ? pageForPath(u.pathname) : null;
    if (!u || !id || !allowedFrom(owner, id)) return null;
    if (!first) first = {page: id, url: u};
    raw = u.searchParams.get('ret');
    owner = id;
  }
  return first;
}

/** Cel „Wstecz” strony: poziom z ?ret= dozwolony przez from (cały łańcuch), inaczej parent (null: brak). */
export function backTarget(page: PageId, ctx: NavContext): {page: PageId; href: string} | null {
  const first = resolveRet(page, parseInternal(ctx.href)?.searchParams.get('ret') ?? null);
  if (first) {
    first.url.pathname = `/${ctx.lang}${first.url.pathname}`;
    return {page: first.page, href: rel(first.url)};
  }
  const parent = PAGES[page].parent;
  return parent ? {page: parent, href: pagePath(parent, ctx.lang)} : null;
}

/** Bezpieczny cel po zalogowaniu (?next= bez tagu języka albo z nim), domyślnie aplikacja. */
export function nextTarget(raw: string | null | undefined, lang: SiteLang): string {
  const u = parseInternal(raw);
  if (!u) return pagePath('app', lang);
  const {rest} = splitLang(u.pathname);
  if (!pageForPath(rest)) return pagePath('app', lang);
  u.pathname = `/${lang}${withSlash(rest)}`;
  return rel(u);
}

export type Route =
  | {kind: 'redirect'; status: 301 | 302; location: string}
  | {kind: 'page'; page: PageId; lang: SiteLang}
  | {kind: 'asset'}
  | {kind: 'notFound'; lang: SiteLang};

/**
 * Decyzja Workera strony dla adresu:
 * - pliki (ścieżka z rozszerzeniem, /assets/) idą do plików statycznych;
 * - strona z tagiem języka: 200, bez końcowego „/” przekierowanie 301;
 * - strona albo dawny adres bez tagu: 302 na adres z tagiem z ?lang= albo Accept-Language (reszta parametrów zostaje);
 * - wszystko inne: 404 w języku tagu albo przeglądarki (adres zostaje w pasku).
 */
export function route(url: URL, acceptLanguage?: string | null): Route {
  const {pathname} = url;
  if (pathname.startsWith('/assets/') || (/\.[a-z0-9]+$/i.test(pathname) && pathname !== '/index.html')) return {kind: 'asset'};
  const {lang, rest} = splitLang(pathname);
  if (lang) {
    if (pathname === `/${lang}`) return {kind: 'redirect', status: 301, location: `/${lang}/` + url.search};
    const page = pageForPath(rest);
    if (page && !rest.endsWith('/')) return {kind: 'redirect', status: 301, location: `/${lang}${rest}/` + url.search};
    if (page) return {kind: 'page', page, lang};
    const alias = REDIRECTS[withSlash(rest)];
    if (alias) return {kind: 'redirect', status: 301, location: pagePath(alias, lang) + url.search};
    return {kind: 'notFound', lang};
  }
  const target = pageForPath(pathname) ?? REDIRECTS[pathname] ?? REDIRECTS[withSlash(pathname)];
  const chosen = isSiteLang(url.searchParams.get('lang')) ? url.searchParams.get('lang') as SiteLang : langFromAccept(acceptLanguage);
  if (!target) return {kind: 'notFound', lang: chosen};
  const q = new URLSearchParams(url.search);
  q.delete('lang');
  const search = q.toString();
  return {kind: 'redirect', status: 302, location: pagePath(target, chosen) + (search ? '?' + search : '') + url.hash};
}
