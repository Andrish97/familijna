/* global fetch, AbortSignal, setTimeout */
// Testy na prawdziwym stagingu (trasy CI za Cloudflare Access).
// Token Access przebiegu tworzy prywatny workflow „VerseOn · testy stagingu” (CI_ACCESS_ID/SECRET).
// Konta: wyłącznie ci+<przebieg>-<znacznik>@test.verseon.app. Serwer usuwa je przy starcie
// (starsze niż godzina) i przy zatrzymaniu stagingu. Poczta nie wychodzi poza serwer: Auth
// wysyła do lokalnej skrzynki stagingu, a testy czytają ją przez /_inbox (za Access).
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';

export const API = process.env.STAGING_API || 'https://api-test.verseon.app';
export const SITE = process.env.STAGING_SITE || 'https://test.verseon.app';
const {CI_ACCESS_ID: id, CI_ACCESS_SECRET: secret} = process.env;
export const configured = Boolean(id && secret);
// W workflow stagingu brak tokenu to błąd, nie pominięcie.
if (process.env.VERSEON_STAGING_REQUIRED && !configured) throw new Error('Brak tokenu Access przebiegu');
export const RUN = (process.env.GITHUB_RUN_ID || randomBytes(4).toString('hex')).toLowerCase();
const access = () => ({'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret});

export const ciEmail = tag => `ci+${RUN}-${tag}@test.verseon.app`;
export const password = () => 'Ci-' + randomBytes(12).toString('base64url');

/** Zapytanie do stagingu z tokenem Access; bez śledzenia przekierowań. Zerwane połączenia ponawia. */
export async function call(path, {method = 'GET', body, token, headers = {}} = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(API + path, {method, redirect: 'manual', signal: AbortSignal.timeout(20000),
        headers: {...(path.startsWith('/_ci/') || path.startsWith('/_inbox/') ? access() : {}), ...(body ? {'Content-Type': 'application/json'} : {}), ...(token ? {Authorization: 'Bearer ' + token} : {}), ...headers},
        body: body ? JSON.stringify(body) : undefined});
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { /* nie-JSON */ }
      return {status: res.status, json, location: res.headers.get('location') || ''};
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
  }
}

/** Token testowy Cloudflare Turnstile: staging przyjmuje go zamiast rozwiązanego wyzwania (tylko automaty). */
export const CAPTCHA = 'XXXX.DUMMY.TOKEN.XXXX';
const CAPTCHA_ROUTES = ['/auth/login', '/auth/signup', '/auth/reset', '/auth/resend', '/contact'];

/** Logowanie hasłem przez funkcje kont (bezpośredni /auth/v1/token przyjmuje tylko odświeżenie sesji). */
export async function login(email, pass) {
  const r = await fn('/auth/login', {login: email, password: pass});
  return {...r, json: r.json?.session || r.json};
}

/** Czeka na wiadomość do adresu, nowszą niż `after`; zwraca {id, subject, html}. */
export async function waitMail(to, {after = 0, timeout = 30000} = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const r = await call('/_inbox/api/v1/search?query=' + encodeURIComponent(`to:"${to}"`));
    assert.equal(r.status, 200, 'skrzynka: ' + r.status);
    const hit = (r.json.messages || []).filter(m => Date.parse(m.Created) >= after - 2000)
      .sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created))[0];
    if (hit) {
      const m = await call('/_inbox/api/v1/message/' + encodeURIComponent(hit.ID));
      assert.equal(m.status, 200);
      return {id: hit.ID, subject: m.json.Subject || '', html: m.json.HTML || '', text: m.json.Text || ''};
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('Brak maila do ' + to);
}

/** Funkcje kont stagingu (API logowania, usuwanie konta). */
export const fn = (path, body, token) => call('/_ci/functions/v1' + path, {method: 'POST', token,
  body: CAPTCHA_ROUTES.includes(path) && !('captcha_token' in (body ?? {})) ? {...body, captcha_token: CAPTCHA} : body ?? {}});

/** Link z maila konta: strona stagingu /login/confirm/ albo /login/reset/ z token_hash. */
export function siteLink(mail, path) {
  const src = (mail.html || mail.text).replace(/&amp;/g, '&');
  const m = src.match(/https:\/\/[^\s"'<>]+\/login\/[a-z]+\/\?[^\s"'<>]+/);
  assert(m, 'Brak linku konta w mailu: ' + mail.subject);
  const url = new URL(m[0]);
  assert.equal(url.origin, SITE, 'Link prowadzi poza stronę stagingu');
  assert.equal(url.pathname, path);
  assert(url.searchParams.get('token_hash'), 'brak token_hash');
  return url;
}

/** Zatwierdza link tak jak strona: POST /auth/v1/verify z token_hash. */
export const verify = url => call('/auth/v1/verify', {method: 'POST',
  body: {type: url.searchParams.get('type'), token_hash: url.searchParams.get('token_hash')}});

export async function deleteMails(ids) {
  if (ids.length) await call('/_inbox/api/v1/messages', {method: 'DELETE', body: {IDs: ids}});
}
