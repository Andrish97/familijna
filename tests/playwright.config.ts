import {defineConfig, devices} from '@playwright/test';

// site: pusta strona produkcyjna. web: interfejs na buildzie apps/web. screens: zrzuty scen (tests/screens).
const chrome = {launchOptions: {executablePath: process.env.CHROME_BIN || undefined}};

export default defineConfig({
  outputDir: 'test-results',
  reporter: process.env.CI ? [['list'], ['html', {open: 'never', outputFolder: 'playwright-report'}]] : 'list',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {trace: 'off', serviceWorkers: 'block', locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ...chrome},
  // Ten sam Worker co na verseon.app (apps/web/worker): tagi języka, przekierowania, 404.
  webServer: {
    command: 'node site-server.mjs 4173',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    {name: 'site', testDir: './e2e', testMatch: 'site.spec.ts'},
    {name: 'web', testDir: './e2e', testMatch: ['web.spec.ts', 'ui.spec.ts', 'account.spec.ts', 'routes.spec.ts', 'connect.spec.ts'], use: {...devices['Desktop Chrome'], ...chrome, baseURL: 'http://127.0.0.1:4173/'}},
    {name: 'screens', testDir: './screens', testMatch: 'screens.spec.ts', use: {...chrome, baseURL: 'http://127.0.0.1:4173/'}},
  ],
});
