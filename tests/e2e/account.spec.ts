// Strony kont na buildzie apps/web z atrapą API stagingu i Turnstile (bez sieci).
import {expect, test, type Page, type Route} from '@playwright/test';

const API = 'https://api-test.verseon.app';
const SESSION = {access_token: 'at', refresh_token: 'rt', expires_in: 3600, token_type: 'bearer'};
// Jak prawdziwy widżet: po reset() wydaje nowy token.
const TURNSTILE = `window.__ts = []; const opts = {};
window.turnstile = {
  render(el, o) { window.__ts.push({action: o.action, language: o.language, theme: o.theme, sitekey: o.sitekey}); const id = 'w' + window.__ts.length; opts[id] = o; setTimeout(() => o.callback('tok'), 10); return id; },
  reset(id) { setTimeout(() => opts[id] && opts[id].callback('tok'), 10); }, remove(id) { delete opts[id]; },
};`;

type Calls = {path: string; body: Record<string, unknown>}[];
async function backend(page: Page, {busyElsewhere = false} = {}) {
  const calls: Calls = [];
  const state = {username: 'jan', email: 'jan@example.com', newEmail: null as string | null, busy: busyElsewhere};
  await page.route('https://challenges.cloudflare.com/**', r => r.fulfill({contentType: 'text/javascript', body: TURNSTILE}));
  await page.route(API + '/**', async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const body = req.postData() ? JSON.parse(req.postData()!) : {};
    calls.push({path: url.pathname + url.search, body});
    const json = (data: unknown, status = 200) => route.fulfill({status, contentType: 'application/json', body: JSON.stringify(data)});
    switch (`${req.method()} ${url.pathname}`) {
      case 'POST /functions/v1/auth/login':
        if (body.captcha_token !== 'tok') return json({ok: false, error: 'captcha_required'}, 400);
        return body.password === 'Dobre-haslo-1' ? json({ok: true, session: SESSION}) : json({ok: false, error: 'invalid_credentials'}, 400);
      case 'POST /functions/v1/auth/signup': return json({ok: true, confirmed: false});
      case 'POST /functions/v1/auth/reset': return json({ok: true, sent: true});
      case 'POST /functions/v1/auth/reauth':
        return body.password === 'Dobre-haslo-1' ? json({ok: true, session: SESSION}) : json({ok: false, error: 'invalid_credentials'}, 400);
      case 'POST /functions/v1/delete-account': return json({ok: true});
      case 'POST /functions/v1/contact':
        if (body.captcha_token !== 'tok') return json({ok: false, error: 'captcha_required'}, 400);
        return json({ok: true, ticket_number: 'TICKET-2026-0007', confirmation: true});
      case 'POST /auth/v1/verify': return String(body.token_hash).startsWith('a') ? json(SESSION) : json({error_code: 'otp_expired'}, 403);
      case 'POST /auth/v1/logout': return route.fulfill({status: 204});
      case 'GET /auth/v1/user': return json({id: 'u1', email: state.email, new_email: state.newEmail});
      case 'PUT /auth/v1/user': if (body.email) state.newEmail = String(body.email); return json({id: 'u1', email: state.email});
      case 'GET /rest/v1/profiles': return json([{username: state.username, email: state.email, language: 'pl'}]);
      case 'PATCH /rest/v1/profiles': return route.fulfill({status: 204});
      case 'POST /rest/v1/rpc/account_set_username': state.username = String(body.p_username); return json({ok: true, username: body.p_username});
      case 'POST /rest/v1/rpc/initiate_email_change_intent': return route.fulfill({status: 204});
      case 'POST /rest/v1/rpc/cancel_my_email_change': state.newEmail = null; return json(true);
      case 'POST /rest/v1/rpc/session_claim':
        if (state.busy && !body.p_takeover) return json({ok: false, error: 'session_active_elsewhere', client: 'desktop', device: 'VerseOn · Windows', since: '2026-12-16T10:00:00Z'});
        state.busy = false;
        return json({ok: true, took_over: !!body.p_takeover});
      case 'POST /rest/v1/rpc/session_heartbeat': return json({ok: true});
      case 'POST /rest/v1/rpc/session_release': return json(true);
      default: return json({error: 'not_found'}, 404);
    }
  });
  return calls;
}

