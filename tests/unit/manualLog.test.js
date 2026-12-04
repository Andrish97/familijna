import { test } from "node:test";
import assert from "node:assert/strict";

const { entrySource, manualVisitor, isBot } = await import("../../web/manual/js/manual-log.js");

test("entrySource: strona z ?ret=, bez ret — direct, obca ścieżka — other", () => {
  const at = (ret) => `https://www.familijna.app/manual/?ch=9${ret == null ? "" : `&ret=${encodeURIComponent(ret)}`}#s-9-2`;
  assert.equal(entrySource(at(null)), "direct");
  assert.equal(entrySource(at("/games/")), "games");
  assert.equal(entrySource(at("/games/editor/?id=1&ret=%2Fgames%2F")), "editor");
  assert.equal(entrySource(at("/control/?id=abc")), "control");
  assert.equal(entrySource(at("/bases/explorer/")), "base-explorer");
  assert.equal(entrySource(at("/polls/vote/?t=1")), "other");
  assert.equal(entrySource(at("/nieznana/")), "other");
  assert.equal(entrySource("nie adres"), "direct");
});

test("manualVisitor: trwały identyfikator, testy z prefiksem e2e-", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const a = manualVisitor(storage, false);
  assert.match(a, /^[0-9a-f]{24}$/);
  assert.equal(manualVisitor(storage, false), a);
  assert.equal(manualVisitor(storage, true), `e2e-${a}`);
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => {} };
  assert.match(manualVisitor(broken, false), /^[0-9a-f]{24}$/);
});

test("isBot: roboty wyszukiwarek i przeglądarka bez okna nic nie wysyłają", () => {
  assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(isBot("Mozilla/5.0 HeadlessChrome/120"), true);
  assert.equal(isBot("Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36"), false);
});
