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

test('strony HTML z no-transform: Cloudflare nie wstrzykuje skryptu łamiącego CSP', async ({request}) => {
  for (const path of ['/pl/', '/pl/manual/', '/en/nie-ma/']) {
    expect((await request.get(path)).headers()['cache-control'], path).toBe('no-store, no-transform');
  }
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

test('powroty i dokumenty: przełącznik instrukcja · prywatność · regulamin, rozdział w adresie, powrót zostaje', async ({page}) => {
  await page.goto('/pl/');
  await expect(page.getByTestId('site-footer').locator('a')).toHaveCount(1); // w stopce tylko kontakt
  await page.getByTestId('manual-link').click();
  await expect(page).toHaveURL(/\/pl\/manual\/\?ret=%2F$/);
  await page.getByTestId('doc-switch').getByText('Prywatność').click();
  await expect(page).toHaveURL(/\/pl\/privacy\/\?ret=%2F$/);
  await page.getByTestId('doc-ch-admin').click();
  await expect(page).toHaveURL(/\/pl\/privacy\/\?ret=%2F&ch=admin$/);
  await expect(page.getByTestId('doc-article')).toContainText('Administrator danych');
  await page.getByTestId('doc-next').click();
  await expect(page.getByTestId('doc-article')).toHaveAttribute('data-chapter', 'data');
  await page.getByTestId('doc-switch').getByText('Regulamin').click();
  await expect(page.getByTestId('terms-page')).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page).toHaveURL(/\/pl\/$/);
  // Obcy ret nie prowadzi poza stronę, nieznany rozdział to pierwszy.
  await page.goto('/pl/privacy/?ret=https://zly.example/&ch=nie-ma');
  await expect(page.getByTestId('back')).toHaveAttribute('href', '/pl/');
  await expect(page.getByTestId('doc-article')).toHaveAttribute('data-chapter', 'general');
});

test('„?” otwiera rozdział instrukcji dla bieżącego miejsca', async ({page}) => {
  await page.goto('/pl/login/');
  await page.getByTestId('manual-link').click();
  await expect(page).toHaveURL(/\/pl\/manual\/\?ch=account&ret=%2Flogin%2F$/);
  await expect(page.getByTestId('doc-article')).toHaveAttribute('data-chapter', 'account');
  await page.getByTestId('back').click();
  await expect(page).toHaveURL(/\/pl\/login\/$/);
});

const SESSION = () => localStorage.setItem('verseon.session', JSON.stringify({access_token: 'at', refresh_token: 'rt', expires_at: 4102444800}));

test('strona główna tylko bez logowania; aplikacja po zalogowaniu, bez sesji logowanie z powrotem', async ({page}) => {
  await page.goto('/pl/');
  await expect(page.getByTestId('login-link')).toHaveAttribute('href', /^\/pl\/login\/\?next=%2Fapp%2F/);
  await expect(page.getByRole('link', {name: 'Zaloguj się'})).toHaveCount(1);
  await page.goto('/pl/app/');
  await expect(page).toHaveURL(/\/pl\/login\/\?next=%2Fapp%2F$/);
  await expect(page.getByTestId('auth-back')).toHaveAttribute('href', '/pl/');
  await expect(page.getByTestId('site-footer')).toBeVisible();
  await page.evaluate(SESSION);
  await page.goto('/pl/');
  await expect(page).toHaveURL(/\/pl\/app\/$/);
  await expect(page.getByTestId('app-topbar')).toBeVisible();
  await expect(page.getByTestId('lang')).toHaveCount(0);
});

test('aplikacja bez przeładowań: dokumenty pod „?”, kontakt na pasku, „Pobierz” z innymi systemami', async ({page}) => {
  await page.addInitScript(SESSION);
  await page.goto('/pl/app/');
  await page.evaluate(() => { (window as unknown as {marker: number}).marker = 1; });
  await page.getByTestId('manual-open').click();
  const dialog = page.getByTestId('doc-dialog');
  await expect(dialog.getByTestId('doc-article')).toContainText('Pierwsze kroki');
  await dialog.getByTestId('doc-switch').getByText('Prywatność').click();
  await dialog.getByTestId('doc-ch-admin').click();
  await expect(dialog.getByTestId('doc-article')).toContainText('Administrator danych');
  await dialog.getByTestId('doc-switch').getByText('Regulamin').click();
  await dialog.getByTestId('doc-ch-complaints').click();
  await expect(dialog.getByTestId('doc-article')).toHaveAttribute('data-chapter', 'complaints');
  await page.keyboard.press('Escape');
  // Kontakt na pasku aplikacji, w Ustawieniach już go nie ma.
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('settings-dialog').getByTestId('contact-link')).toHaveCount(0);
  await expect(page.getByTestId('settings-dialog').getByTestId('support')).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByTestId('contact-link').click();
  await expect(page.getByTestId('contact-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('download-menu').click();
  await page.getByRole('menuitem', {name: 'Wersje dla innych systemów'}).click();
  await expect(page.getByTestId('download-dialog')).toContainText('Windows');
  await page.keyboard.press('Escape');
  // Tryby, biblioteka tylko w Biblii i Pieśniach, widoki zastępują całość z powrotem, kolumna planu zwijana.
  await page.getByTestId('modes').locator('label', {has: page.getByRole('radio', {name: 'Ogłoszenia'})}).click();
  await expect(page.getByTestId('library-open')).toHaveCount(0);
  await page.getByTestId('modes').locator('label', {has: page.getByRole('radio', {name: 'Pieśni'})}).click();
  await page.getByTestId('library-open').click();
  await expect(page.getByTestId('ws-library')).toBeVisible();
  await page.getByTestId('ws-back').click();
  await page.getByTestId('views-open').click();
  await expect(page.getByTestId('ws-views')).toBeVisible();
  await page.getByTestId('ws-back').click();
  await expect(page.getByTestId('ws-left')).toBeVisible();
  await page.getByTestId('left-mode').click();
  await expect(page.getByTestId('ws-work')).toHaveClass(/ws-grid--no-left/);
  await page.getByTestId('settings-open').click();
  await expect(page.getByTestId('settings-dialog')).toBeVisible();
  await page.getByTestId('account-link').click();
  await expect(page).toHaveURL(/\/pl\/account\/\?ret=%2Fapp%2F$/);
  expect(await page.evaluate(() => (window as unknown as {marker?: number}).marker)).toBe(1);
});

test('pasek aplikacji podzielony jak kolumny: części bez nakładania się, przy wąskim oknie same ikony z podpowiedziami', async ({page}) => {
  await page.addInitScript(SESSION);
  await page.setViewportSize({width: 1024, height: 768});
  await page.goto('/uk/app/');
  const bar = page.getByTestId('app-topbar');
  // Przypięta lewa kolumna zwężona do minimum: jej część paska przechodzi na same ikony i nadal się mieści.
  await page.setViewportSize({width: 1400, height: 768});
  await page.getByTestId('split-left').focus();
  await page.keyboard.press('Home');
  await expect(bar.locator('.ws-bar-left')).toHaveAttribute('data-compact');
  expect(await bar.locator('.ws-bar-left').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await page.setViewportSize({width: 1024, height: 768});
  const parts = await bar.locator('.ws-bar-part').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right, e.scrollWidth <= e.clientWidth + 1] as [number, number, boolean]; }));
  for (let i = 1; i < parts.length; i++) expect(parts[i]![0]).toBeGreaterThanOrEqual(parts[i - 1]![1] as number);
  for (const p of parts) expect(p[2]).toBe(true);
  await expect(page.getByTestId('views-open')).toHaveAttribute('aria-label', /.+/);
  await page.setViewportSize({width: 1920, height: 900});
  await expect(bar.locator('.ws-bar-center')).not.toHaveAttribute('data-compact');
  // Rozdzielniki w pasku leżą na tej samej linii co rozdzielniki kolumn.
  const top = (await page.getByTestId('split-right-bar').boundingBox())!;
  const below = (await page.getByTestId('split-right').boundingBox())!;
  expect(top.x).toBeCloseTo(below.x, 0);
  expect(top.y).toBeLessThanOrEqual(1);
});

