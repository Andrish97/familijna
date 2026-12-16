// Konta i maile konta na prawdziwym stagingu: rejestracja, reset hasła, zmiana adresu.
// Uruchamia prywatny workflow „VerseOn · API stagingu”; lokalnie bez tokenu Access testy są pomijane.
import assert from 'node:assert/strict';
import {after, describe, test} from 'node:test';
import {ciEmail, configured, deleteMails, login, openVerify, password, signUp, verifyLink, waitMail, call} from './lib.mjs';

const mails = [];
after(() => deleteMails(mails));

describe('konta na stagingu', {skip: configured ? false : 'brak tokenu Access (CI_ACCESS_ID/SECRET)'}, () => {
  test('rejestracja bez potwierdzenia i logowanie', async () => {
    const email = ciEmail('a1'), pass = password();
    const s = await signUp(email, pass);
    assert.equal(s.user?.email, email);
    const r = await login(email, pass);
    assert.equal(r.status, 200);
    assert(r.json.access_token);
    const bad = await login(email, pass + 'x');
    assert.equal(bad.status, 400);
  });

  test('reset hasła mailem', async () => {
    const email = ciEmail('r1'), pass = password(), next = password();
    await signUp(email, pass);
    const since = Date.now();
    const rec = await call('/auth/v1/recover', {method: 'POST', body: {email}});
    assert.equal(rec.status, 200, 'recover: ' + rec.status);
    const mail = await waitMail(email, {after: since});
    mails.push(mail.id);
    const params = await openVerify(verifyLink(mail));
    assert.equal(params.type, 'recovery');
    assert(params.access_token, 'brak sesji po linku');
    const upd = await call('/auth/v1/user', {method: 'PUT', token: params.access_token, body: {password: next}});
    assert.equal(upd.status, 200, 'zmiana hasła: ' + upd.status);
    assert.equal((await login(email, pass)).status, 400, 'stare hasło nadal działa');
    assert.equal((await login(email, next)).status, 200, 'nowe hasło nie działa');
    const reuse = await openVerify(verifyLink(mail)).catch(e => e);
    assert(reuse instanceof Error || !reuse.access_token, 'link resetu działa drugi raz');
  });

  test('zmiana adresu potwierdzana mailem', async () => {
    const email = ciEmail('e1'), next = ciEmail('e2'), pass = password();
    const s = await signUp(email, pass);
    const since = Date.now();
    const upd = await call('/auth/v1/user', {method: 'PUT', token: s.access_token, body: {email: next}});
    assert.equal(upd.status, 200, 'zmiana adresu: ' + upd.status);
    // Bezpieczna zmiana: link na nowy adres, a jeśli włączona — także na stary.
    const toNew = await waitMail(next, {after: since});
    mails.push(toNew.id);
    await openVerify(verifyLink(toNew));
    const toOld = await waitMail(email, {after: since, timeout: 8000}).catch(() => null);
    if (toOld) { mails.push(toOld.id); await openVerify(verifyLink(toOld)); }
    assert.equal((await login(next, pass)).status, 200, 'logowanie nowym adresem');
    assert.equal((await login(email, pass)).status, 400, 'stary adres nadal loguje');
  });
});
