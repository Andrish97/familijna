// Czat AI: ograniczenia gry (game_validate) przed wskazaniem/otwarciem akcji
// i przed zmianą ustawień — jak przyciski na stronie Moje gry.
import test from "node:test";
import assert from "node:assert/strict";
import guide from "../../web/shared/js/ai/tools/guide.js";
import knowledge from "../../web/shared/js/ai/tools/knowledge.js";
import gameSettings from "../../web/shared/js/ai/tools/game-settings.js";
import games from "../../web/shared/js/ai/tools/games.js";
import { blockedActions } from "../../web/shared/js/ai/tools/game-gate.js";

const DRAFT = "11111111-1111-4111-8111-111111111111";
const READY = "22222222-2222-4222-8222-222222222222";
const RULES = {
  [DRAFT]: { ok: true, play: { ok: false, code: "tooFewQuestions", params: { min: 10, count: 4 } }, edit: { ok: true }, readiness: [{ code: "tooFewQuestions" }] },
  [READY]: { ok: true, play: { ok: true }, edit: { ok: true } },
};
const tool = (list, name) => list.find((t) => t.name === name);
function ctx() {
  const calls = [];
  return {
    calls,
    db: {
      rpc: async (fn, args) => { calls.push(fn); return { data: fn === "game_validate" ? RULES[args.p_game_id] : { ok: true }, error: null }; },
      from: () => { const q = { select: () => q, eq: () => q, neq: () => q, order: () => q, then: (ok) => Promise.resolve({ data: [{ id: DRAFT, name: "G", type: "prepared", status: "draft", rules_state: RULES[DRAFT] }], error: null }).then(ok) }; return q; },
    },
    pointAt: async (x) => { calls.push("pointAt"); return { shown: true, ...x }; },
    navigateTo: (page, id) => { calls.push("navigate"); return `/${page}/?id=${id}`; },
    changed: () => {},
  };
}

test("show_on_page: ustawienia gry niespełniającej warunków — bez wskazania, z powodem; gotowa — wskazanie", async () => {
  const c = ctx();
  const r = await tool(guide, "show_on_page").run({ page: "games", place: "settings", id: DRAFT, text: "x" }, c);
  assert.equal(r.error, "not_available_for_this_game");
  assert.equal(r.reason_code, "tooFewQuestions");
  assert.ok(!c.calls.includes("pointAt"));
  const ok = await tool(guide, "show_on_page").run({ page: "games", place: "settings", id: READY, text: "x" }, c);
  assert.equal(ok.shown, true);
  // miejsce bez gry (np. zakładka) — bez sprawdzania reguł
  const c2 = ctx();
  await tool(guide, "show_on_page").run({ page: "games", place: "tab_prepared", text: "x" }, c2);
  assert.ok(!c2.calls.includes("game_validate"));
});

test("open_page: strona ustawień gry niespełniającej warunków się nie otwiera", async () => {
  const c = ctx();
  const r = await tool(knowledge, "open_page").run({ page: "gameSettings", id: DRAFT }, c);
  assert.equal(r.error, "not_available_for_this_game");
  assert.ok(!c.calls.includes("navigate"));
  assert.equal((await tool(knowledge, "open_page").run({ page: "editor", id: DRAFT }, c)).ok, true, "edycja dozwolona");
});

test("update/reset_game_settings: zablokowane dla gry niespełniającej warunków (bez zapisu)", async () => {
  const c = ctx();
  const r = await tool(gameSettings, "update_game_settings").run({ game_id: DRAFT, team_a_name: "A" }, c);
  assert.equal(r.error, "not_available_for_this_game");
  assert.ok(!c.calls.includes("game_settings_save"));
  assert.equal((await tool(gameSettings, "reset_game_settings").run({ game_id: DRAFT }, c)).error, "not_available_for_this_game");
});

test("list_games: not_available z zapisanego stanu reguł; blockedActions pomija dostępne", async () => {
  const r = await tool(games, "list_games").run({}, ctx());
  assert.deepEqual(r.games[0].not_available, { play: "tooFewQuestions" });
  assert.equal(r.games[0].rules_state, undefined);
  assert.equal(blockedActions(RULES[READY]), undefined);
});
