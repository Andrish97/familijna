import { test } from "node:test";
import assert from "node:assert/strict";

const { sitePage, loadBucket, entrySourceOf, siteVisitor, isBot } = await import("../../web/shared/js/core/site-metrics.js");
const { activityPage } = await import("../../web/shared/js/core/activity.js");

test("sitePage: klucze stron, urządzenia gry pominięte", () => {
  assert.equal(sitePage("/"), "home");
  assert.equal(sitePage("/games/editor/"), "editor");
  assert.equal(sitePage("/logos/editor/draw/"), "logo");
  assert.equal(sitePage("/polls/vote/points/"), "polls-vote");
  assert.equal(sitePage("/mails/"), "mail");
  assert.equal(sitePage("/connect/tv/"), "connect-device");
  assert.equal(sitePage("/control/"), "control");
  assert.equal(sitePage("/control/display/"), null);
  assert.equal(sitePage("/control/buzzer/"), null);
  assert.equal(sitePage("/cos-innego/"), "other");
});

test("activityPage: strony logo liczą się jako logo (wcześniej „logos” poza listą)", () => {
  assert.equal(activityPage("/logos/"), "logo");
  assert.equal(activityPage("/logos/editor/text/"), "logo");
});

test("loadBucket: przedziały czasu ładowania", () => {
  assert.equal(loadBucket(120), "le500");
  assert.equal(loadBucket(1000), "le1000");
  assert.equal(loadBucket(1001), "le1500");
  assert.equal(loadBucket(9000), "le15000");
  assert.equal(loadBucket(20000), "gt15000");
});

test("entrySourceOf: skąd przyszła osoba", () => {
  const at = (path, ref = "") => entrySourceOf(`https://www.familijna.app${path}`, ref);
  assert.equal(at("/?src=mail"), "mail");
  assert.equal(at("/go/?t=1"), "qr");
  assert.equal(at("/snake/?qr=abc"), "qr");
  assert.equal(at("/polls/vote/text/?k=1"), "invite");
  assert.equal(at("/mails/?m=1"), "invite");
  assert.equal(at("/", "https://www.google.com/"), "search");
  assert.equal(at("/", "https://duckduckgo.com/"), "search");
  assert.equal(at("/", "https://l.facebook.com/l.php"), "social");
  assert.equal(at("/", "https://t.co/abc"), "social");
  assert.equal(at("/", "https://poczta.onet.pl/"), "mail");
  assert.equal(at("/", "https://mail.google.com/"), "mail");
  assert.equal(at("/", "https://www.onet.pl/"), "search");
  assert.equal(at("/", "https://blog.example.com/wpis"), "link");
  assert.equal(at("/", "https://www.familijna.app/games/"), "direct");
  assert.equal(at("/"), "direct");
});

test("siteVisitor i roboty", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const id = siteVisitor(storage, false);
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal(siteVisitor(storage, true), `e2e-${id}`);
  assert.equal(isBot("Googlebot/2.1"), true);
  assert.equal(isBot("Mozilla/5.0 (iPhone) Safari"), false);
});
