/* global fetch, AbortSignal, setTimeout, URLSearchParams */
// Testy na prawdziwym stagingu (api-test.verseon.app za Cloudflare Access).
// Token Access przebiegu tworzy prywatny workflow „VerseOn · API stagingu” (CI_ACCESS_ID/SECRET).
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
        headers: {...access(), ...(body ? {'Content-Type': 'application/json'} : {}), ...(token ? {Authorization: 'Bearer ' + token} : {}), ...headers},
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

export async function signUp(email, pass) {
  const r = await call('/auth/v1/signup', {method: 'POST', body: {email, password: pass}});
  assert.equal(r.status, 200, 'rejestracja: ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json;
}

export async function login(email, pass) {
  return call('/auth/v1/token?grant_type=password', {method: 'POST', body: {email, password: pass}});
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

/** Link weryfikacyjny Auth z treści maila. */
export function verifyLink(mail) {
  const src = (mail.html || mail.text).replace(/&amp;/g, '&');
  const m = src.match(/https:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/);
  assert(m, 'Brak linku weryfikacji w mailu: ' + mail.subject);
  const url = new URL(m[0]);
  assert.equal(url.origin, API, 'Link prowadzi poza API stagingu');
  return url;
}

/** Otwiera link weryfikacji; zwraca parametry z fragmentu przekierowania (access_token, type…). */
export async function openVerify(url) {
  const r = await call(url.pathname + url.search);
  assert([302, 303].includes(r.status), 'weryfikacja: ' + r.status);
  const target = new URL(r.location);
  assert.equal(target.origin, SITE, 'Przekierowanie poza stronę stagingu: ' + target.origin);
  return Object.fromEntries(new URLSearchParams(target.hash.slice(1)));
}

export async function deleteMails(ids) {
  if (ids.length) await call('/_inbox/api/v1/messages', {method: 'DELETE', body: {IDs: ids}});
}
