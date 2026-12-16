import {test, expect} from '@playwright/test';

test.beforeEach(async ({page}) => {
  // Interfejs nie łączy się z usługami zewnętrznymi bez jawnego działania użytkownika.
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
});

test('interfejs startuje bez konta i bez usług', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('./');
  await expect(page.locator('.brand')).toHaveText('VerseOn');
  await expect(page.getByTestId('channel')).toHaveText('Przeglądarka');
  await expect(page.getByTestId('displays')).toContainText('aplikacji na komputer');
  expect(errors).toEqual([]);
});

test('zmiana języka zostaje po odświeżeniu', async ({page}) => {
  await page.goto('./');
  await page.getByTestId('lang').locator('.ui-select-btn').click();
  await page.getByRole('option', {name: 'Українська'}).click();
  await expect(page.locator('h1')).toHaveText('Презентації під час богослужінь');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});

test('pokazuje pracę bez internetu', async ({page, context}) => {
  await page.goto('./');
  await context.setOffline(true);
  await expect(page.getByTestId('network')).toHaveText('Praca bez internetu');
  await context.setOffline(false);
  await expect(page.getByTestId('network')).toHaveText('Połączono');
});
