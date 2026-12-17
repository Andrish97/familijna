// Konta i maile konta na prawdziwym stagingu: rejestracja, logowanie nazwą, reset hasła,
// zmiana adresu, usunięcie konta. Maile wysyła funkcja kont (hak GoTrue) do skrzynki stagingu.
// Uruchamia prywatny workflow „VerseOn · testy stagingu”; lokalnie bez tokenu Access testy są pomijane.
import assert from 'node:assert/strict';
import {after, describe, test} from 'node:test';
import {call, ciEmail, configured, deleteMails, fn, login, password, RUN, siteLink, verify, waitMail} from './lib.mjs';

const mails = [];
after(() => deleteMails(mails));

describe('konta na stagingu', {skip: configured ? false : 'brak tokenu Access (CI_ACCESS_ID/SECRET)'}, () => {
  const email = ciEmail('a1'), pass = password(), username = 'ci_' + RUN.slice(-10).replace(/[^a-z0-9]/g, '');
  let token, current = pass;

  test('rejestracja z nazwą bez potwierdzenia i logowanie nazwą', async () => {
    const r = await fn('/auth/signup', {email, password: pass, username, lang: 'pl'});
    assert.equal(r.status, 200, 'rejestracja: ' + JSON.stringify(r.json));
    const ok = await fn('/auth/login', {login: username.toUpperCase(), password: pass});
    assert.equal(ok.status, 200, 'logowanie nazwą: ' + JSON.stringify(ok.json));
    assert(ok.json.session?.access_token);
    const bad = await fn('/auth/login', {login: username, password: pass + 'x'});
    assert.equal(bad.json?.error, 'invalid_credentials');
    assert.equal((await login(email, pass)).status, 200, 'logowanie adresem');
  });

  test('CAPTCHA wymagana, bezpośrednie logowanie i rejestracja w GoTrue zamknięte', async () => {
    assert.equal((await fn('/auth/login', {login: username, password: pass, captcha_token: ''})).json?.error, 'captcha_required');
    assert.equal((await fn('/auth/login', {login: username, password: pass, captcha_token: 'zly-token'})).json?.error, 'captcha_failed');
    for (const path of ['/auth/v1/token?grant_type=password', '/auth/v1/signup', '/auth/v1/recover']) {
      const r = await call(path, {method: 'POST', body: {email, password: pass}});
      assert.equal(r.status, 404, path + ': ' + r.status);
    }
  });

  test('reset hasła: link /login/reset/, jednorazowy, powiadomienie o zmianie', async () => {
    const since = Date.now(), next = password();
    const r = await fn('/auth/reset', {login: email, lang: 'pl'});
    assert.equal(r.json?.sent, true, 'reset: ' + JSON.stringify(r.json));
    const mail = await waitMail(email, {after: since});
    mails.push(mail.id);
    const url = siteLink(mail, '/login/reset/');
    assert.equal(url.searchParams.get('type'), 'recovery');
    const v = await verify(url);
    assert.equal(v.status, 200, 'weryfikacja: ' + v.status);
    const t1 = Date.now();
    const upd = await call('/auth/v1/user', {method: 'PUT', token: v.json.access_token, body: {password: next}});
    assert.equal(upd.status, 200, 'zmiana hasła: ' + upd.status);
    const notice = await waitMail(email, {after: t1});
    mails.push(notice.id);
    assert.equal((await login(email, pass)).status, 400, 'stare hasło nadal działa');
    const ok = await login(email, next);
    assert.equal(ok.status, 200, 'nowe hasło nie działa');
    assert.notEqual((await verify(url)).status, 200, 'link resetu działa drugi raz');
    token = ok.json.access_token;
    current = next;
  });

  test('zmiana adresu: link tylko na nowy, powiadomienie na stary', async () => {
    const next = ciEmail('a2'), since = Date.now();
    const upd = await call('/auth/v1/user', {method: 'PUT', token, body: {email: next}});
    assert.equal(upd.status, 200, 'zmiana adresu: ' + upd.status);
    const toNew = await waitMail(next, {after: since});
    mails.push(toNew.id);
    const url = siteLink(toNew, '/login/confirm/');
    assert.equal(url.searchParams.get('type'), 'email_change');
    const toOld = await waitMail(email, {after: since});
    mails.push(toOld.id);
    assert.doesNotMatch(toOld.html, /token_hash/, 'stary adres dostał link zatwierdzenia');
    const v = await verify(url);
    assert.equal(v.status, 200, 'weryfikacja: ' + v.status);
    assert.equal((await login(next, current)).status, 200, 'logowanie nowym adresem');
    assert.equal((await login(email, current)).status, 400, 'stary adres nadal loguje');
  });

  test('usunięcie konta po potwierdzeniu hasłem', async () => {
    const re = await fn('/auth/reauth', {password: current}, token);
    assert.equal(re.status, 200, 'potwierdzenie: ' + JSON.stringify(re.json));
    const del = await fn('/delete-account', {}, re.json.session.access_token);
    assert.deepEqual(del.json, {ok: true});
    assert.equal((await fn('/auth/login', {login: username, password: current})).json?.error, 'invalid_credentials');
  });
});
