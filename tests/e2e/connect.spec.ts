// Strona „Podłącz urządzenie” (ADR-017): kod z pola, link ?k=, zły kod, limit prób, działanie na telefonie bez blokady.
// Zalążek rozstrzyga kody testowe (apps/web/src/connect/resolve.ts): 111111 ekran, 222222 pilot.
import {devices, expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
});

test('kod z pola: zły format, nieznany kod, a poprawny po potwierdzeniu podłącza pilota', async ({page}) => {
  await page.goto('/pl/connect/');
  const code = page.getByTestId('connect-code');
  await code.fill('12a');
  await expect(code).toHaveValue('12');
  await page.getByTestId('connect-submit').click();
  await expect(page.locator('.field-error')).toHaveText('Wpisz 6 cyfr kodu.');
  await code.fill('123456');
  await code.press('Enter');
  await expect(page.locator('.field-error')).toContainText('Nie ma urządzenia');
  await code.fill('222222');
  await page.getByTestId('connect-submit').click();
  await expect(page.locator('.modal')).toContainText('Pilot');
  await page.locator('.modal').getByRole('button', {name: 'Podłącz'}).click();
  await expect(page.getByTestId('connect-done')).toContainText('Połączono: Pilot');
  await page.getByTestId('connect-again').click();
  await expect(page.getByTestId('connect-code')).toHaveValue('');
});

test('link ?k= sprawdza kod od razu, a parametr znika z adresu', async ({page}) => {
  await page.goto('/connect/?k=111111&lang=en');
  await expect(page).toHaveURL(/\/en\/connect\/$/);
  await expect(page.locator('.modal')).toContainText('Screen');
  await page.locator('.modal').getByRole('button', {name: 'Cancel'}).click();
  await expect(page.getByTestId('connect-code')).toHaveValue('111111');
});

test('po 10 nieudanych próbach strona wstrzymuje sprawdzanie', async ({page}) => {
  await page.goto('/pl/connect/');
  const code = page.getByTestId('connect-code');
  for (let i = 0; i < 10; i++) {
    await code.fill(String(300000 + i));
    await page.getByTestId('connect-submit').click();
    await expect(page.locator('.field-error')).toContainText('Nie ma urządzenia');
  }
  await code.fill('111111');
  await page.getByTestId('connect-submit').click();
  await expect(page.locator('.field-error')).toContainText('Za dużo nieudanych prób');
});

test.describe('telefon', () => {
  // Telefon w Chromium projektu (bez zmiany przeglądarki, która wymaga osobnego procesu).
  test.use({viewport: devices['iPhone 13'].viewport, userAgent: devices['iPhone 13'].userAgent, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
  test('strona działa bez blokady, ze skanerem QR; strona główna prowadzi do niej', async ({page}) => {
    await page.goto('/pl/');
    await page.getByTestId('connect-link').click();
    await expect(page).toHaveURL(/\/pl\/connect\/\?ret=%2F$/);
    await expect(page.getByTestId('connect-page')).toBeVisible();
    await expect(page.getByTestId('connect-scan')).toBeVisible();
    await expect(page.locator('.blocking-overlay')).toHaveCount(0);
  });
});
