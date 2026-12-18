import {test, expect, type Page} from '@playwright/test';

// Działanie komponentów @verseon/shared-ui na galerii (#/ui).
test.beforeEach(async ({page}) => {
  await page.route(url => !['127.0.0.1', 'localhost'].includes(url.hostname), route => route.abort());
  await page.addInitScript(() => localStorage.setItem('verseon.session', JSON.stringify({access_token: 'at', refresh_token: 'rt', expires_at: 4102444800})));
  await page.goto('/pl/app/#/ui');
  await expect(page.getByTestId('gallery')).toBeVisible();
});
const tab = (page: Page, name: string) => page.getByTestId('gallery-tabs').getByRole('tab', {name}).click();

test('zakładki: klik i strzałki', async ({page}) => {
  const tabs = page.getByTestId('gallery-tabs');
  await tabs.getByRole('tab', {name: 'Przyciski'}).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.getByRole('tab', {name: 'Pola i wyszukiwanie'})).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('gallery-fields')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByTestId('gallery-outputs')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('gallery-windows')).toBeVisible();
});

test('lista rozwijana: mysz, klawiatura, Escape', async ({page}) => {
  await tab(page, 'Wybór');
  const select = page.getByTestId('gallery-select');
  const btn = select.locator('.ui-select-btn');
  await btn.click();
  await expect(select.getByRole('listbox')).toBeVisible();
  await select.getByRole('option', {name: 'Wersety'}).click();
  await expect(btn).toHaveText(/Wersety/);
  await expect(btn).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(btn).toHaveText(/Ogłoszenia/);
  await btn.click();
  await page.keyboard.press('Escape');
  await expect(select.getByRole('listbox')).toBeHidden();
  await expect(btn).toBeFocused();
});

test('przełącznik i pole wyboru', async ({page}) => {
  await tab(page, 'Wybór');
  const toggle = page.getByTestId('gallery-toggle');
  await toggle.getByText('Wersety').click();
  await expect(toggle).toHaveAttribute('data-value', 'grid');
  const box = page.getByRole('checkbox', {name: 'Pokaż numery wersetów'});
  await expect(box).toBeChecked();
  await box.click();
  await expect(box).not.toBeChecked();
});

test('wyszukiwanie filtruje i czyści się', async ({page}) => {
  await tab(page, 'Pola i wyszukiwanie');
  const search = page.getByTestId('gallery-search').getByRole('searchbox');
  await search.fill('wer');
  await expect(page.getByTestId('gallery-results').locator('li')).toHaveText(['Wersety']);
  await search.fill('xyz');
  await expect(page.locator('.empty-state')).toHaveText('Brak elementów');
  await page.getByRole('button', {name: 'Wyczyść wyszukiwanie'}).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});