test('logowanie: CAPTCHA z językiem i motywem, zły i dobry wynik, przejście do konta', async ({page}) => {
  const calls = await backend(page);
  await page.emulateMedia({colorScheme: 'light'});
  await page.goto('/login/?lang=en&next=/account/');
  await expect(page.getByTestId('login-page')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => page.evaluate(() => (window as unknown as {__ts: unknown[]}).__ts.at(-1))).toMatchObject({action: 'login', language: 'en', theme: 'light'});
  await page.getByTestId('login-name').fill('jan');
  await page.getByTestId('password').fill('zle');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('auth-error')).toHaveText('Wrong username, email or password.');
  await page.getByTestId('password').fill('Dobre-haslo-1');
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/account\/$/);
  await expect(page.getByTestId('account-who')).toContainText('jan');
  expect(calls.filter(c => c.path === '/functions/v1/auth/login').every(c => c.body.captcha_token === 'tok')).toBe(true);
});

test('rejestracja i przypomnienie hasła', async ({page}) => {
  const calls = await backend(page);
  await page.goto('/login/?next=/account/');
  await page.getByTestId('to-signup').click();
  await page.getByTestId('signup-email').fill('nowy@example.com');
  await page.getByTestId('signup-username').fill('nowy_1');
  await page.getByTestId('password').fill('Dobre-haslo-1');
  await page.getByTestId('password2').fill('Inne-haslo-1');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('auth-error')).toHaveText('Hasła się różnią.');
  await page.getByTestId('password2').fill('Dobre-haslo-1');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('auth-info')).toContainText('nowy@example.com');
  expect(calls.find(c => c.path === '/functions/v1/auth/signup')?.body).toMatchObject({email: 'nowy@example.com', username: 'nowy_1', lang: 'pl', captcha_token: 'tok'});
  await page.getByTestId('to-login').click();
  await page.getByTestId('to-reset').click();
  await page.getByTestId('login-name').fill('nowy_1');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('auth-info')).toContainText('link');
});

test('link z maila: potwierdzenie, link zużyty i nowe hasło', async ({page}) => {
  await backend(page);
  await page.goto('/login/confirm/?token_hash=' + 'a'.repeat(40) + '&type=email_change&to=nowy%40example.com');
  await expect(page.getByTestId('confirm-ok')).toContainText('nowy@example.com');
  await expect(page).not.toHaveURL(/token_hash/);
  await page.goto('/login/confirm/?token_hash=' + 'b'.repeat(40) + '&type=signup');
  await expect(page.getByTestId('confirm-invalid')).toBeVisible();
  await page.goto('/login/reset/?token_hash=' + 'a'.repeat(40) + '&type=recovery');
  await page.getByTestId('new-password').fill('Nowe-haslo-12');
  await page.getByTestId('new-password2').fill('Nowe-haslo-12');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('reset-ok')).toBeVisible();
});

test('ustawienia konta: nazwa, adres z anulowaniem, hasło, usunięcie', async ({page}) => {
  const calls = await backend(page);
  await page.goto('/login/?next=/account/');
  await page.getByTestId('login-name').fill('jan');
  await page.getByTestId('password').fill('Dobre-haslo-1');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('account-page')).toBeVisible();
  await page.getByTestId('username').fill('jan_2');
  await page.getByTestId('save-username').click();
  await expect(page.getByTestId('username-msg')).toHaveText('Zapisano');
  await page.getByTestId('email-new').fill('nowy@example.com');
  await page.getByTestId('email-change').click();
  await expect(page.getByTestId('email-pending')).toContainText('nowy@example.com');
  await page.getByTestId('email-cancel').click();
  await expect(page.getByTestId('email-pending')).toHaveCount(0);
  await page.getByTestId('pass-current').fill('zle');
  await page.getByTestId('pass-new').fill('Nowe-haslo-12');
  await page.getByTestId('pass-new2').fill('Nowe-haslo-12');
  await page.getByTestId('pass-save').click();
  await expect(page.getByTestId('pass-msg')).toHaveText('Obecne hasło jest nieprawidłowe.');
  await page.getByTestId('pass-current').fill('Dobre-haslo-1');
  await page.getByTestId('pass-save').click();
  await expect(page.getByTestId('pass-msg')).toContainText('Hasło zmienione');
  await page.getByTestId('delete-open').click();
  await page.getByTestId('delete-password').fill('Dobre-haslo-1');
  await page.getByTestId('delete-modal').getByRole('button', {name: 'Usuń na zawsze'}).click();
  await expect(page).toHaveURL(/\/login\/\?deleted=1$/);
  expect(calls.some(c => c.path === '/functions/v1/delete-account')).toBe(true);
});