test('kolumny: rozdzielnik od paska do dołu, przeciąganie i klawiatura w granicach, szerokość zapamiętana', async ({page}) => {
  await page.addInitScript(SESSION);
  await page.setViewportSize({width: 1400, height: 800});
  await page.goto('/pl/app/');
  const left = page.getByTestId('ws-left');
  const split = page.getByTestId('split-left');
  const w0 = (await left.boundingBox())!.width;
  const s = (await split.boundingBox())!;
  const bar = (await page.getByTestId('app-topbar').boundingBox())!;
  expect(s.y).toBeLessThanOrEqual(bar.y + bar.height + 1);
  expect(s.y + s.height).toBeGreaterThanOrEqual(799);
  await page.mouse.move(s.x, s.y + 200);
  await page.mouse.down();
  await page.mouse.move(s.x + 60, s.y + 200, {steps: 4});
  await page.mouse.up();
  await expect.poll(async () => (await left.boundingBox())!.width).toBeCloseTo(w0 + 60, -1);
  await split.focus();
  const min = Number(await split.getAttribute('aria-valuemin'));
  expect(min).toBeGreaterThanOrEqual(200);
  await page.keyboard.press('End');
  await expect(split).toHaveAttribute('aria-valuenow', await split.getAttribute('aria-valuemax') as string);
  await page.keyboard.press('Home');
  await expect(split).toHaveAttribute('aria-valuenow', String(min));
  await page.keyboard.press('ArrowRight');
  await page.reload();
  await expect(page.getByTestId('split-left')).toHaveAttribute('aria-valuenow', String(min + 16));
  // Ta sama linia chwycona w pasku zmienia tę samą kolumnę.
  const right = page.getByTestId('split-right-bar');
  const r0 = Number(await right.getAttribute('aria-valuenow'));
  await right.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('split-right')).toHaveAttribute('aria-valuenow', String(r0 + 16));
});