test('okno: fokus, Escape, tło, przyciski', async ({page}) => {
  await tab(page, 'Okna i komunikaty');
  const opener = page.getByTestId('open-modal');
  await opener.click();
  const modal = page.getByTestId('gallery-modal');
  await expect(modal.getByRole('dialog')).toBeVisible();
  await expect(modal.getByRole('button', {name: 'Zapisz'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(page.getByTestId('gallery-result')).toHaveText('null');
  await opener.click();
  await expect(modal.getByRole('dialog')).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(modal).toBeHidden();
  await opener.click();
  await modal.getByRole('button', {name: 'Zapisz'}).click();
  await expect(page.getByTestId('gallery-result')).toHaveText('ok');
});

test('okno z zapisem zostaje przy błędzie', async ({page}) => {
  await tab(page, 'Okna i komunikaty');
  await page.getByTestId('open-sheet').click();
  const sheet = page.getByTestId('gallery-sheet');
  await sheet.getByRole('button', {name: 'Zapisz'}).click();
  await expect(sheet.getByRole('alert')).toHaveText('Nazwa jest wymagana');
  await sheet.getByLabel('Nazwa').fill('Kolęda');
  await sheet.getByRole('button', {name: 'Zapisz'}).click();
  await expect(sheet).toBeHidden();
});

test('potwierdzenie z kodu zwraca wybór', async ({page}) => {
  await tab(page, 'Okna i komunikaty');
  await page.getByTestId('open-confirm').click();
  await page.getByTestId('dialog').getByRole('button', {name: 'Tak'}).click();
  await expect(page.getByTestId('gallery-result')).toHaveText('true');
  await page.getByTestId('open-confirm').click();
  await page.getByTestId('dialog').getByRole('button', {name: 'Nie'}).click();
  await expect(page.getByTestId('gallery-result')).toHaveText('false');
});

test('komunikat znika sam, błąd zostaje do kliknięcia', async ({page}) => {
  await tab(page, 'Okna i komunikaty');
  await page.getByTestId('open-toast').click();
  const toast = page.getByTestId('toast');
  await expect(toast).toHaveClass(/show/);
  await expect(toast).toHaveAttribute('role', 'status');
  await expect(toast).not.toHaveClass(/show/, {timeout: 5000});
  await page.getByTestId('open-toast-error').click();
  await expect(toast).toHaveAttribute('role', 'alert');
  await page.waitForTimeout(3500);
  await expect(toast).toHaveClass(/show/);
  await toast.click();
  await expect(toast).not.toHaveClass(/show/);
});

test('menu: klawiatura i wybór', async ({page}) => {
  const btn = page.getByTestId('gallery-menu');
  await btn.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', {name: 'Edytuj'})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('gallery-result')).toHaveText('copy');
  await expect(btn).toBeFocused();
});

test('kontrola rozmiaru okna blokuje i wraca', async ({page}) => {
  await tab(page, 'Okna i komunikaty');
  await page.getByTestId('open-guard').click();
  const guard = page.getByTestId('window-guard');
  await expect(guard.getByRole('alertdialog')).toContainText('Wymagany większy ekran');
  await guard.getByRole('button', {name: 'Wróć'}).click();
  await expect(page.getByTestId('gallery')).toBeVisible();
});

test('podpowiedź z title', async ({page}) => {
  await page.getByTestId('gallery-buttons').locator('.btn-group').getByRole('button', {name: 'Kopiuj'}).hover();
  await expect(page.locator('.app-tooltip')).toHaveText('Kopiuj');
});

for (const width of [800, 1400]) {
  test(`panel boczny nad treścią (${width} px): Escape i tło zamykają`, async ({page}) => {
    await page.setViewportSize({width, height: 900});
    await tab(page, 'Okna i komunikaty');
    const drawer = page.getByTestId('drawer');
    await page.getByTestId('open-drawer').click();
    await expect(drawer).toHaveClass(/is-open/);
    await expect(drawer).toHaveCSS('position', 'fixed');
    await expect.poll(async () => {
      const box = await drawer.boundingBox();
      return box && [Math.round(box.x + box.width), Math.round(box.height)];
    }).toEqual([width, 900]);
    await page.keyboard.press('Escape');
    await expect(drawer).not.toHaveClass(/is-open/);
    await expect(drawer).toBeHidden();
    await page.getByTestId('open-drawer').click();
    await page.mouse.click(10, 450);
    await expect(drawer).toBeHidden();
  });
}

test('ikony z animacją: części i stany z rodzica', async ({page}) => {
  const row = page.getByTestId('gallery-anim');
  await expect(row.locator('svg[data-icon-animation]')).toHaveCount(5);
  const menu = row.locator('button').first();
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  const save = page.getByTestId('anim-save');
  await save.click();
  await expect(save).toHaveAttribute('aria-busy', 'true');
  await expect(save).toHaveAttribute('data-icon-state', 'saved');
  await expect(save.locator('[data-icon-part="check"]')).toHaveCSS('opacity', '1');
  await expect(row.locator('svg[data-icon-animation="steam"]')).toHaveAttribute('data-icon-running', '');
});
