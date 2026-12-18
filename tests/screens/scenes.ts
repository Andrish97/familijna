/**
 * Mapa scen do zrzutów: scena → adres → pliki źródłowe.
 * --changed wybiera sceny, których źródła zmieniły się względem gałęzi bazowej.
 * Nowy widok lub okno = nowa scena. Dane wyłącznie syntetyczne.
 */
export interface Scene {
  id: string;
  path: string;
  sources: string[];
  /** Aplikacja w przeglądarce wymaga sesji: syntetyczna sesja w pamięci przeglądarki. */
  session?: boolean;
  /** Przed wejściem na stronę, np. atrapa funkcji serwera. */
  before?: (page: import('@playwright/test').Page) => Promise<void>;
  /** Kroki przed zrzutem, np. otwarcie okna. */
  prepare?: (page: import('@playwright/test').Page) => Promise<void>;
}

export const LANGS = ['pl', 'en', 'uk'] as const;

export const DEVICES = {
  desktop: {viewport: {width: 1400, height: 900}, deviceScaleFactor: 1},
  phone: {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
} as const;

/** Atrapa funkcji `/connect/resolve` (kody pokazowe stagingu: 111111 ekran, 222222 pilot). */
const connectApi = async (page: import('@playwright/test').Page) => { await page.route(url => url.pathname === '/functions/v1/connect/resolve', route => {
  const {code} = route.request().postDataJSON() as {code: string};
  const hit = code === '111111' ? {ok: true, type: 'output', label: 'Demo · Wyjście 1', owner: 'demo', key: 'demo'} : null;
  const error = code === '999999' ? 'captcha_required' : 'not_found';
  return route.fulfill({status: hit ? 200 : 404, contentType: 'application/json', body: JSON.stringify(hit ?? {ok: false, error}),
    headers: {'Access-Control-Allow-Origin': route.request().headers().origin ?? '*', 'Access-Control-Allow-Credentials': 'true'}});
}); };

export const SCENES: Scene[] = [
  {id: 'home', path: '/', sources: ['apps/web/src/site/', 'apps/web/src/app.css', 'packages/core/src/nav.ts', 'packages/shared-styles/', 'packages/i18n/']},
  {id: 'manual', path: '/manual/', sources: ['apps/web/src/site/', 'apps/web/src/app.css', 'packages/shared-ui/src/doc.tsx', 'packages/i18n/']},
  {id: 'privacy', path: '/privacy/', sources: ['apps/web/src/site/', 'apps/web/src/app.css', 'packages/shared-ui/src/doc.tsx', 'packages/i18n/']},
  {id: 'terms', path: '/terms/', sources: ['apps/web/src/site/', 'apps/web/src/app.css', 'packages/shared-ui/src/doc.tsx', 'packages/i18n/']},
  {
    id: 'login',
    path: '/login/',
    sources: ['apps/web/src/account/', 'apps/web/src/app.css', 'packages/shared-styles/', 'packages/i18n/'],
    prepare: async page => {
      await page.route('https://challenges.cloudflare.com/**', r => r.fulfill({contentType: 'text/javascript', body: 'window.turnstile={render(){return "w"},reset(){},remove(){}}'}));
    },
  },
  {id: 'connect', path: '/connect/', sources: ['apps/web/src/connect/', 'apps/web/src/site/', 'apps/web/src/app.css', 'packages/shared-styles/', 'packages/i18n/']},
  {
    id: 'connect-error',
    path: '/connect/',
    sources: ['apps/web/src/connect/', 'apps/web/src/app.css', 'packages/i18n/'],
    before: connectApi,
    prepare: async page => {
      await page.getByTestId('connect-code').fill('123456');
      await page.getByTestId('connect-submit').click();
      await page.locator('.field-error').waitFor();
    },
  },
  {
    id: 'connect-captcha',
    path: '/connect/',
    sources: ['apps/web/src/connect/', 'apps/web/src/account/Captcha.tsx', 'apps/web/src/app.css', 'packages/i18n/'],
    before: connectApi,
    prepare: async page => {
      await page.getByTestId('connect-code').fill('999999');
      await page.getByTestId('connect-submit').click();
      await page.getByTestId('connect-captcha').waitFor({state: 'attached'});
    },
  },
  {
    id: 'connect-done',
    path: '/connect/?k=111111',
    sources: ['apps/web/src/connect/', 'apps/web/src/app.css', 'packages/i18n/'],
    before: connectApi,
    prepare: async page => {
      await page.locator('.modal').getByRole('button').last().click();
      await page.getByTestId('connect-done').waitFor();
    },
  },
  {id: 'not-found', path: '/nie-ma/', sources: ['apps/web/src/site/', 'apps/web/worker/', 'packages/core/src/nav.ts', 'packages/i18n/']},
  {id: 'start', path: '/app/', session: true, sources: ['apps/web/src/App.tsx', 'apps/web/src/Gallery.tsx', 'apps/web/src/app.css', 'packages/shared-styles/', 'packages/i18n/']},
  {
    id: 'start-offline',
    path: '/app/',
    session: true,
    sources: ['apps/web/src/', 'packages/i18n/'],
    prepare: async page => {
      await page.context().setOffline(true);
      await page.getByTestId('network').filter({hasText: /offline|bez internetu|без інтернету/i}).waitFor();
    },
  },
  {
    id: 'app-settings',
    path: '/app/',
    session: true,
    sources: ['apps/web/src/workspace/', 'packages/shared-ui/src/modal.tsx', 'packages/i18n/'],
    prepare: async page => {
      if ((page.viewportSize()?.width ?? 0) < 900) return; // telefon: aplikacja zablokowana (WindowGuard)
      await page.getByTestId('settings-open').click();
      await page.getByTestId('settings-dialog').waitFor();
    },
  },
  {
    id: 'app-docs',
    path: '/app/',
    session: true,
    sources: ['apps/web/src/workspace/', 'apps/web/src/site/', 'packages/shared-ui/src/doc.tsx', 'packages/i18n/'],
    prepare: async page => {
      if ((page.viewportSize()?.width ?? 0) < 900) return; // telefon: aplikacja zablokowana (WindowGuard)
      await page.getByTestId('manual-open').click();
      await page.getByTestId('doc-dialog').getByTestId('doc-switch').locator('label').nth(2).click();
      await page.getByTestId('doc-dialog').getByTestId('doc-terms').waitFor();
    },
  },
  {
    id: 'contact',
    path: '/',
    sources: ['apps/web/src/support/', 'packages/shared-ui/src/modal.tsx', 'packages/i18n/'],
    prepare: async page => {
      await page.route('https://challenges.cloudflare.com/**', r => r.fulfill({contentType: 'text/javascript', body: 'window.turnstile={render(){return "w"},reset(){},remove(){}}'}));
      await page.route('https://api-test.verseon.app/**', r => r.fulfill({status: 401, contentType: 'application/json', body: '{}'}));
      await page.getByTestId('contact-link').click();
      await page.getByTestId('contact-dialog').waitFor();
    },
  },
];
