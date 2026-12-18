/* global setTimeout, Buffer */
// Panel admina na prawdziwym stagingu: prawdziwe zgłoszenie z formularza, odpowiedź z panelu z załącznikiem wysłana
// od razu (bez kolejki) do skrzynki stagingu, kosz, wykluczenia, ustawienia maili i logi. Adres testu
// panel-<przebieg>@test.verseon.app jest wykluczony (zakładka „Wykluczenia”), więc test włącza „Pokaż wykluczone”.
// Poczta stagingu nie wychodzi poza serwer.
import {expect, test} from '@playwright/test';
import {RUN, call, configured, deleteMails, fn} from './lib.mjs';

const OUT = process.env.STAGING_SHOTS || 'tests/staging/out';
const author = `panel-${RUN}@test.verseon.app`;
const mails = [];
test.skip(!configured, 'brak tokenu Access (CI_ACCESS_ID/SECRET)');
test.afterAll(() => deleteMails(mails));

async function mailbox(to, ticket) {
  for (let i = 0; i < 30; i++) {
    const r = await call('/_inbox/api/v1/search?query=' + encodeURIComponent(`to:"${to}"`));
    const hit = (r.json?.messages || []).find(m => m.Subject.includes(ticket) && m.Subject.includes('Re:'));
    if (hit) return (await call('/_inbox/api/v1/message/' + encodeURIComponent(hit.ID))).json;
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('Brak odpowiedzi w skrzynce stagingu');
}

test('zgłoszenie, odpowiedź z załącznikiem, kosz', async ({page}) => {
  // Zgłoszony błąd: style w treści naruszające CSP panelu. Skrypt Web Analytics wstrzykiwany przez Cloudflare
  // (beacon) znika po operacji „panel” z Cache-Control no-transform (do zgody właściciela, zmienia też produkcję).
  const csp = [];
  page.on('console', m => { if (/inline style|style-src/i.test(m.text())) csp.push(m.text()); });
  const form = await fn('/contact', {email: author, subject: 'Panel ' + RUN, body: 'Zgłoszenie testowe panelu admina ' + RUN, lang: 'en'});
  expect(form.json?.ok, JSON.stringify(form.json)).toBe(true);
  const ticket = form.json.ticket_number;
  await page.goto('/');
  await expect(page.getByTestId('env')).toHaveText('staging');
  await page.getByTestId('mail-search').locator('input').fill(author);
  await expect(page.getByTestId('message-row').filter({hasText: ticket})).toHaveCount(0);
  await page.getByTestId('show-excluded').getByRole('checkbox').check();
  const row = page.getByTestId('message-row').filter({hasText: ticket});
  await expect(row).toHaveCount(1);
  await expect(row).toHaveClass(/unread/);
  await row.click();
  await expect(page.getByTestId('message-pane')).toContainText('Zgłoszenie testowe panelu admina ' + RUN);
  await page.screenshot({path: `${OUT}/skrzynka.png`});
  await page.locator('.mail-ticket').first().click();
  const rep = page.getByTestId('report-pane');
  await expect(rep).toContainText(ticket);
  await rep.getByTestId('report-reply').click();
  await expect(page.getByTestId('compose-to')).toHaveValue(author);
  await page.getByTestId('compose-body').fill('Odpowiedź z panelu ' + RUN);
  await page.getByTestId('compose-file').setInputFiles({name: 'notatka ż.txt', mimeType: 'text/plain', buffer: Buffer.from('plik ' + RUN)});
  // Pierwszy zapis po starcie stagingu zakłada zasobnik i budzi Storage: dłuższe czekanie, błąd z komunikatu.
  await expect(page.getByTestId('compose-pane')).toContainText('notatka ż.txt', {timeout: 30_000});
  await page.screenshot({path: `${OUT}/odpowiedz.png`});
  await page.getByTestId('compose-send').click();
  await expect(page.getByTestId('toast')).toContainText('Wysłano (inbox)');
  await expect(page.getByTestId('thread-message')).toHaveCount(2);
  await expect(page.getByTestId('thread-message').last().getByTestId('attachment')).toContainText('notatka ż.txt');
  // HTML odpowiedzi w ramce z /api/messages/html: własna polityka funkcji, bez błędów CSP panelu.
  await expect(page.getByTestId('thread-message').last().frameLocator('[data-testid="mail-html"]').locator('body'))
    .toContainText('Odpowiedź z panelu ' + RUN);
  expect(csp).toEqual([]);
  await page.screenshot({path: `${OUT}/zgloszenie.png`});
  // Prawdziwy mail w skrzynce stagingu: numer w temacie, Reply-To i nadawca contact-test@, załącznik, stopka po angielsku.
  const mail = await mailbox(author, ticket);
  mails.push(mail.ID);
  expect(mail.ReplyTo?.[0]?.Address).toBe('contact-test@verseon.app');
  expect(mail.From?.Address).toBe('contact-test@verseon.app');
  expect(mail.Attachments?.map(a => a.FileName)).toEqual(['notatka ż.txt']);
  expect(mail.Text).toContain('Odpowiedź z panelu ' + RUN);
  expect(mail.HTML).toContain('Reply to this message');
  // Pobranie załącznika krótkotrwałym linkiem z panelu (prawdziwy plik z zasobnika Storage, sesja Access przeglądarki).
  const sent = await (await page.request.get('/api/messages?filter=sent&excluded=1')).json();
  const out = sent.rows.find(r => r.to_email === author);
  expect(out?.attachments).toBe(1);
  const detail = await (await page.request.get('/api/messages/detail?id=' + out.id)).json();
  const link = await (await page.request.get('/api/attachments/link?id=' + detail.attachments[0].id)).json();
  const file = await page.request.get(link.url + '&download=1');
  expect(file.status()).toBe(200);
  expect(file.headers()['content-disposition']).toMatch(/^attachment;/);
  expect(await file.text()).toBe('plik ' + RUN);
  expect((await page.request.get(link.url.replace(/sig=[0-9a-f]+/, 'sig=' + '0'.repeat(64)))).status()).toBe(403);
  await rep.getByTestId('report-toggle').click();
  await expect(rep).toContainText('zamknięte');
  // Kosz: wiadomości testu do kosza i usunięcie na zawsze (z plikami).
  for (const folder of ['inbox', 'sent']) {
    await page.getByTestId('folder-' + folder).click();
    await page.getByTestId('mail-search').locator('input').fill(author);
    const mine = page.getByTestId('message-row').filter({hasText: author});
    // Jedna wiadomość testu w każdym folderze: zgłoszenie w odebranych, odpowiedź w wysłanych.
    await expect(mine).toHaveCount(1);
    await mine.first().click();
    await page.getByTestId('trash').click();
    await expect(page.getByTestId('toast')).toContainText('kosza');
    await expect(mine).toHaveCount(0);
  }
  await page.getByTestId('folder-trash').click();
  await page.getByTestId('mail-search').locator('input').fill(author);
  const trashed = page.getByTestId('message-row').filter({hasText: author});
  await expect(trashed).toHaveCount(2);
  for (let n = 2; n > 0; n--) {
    await trashed.first().click();
    await page.getByTestId('delete').click();
    await page.getByTestId('dialog').getByRole('button', {name: 'Usuń'}).click();
    await expect(page.getByTestId('toast')).toContainText('Usunięto');
    await expect(trashed).toHaveCount(n - 1);
  }
});

test('wykluczenia: wzorce testów automatyczne, własny wzorzec dodany i usunięty', async ({page}) => {
  await page.goto('/?tab=exclusions');
  const rows = page.getByTestId('exclusion-row');
  await expect(rows.filter({hasText: 'panel-*@test.verseon.app'})).toContainText('automatyczne');
  const own = `wykl-${RUN}@test.verseon.app`;
  await page.getByTestId('exclusion-pattern').fill(own);
  await page.getByTestId('exclusion-add').click();
  await expect(rows.filter({hasText: own})).toHaveCount(1);
  await page.screenshot({path: `${OUT}/wykluczenia.png`});
  await rows.filter({hasText: own}).getByTestId('exclusion-remove').click();
  await expect(rows.filter({hasText: own})).toHaveCount(0);
});

test('ustawienia maili: dostawcy, licznik i zapis', async ({page}) => {
  await page.goto('/?tab=settings');
  const inbox = page.getByTestId('provider-inbox');
  await expect(inbox).toContainText('gotowy');
  await expect(inbox).toContainText(/dziś \d+ \/ \d+/);
  await page.screenshot({path: `${OUT}/ustawienia.png`, fullPage: true});
  const limit = page.getByLabel('Limit dzienny ZeptoMail');
  const before = await limit.inputValue();
  await limit.fill(String(Number(before) + 1));
  await page.getByTestId('settings-save').click();
  await expect(page.getByTestId('toast')).toContainText('Zapisano');
  await page.reload();
  await expect(page.getByLabel('Limit dzienny ZeptoMail')).toHaveValue(String(Number(before) + 1));
  await page.getByLabel('Limit dzienny ZeptoMail').fill(before);
  await page.getByTestId('settings-save').click();
  await expect(page.getByTestId('toast')).toContainText('Zapisano');
});

test('logi: wpisy wysyłek, filtr poziomu', async ({page}) => {
  await page.goto('/?tab=logs');
  await expect(page.getByTestId('log-row').first()).toBeVisible();
  await page.getByTestId('log-level').getByText('Info').click();
  await expect(page.locator('[data-testid="log-row"]:not([data-level="info"])')).toHaveCount(0);
  await page.screenshot({path: `${OUT}/logi.png`});
});

test('powiadomienia: klucz VAPID środowiska, service worker, manifest i okno', async ({page}) => {
  // Zapis urządzenia i wysyłkę sprawdza próba funkcji serwera (atrapa usługi push); tu wdrożenie panelu i klucz stagingu.
  await page.goto('/');
  const key = await page.request.get('/api/push/key');
  expect((await key.json()).key).toHaveLength(87);
  expect((await page.request.get('/sw.js')).status()).toBe(200);
  expect((await page.request.get('/manifest.json')).status()).toBe(200);
  await page.getByTestId('push-open').click();
  const status = page.getByTestId('push-status');
  await expect(status).not.toHaveText('Sprawdzanie…', {timeout: 15000});
  await expect(status).not.toHaveText(/nie są skonfigurowane/);
  await page.screenshot({path: `${OUT}/admin-powiadomienia.png`});
});