test('kolumna planu: przypięta albo zasłonka; w zasłonce Plan/Historia w środku, w pasku wysuń (X) i na szerokim „przypnij”', async ({page}) => {
  await page.addInitScript(SESSION);
  await page.setViewportSize({width: 1400, height: 800});
  await page.goto('/pl/app/');
  const bar = page.getByTestId('app-topbar');
  await expect(bar.getByTestId('left-tab')).toBeVisible();
  await expect(page.getByTestId('left-toggle')).toHaveCount(0);
  await expect(page.getByTestId('left-mode')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('left-mode').click();
  await expect(page.getByTestId('ws-work')).toHaveClass(/ws-grid--no-left/);
  await expect(page.getByTestId('left-mode')).toHaveAttribute('aria-pressed', 'false');
  await expect(bar.getByTestId('left-tab')).toHaveCount(0);
  const toggle = page.getByTestId('left-toggle');
  await expect(toggle).toHaveAttribute('aria-label', 'Wysuń plan');
  await toggle.click();
  const drawer = page.getByTestId('drawer');
  await expect(drawer).toHaveClass(/is-open/);
  await expect(toggle).toHaveAttribute('aria-label', 'Schowaj plan');
  await drawer.getByTestId('left-tab').locator('label', {has: page.getByRole('radio', {name: 'Historia'})}).click();
  await expect(drawer.getByRole('radio', {name: 'Historia'})).toBeChecked();
  await toggle.click();
  await expect(drawer).not.toHaveClass(/is-open/);
  await bar.getByTestId('left-mode').click();
  await expect(page.getByTestId('left-toggle')).toHaveCount(0);
  await expect(page.getByTestId('ws-work')).not.toHaveClass(/ws-grid--no-left/);
  await expect(bar.getByTestId('left-tab')).toBeVisible();
  // Wąskie okno: zawsze zasłonka, bez „przypnij”.
  await page.setViewportSize({width: 1024, height: 800});
  await expect(bar.getByTestId('left-tab')).toHaveCount(0);
  await page.getByTestId('left-toggle').click();
  await expect(drawer).toHaveClass(/is-open/);
  await expect(page.getByTestId('left-mode')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).not.toHaveClass(/is-open/);
});
