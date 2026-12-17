// Panel admina na prawdziwym stagingu (admin-test.verseon.app za Access, prawdziwe API i skrzynka stagingu).
// Uruchamia prywatny workflow „VerseOn · testy stagingu” z tokenem Access przebiegu. Zrzuty: tests/staging/out.
import {defineConfig, devices} from '@playwright/test';

const {CI_ACCESS_ID: id, CI_ACCESS_SECRET: secret} = process.env;
export default defineConfig({
  testDir: '.',
  testMatch: 'admin.spec.mjs',
  outputDir: 'test-results',
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.STAGING_ADMIN || 'https://admin-test.verseon.app',
    extraHTTPHeaders: id && secret ? {'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret} : {},
    locale: 'pl-PL', timezoneId: 'Europe/Warsaw', trace: 'off', screenshot: 'only-on-failure', viewport: {width: 1400, height: 860},
    launchOptions: {executablePath: process.env.CHROME_BIN || undefined},
  },
});