test('bez sesji ustawienia odsyłają do logowania', async ({page}) => {
  await backend(page);
  await page.goto('/account/');
  await expect(page).toHaveURL(/\/login\/\?next=\/account\/$/);
});

test('jedna sesja: konto otwarte w aplikacji, przejęcie po zalogowaniu', async ({page}) => {
  const calls = await backend(page, {busyElsewhere: true});
  await page.goto('/login/?next=/account/');
  await page.getByTestId('login-name').fill('jan');
  await page.getByTestId('password').fill('Dobre-haslo-1');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('lease-busy')).toContainText('aplikacja VerseOn · VerseOn · Windows');
  await page.getByTestId('lease-takeover').click();
  await expect(page).toHaveURL(/\/account\/$/);
  await expect(page.getByTestId('account-page')).toBeVisible();
  expect(calls.filter(c => c.path === '/rest/v1/rpc/session_claim').map(c => c.body.p_takeover)).toEqual([false, true, false]);
});

test('jedna sesja w aplikacji web: konto otwarte gdzie indziej, przejęcie w aplikacji bez przeładowania', async ({page}) => {
  const calls = await backend(page, {busyElsewhere: true});
  await page.addInitScript(s => localStorage.setItem('verseon.session', s), JSON.stringify({...SESSION, expires_at: 4102444800}));
  await page.goto('/pl/app/');
  await expect(page.getByTestId('lease-busy')).toContainText('VerseOn · Windows');
  await page.getByTestId('lease-takeover').click();
  await expect(page.getByTestId('app-corner')).toBeVisible();
  expect(calls.filter(c => c.path === '/rest/v1/rpc/session_claim').map(c => c.body.p_takeover)).toEqual([false, true]);
});

test('okno kontaktu: zgłoszenie z CAPTCHA, numer i potwierdzenie mailem', async ({page}) => {
  const calls = await backend(page);
  await page.goto('/?lang=pl');
  await page.getByTestId('contact-link').click();
  const dialog = page.getByTestId('contact-dialog');
  await expect(dialog).toBeVisible();
  await page.getByTestId('contact-email').fill('anna@example.com');
  await page.getByTestId('contact-subject').fill('Pytanie');
  await page.getByTestId('contact-body').fill('Krótko');
  await dialog.getByRole('button', {name: 'Wyślij'}).click();
  await expect(dialog.locator('[role=alert]')).toBeVisible();
  await page.getByTestId('contact-body').fill('Jak dodać drugi ekran wyjścia?');
  await expect.poll(() => page.evaluate(() => (window as unknown as {__ts: {action: string}[]}).__ts.at(-1)?.action)).toBe('contact');
  await dialog.getByRole('button', {name: 'Wyślij'}).click();
  await expect(page.getByTestId('contact-sent')).toContainText('TICKET-2026-0007');
  await expect(page.getByTestId('contact-sent')).toContainText('anna@example.com');
  const sent = calls.filter(c => c.path === '/functions/v1/contact');
  expect(sent).toHaveLength(1);
  expect(sent[0]?.body).toMatchObject({email: 'anna@example.com', subject: 'Pytanie', lang: 'pl', captcha_token: 'tok'});
});

test('logowanie dla aplikacji desktopowej: sesja wraca na 127.0.0.1 i nie zostaje w przeglądarce', async ({page}) => {
  await backend(page);
  const state = 'S'.repeat(43);
  let back = '';
  await page.route('http://127.0.0.1:40123/**', r => { back = r.request().url(); return r.fulfill({contentType: 'text/html', body: '<p>ok</p>'}); });
  await page.goto(`/login/?desktop=40123&state=${state}&lang=pl`);
  await page.getByTestId('login-name').fill('jan');
  await page.getByTestId('password').fill('Dobre-haslo-1');
  await page.getByTestId('submit').click();
  await expect.poll(() => back).toContain(`http://127.0.0.1:40123/callback?state=${state}`);
  expect(page.url()).toContain('#refresh_token=rt');
  expect(await page.evaluate(() => localStorage.getItem('verseon.session'))).toBeNull();
});
