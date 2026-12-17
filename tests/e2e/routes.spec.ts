// Adresy strony jak w poprzednim projekcie: tagi języka, przekierowania z dawnych adresów, powroty (ret) i 404.
// Serwer e2e uruchamia ten sam Worker co verseon.app (tests/site-server.mjs, apps/web/worker).
import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
});

test('korzeń prowadzi na stronę główną w języku przeglądarki, a zmiana języka zmienia tag w adresie', async ({page, request}) => {
  const res = await request.get('/', {maxRedirects: 0, headers: {'Accept-Language': 'en-US,en;q=0.9'}});
  expect(res.status()).toBe(302);
  expect(res.headers().location).toBe('/en/');
  await page.goto('/');
  await expect(page).toHaveURL(/\/pl\/$/);
  await expect(page.getByTestId('home-page')).toBeVisible();
  await page.getByTestId('lang').locator('.ui-select-btn').click();
  await page.getByRole('option', {name: 'Українська'}).click();
  await expect(page).toHaveURL(/\/uk\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('h1')).toHaveText('Презентації під час богослужінь');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});

test('dawne adresy i linki z maili trafiają na adres z tagiem, parametry zostają', async ({page, request}) => {
  for (const [from, to, status] of [
    ['/polityka-prywatnosci', '/pl/privacy/', 302],
    ['/en/instrukcja/', '/en/manual/', 301],
    ['/uk', '/uk/', 301],
    ['/pl/privacy', '/pl/privacy/', 301],
    ['/login/confirm/?token_hash=abc&type=signup&lang=en', '/en/login/confirm/?token_hash=abc&type=signup', 302],
  ] as const) {
    const res = await request.get(from, {maxRedirects: 0});
    expect(res.status(), from).toBe(status);
    expect(res.headers().location, from).toBe(to);
  }
  await page.goto('/help');
  await expect(page).toHaveURL(/\/pl\/manual\/$/);
  await expect(page.getByTestId('manual-page')).toBeVisible();
});

test('strona 404: kod 404, adres zostaje w pasku, język z tagu', async ({page}) => {
  const res = await page.goto('/en/nie-ma-takiej/');
  expect(res?.status()).toBe(404);
  await expect(page).toHaveURL(/\/en\/nie-ma-takiej\/$/);
  await expect(page.getByTestId('not-found')).toContainText('Page not found');
  await page.getByTestId('not-found-home').click();
  await expect(page).toHaveURL(/\/en\/$/);
  const asset = await page.request.get('/assets/nie-ma.js');
  expect(asset.status()).toBe(404);
});

test('powroty: polityka z instrukcji wraca do instrukcji, a instrukcja do strony głównej', async ({page}) => {
  await page.goto('/pl/');
  await page.getByTestId('manual-link').click();
  await expect(page).toHaveURL(/\/pl\/manual\/\?ret=%2F$/);
  await page.getByTestId('privacy-link').click();
  await expect(page).toHaveURL(/\/pl\/privacy\/\?ret=%2Fmanual%2F%3Fret%3D%252F$/);
  await expect(page.getByTestId('privacy-page')).toContainText('Administrator danych');
  await expect(page.getByTestId('terms-link')).toHaveAttribute('href', /^\/pl\/terms\/\?ret=/);
  await page.getByTestId('back').click();
  await expect(page).toHaveURL(/\/pl\/manual\/\?ret=%2F$/);
  await page.getByTestId('back').click();
  await expect(page).toHaveURL(/\/pl\/$/);
  // Obcy ret nie prowadzi poza stronę.
  await page.goto('/pl/privacy/?ret=https://zly.example/');
  await expect(page.getByTestId('back')).toHaveAttribute('href', '/pl/');
});

const SESSION = () => localStorage.setItem('verseon.session', JSON.stringify({access_token: 'at', refresh_token: 'rt', expires_at: 4102444800}));

test('strona główna tylko bez logowania; aplikacja po zalogowaniu, bez sesji logowanie z powrotem', async ({page}) => {
  await page.goto('/pl/');
  await expect(page.getByTestId('hero-login')).toHaveAttribute('href', /^\/pl\/login\/\?next=%2Fapp%2F/);
  await page.goto('/pl/app/');
  await expect(page).toHaveURL(/\/pl\/login\/\?next=%2Fapp%2F$/);
  await expect(page.getByTestId('auth-back')).toHaveAttribute('href', '/pl/');
  await expect(page.getByTestId('site-footer')).toBeVisible();
  await page.evaluate(SESSION);
  await page.goto('/pl/');
  await expect(page).toHaveURL(/\/pl\/app\/$/);
  await expect(page.getByTestId('channel')).toBeVisible();
  await expect(page.getByTestId('lang')).toHaveCount(0);
});

test('aplikacja bez przeładowań: instrukcja i polityka w oknie, „Pobierz” z innymi systemami', async ({page}) => {
  await page.addInitScript(SESSION);
  await page.goto('/pl/app/');
  await page.evaluate(() => { (window as unknown as {marker: number}).marker = 1; });
  await page.getByTestId('manual-open').click();
  const dialog = page.getByTestId('doc-dialog');
  await expect(dialog).toContainText('Pierwsze kroki');
  await dialog.getByRole('button', {name: 'Polityka prywatności'}).click();
  await expect(dialog).toContainText('Administrator danych');
  await page.getByTestId('doc-back').click();
  await dialog.getByRole('button', {name: 'Regulamin'}).click();
  await expect(dialog).toContainText('Reklamacje');
  await page.keyboard.press('Escape');
  await page.getByTestId('download-menu').click();
  await page.getByRole('menuitem', {name: 'Wersje dla innych systemów'}).click();
  await expect(page.getByTestId('download-dialog')).toContainText('Windows');
  await page.keyboard.press('Escape');
  // Tryby, biblioteka tylko w Biblii i Pieśniach, widoki zastępują całość z powrotem, kolumna planu zwijana.
  await page.getByTestId('modes').getByText('Ogłoszenia').click();
  await expect(page.getByTestId('library-open')).toHaveCount(0);
  await page.getByTestId('modes').getByText('Pieśni').click();
  await page.getByTestId('library-open').click();
  await expect(page.getByTestId('ws-library')).toBeVisible();
  await page.getByTestId('ws-back').click();
  await page.getByTestId('views-open').click();
  await expect(page.getByTestId('ws-views')).toBeVisible();
  await page.getByTestId('ws-back').click();
  await expect(page.getByTestId('ws-left')).toBeVisible();
  await page.getByTestId('left-toggle').click();
  await expect(page.getByTestId('ws-work')).toHaveClass(/ws-grid--no-left/);
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.getByTestId('account-link').click();
  await expect(page).toHaveURL(/\/pl\/account\/\?ret=%2Fapp%2F$/);
  expect(await page.evaluate(() => (window as unknown as {marker?: number}).marker)).toBe(1);
});
