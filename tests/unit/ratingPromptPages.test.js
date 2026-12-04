import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Prośba o ocenę tylko na spokojnych stronach (decyzja użytkownika 2026-11-27):
// listy i Konto -- nigdy w edytorach, Control, ankiecie w toku ani przy głosowaniu.
const src = readFileSync(new URL("../../web/shared/js/core/rating-system.js", import.meta.url), "utf8");
const pageInit = readFileSync(new URL("../../web/shared/js/core/page-init.js", import.meta.url), "utf8");
const pages = new Set(JSON.parse(src.match(/RATING_PROMPT_PAGES = new Set\((\[[^\]]*\])\)/)[1]));

test("prośba o ocenę: tylko listy i Konto", () => {
  assert.deepEqual([...pages].sort(), ["account", "bases", "games", "logoEditor", "marketplace", "tasks"]);
  for (const busy of ["control", "editor", "gameSettings", "baseExplorer", "polls", "manual", "privacy", "connectDevice"]) {
    assert.equal(pages.has(busy), false, busy);
  }
});

test("prośba o ocenę: initPage podaje stronę, pokazanie i wybór są zapisywane", () => {
  assert.match(pageInit, /showAccountNotices\(user, id\)/);
  assert.match(pageInit, /initRatingSystem\(user, \{ page \}\)/);
  assert.match(src, /logPrompt\("shown", page/);
  for (const outcome of ["sent", "never", "later", "closed"]) assert.match(src, new RegExp(`"${outcome}"`));
});

// Udana chwila (decyzja użytkownika 2026-12-04): koniec gry w Control,
// zatwierdzone wyniki ankiety; bez niej zapas po 7 dniach.
test("udana chwila: znacznik zapisany, odczytany, przeterminowany i usunięty", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const m = await import("../../web/shared/js/core/rating-moment.js");
  assert.equal(m.readRatingMoment(), null);
  m.markRatingMoment("nonsense");
  assert.equal(m.readRatingMoment(), null);
  m.markRatingMoment("game");
  assert.equal(m.readRatingMoment()?.kind, "game");
  m.markRatingMoment("poll");
  assert.equal(m.readRatingMoment()?.kind, "poll");
  const day = 24 * 60 * 60 * 1000;
  assert.equal(m.readRatingMoment(Date.now() + (m.RATING_MOMENT_MAX_AGE_DAYS + 1) * day), null);
  m.clearRatingMoment();
  assert.equal(m.readRatingMoment(), null);
  delete globalThis.localStorage;
});

test("udana chwila: Control i ankiety ją zaznaczają, prośba liczy 2 albo 7 dni", () => {
  const ui = readFileSync(new URL("../../web/control/js/ui.js", import.meta.url), "utf8");
  const polls = readFileSync(new URL("../../web/polls/js/polls.js", import.meta.url), "utf8");
  assert.match(ui, /s === "r_gameEnd"\) \{ markRatingMoment\("game"\)/);
  assert.match(ui, /s === "f_end"\) \{ markRatingMoment\("game"\)/);
  assert.match(polls, /tallyActive = false;\n\s*markRatingMoment\("poll"\)/);
  assert.match(src, /RATING_FIRST_AFTER_DAYS = 2;/);
  assert.match(src, /RATING_FALLBACK_AFTER_DAYS = 7;/);
  assert.match(src, /moment \? RATING_FIRST_AFTER_DAYS : RATING_FALLBACK_AFTER_DAYS/);
  assert.match(src, /clearRatingMoment\(\);\n\s*await showRatingModal/);
  assert.match(src, /logPrompt\("shown", page, \{ trigger \}\)/);
});
