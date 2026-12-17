/**
 * Mapa scen do zrzutów: scena → adres → pliki źródłowe.
 * --changed wybiera sceny, których źródła zmieniły się względem gałęzi bazowej.
 * Nowy widok lub okno = nowa scena. Dane wyłącznie syntetyczne.
 */
export interface Scene {
  id: string;
  path: string;
  sources: string[];
  /** Kroki przed zrzutem, np. otwarcie okna. */
  prepare?: (page: import('@playwright/test').Page) => Promise<void>;
}

export const LANGS = ['pl', 'en', 'uk'] as const;

export const DEVICES = {
  desktop: {viewport: {width: 1400, height: 900}, deviceScaleFactor: 1},
  phone: {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
} as const;

export const SCENES: Scene[] = [
  {id: 'start', path: './', sources: ['apps/web/src/', 'packages/shared-styles/', 'packages/i18n/']},
  {
    id: 'start-offline',
    path: './',
    sources: ['apps/web/src/', 'packages/i18n/'],
    prepare: async page => {
      await page.context().setOffline(true);
      await page.getByTestId('network').filter({hasText: /offline|bez internetu|без інтернету/i}).waitFor();
    },
  },
  {
    id: 'contact',
    path: './',
    sources: ['apps/web/src/support/', 'packages/shared-ui/src/modal.tsx', 'packages/i18n/'],
    prepare: async page => {
      await page.route('https://challenges.cloudflare.com/**', r => r.fulfill({contentType: 'text/javascript', body: 'window.turnstile={render(){return "w"},reset(){},remove(){}}'}));
      await page.route('https://api-test.verseon.app/**', r => r.fulfill({status: 401, contentType: 'application/json', body: '{}'}));
      await page.getByTestId('contact-link').click();
      await page.getByTestId('contact-dialog').waitFor();
    },
  },
];
