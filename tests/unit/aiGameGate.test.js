// Czat AI: czy strona jednej rzeczy się otworzy (ai_page_entry_check, urządzenie)
// i reguły gry (game_validate) przed wskazaniem/otwarciem i przed zmianą ustawień.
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
const BUSY = "33333333-3333-4333-8333-333333333333";
const TEXT_LOGO = "44444444-4444-4444-8444-444444444444";
// odpowiedzi ai_page_entry_check jak w bazie (migracja 549)
function entry({ p_page: page, p_id: id }) {
  if (id === DRAFT && page === "gameSettings") return { ok: false, reason: "game_rule", action: "play", code: "tooFewQuestions" };
  if (id === BUSY) return { ok: false, reason: "open_elsewhere", context: "editor" };
  if (id === TEXT_LOGO) return page === "logoEdit" ? { ok: true, page: "logoText" } : { ok: false, reason: "wrong_logo_type", page: "logoText" };
  return { ok: true, page };
}
const tool = (list, name) => list.find((t) => t.name === name);
function ctx(extra = {}) {
  const calls = [];
  return {
    calls,
    tabId: "tab-ai",
    ...extra,
    db: {
      rpc: async (fn, args) => {
        calls.push(fn);
        const data = fn === "game_validate" ? RULES[args.p_game_id] : fn === "ai_page_entry_check" ? entry(args)
          : fn === "ai_resources_busy" ? (args.p_resources.some((r) => r.id === BUSY || r.type === "my_demo") ? { busy: true, type: "game", id: BUSY, context: "editor" } : { busy: false })
            : { ok: true };
        return { data, error: null };
      },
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
  assert.equal(r.error, "page_not_available");
  assert.equal(r.code, "tooFewQuestions");
  assert.ok(!c.calls.includes("pointAt"));
  const ok = await tool(guide, "show_on_page").run({ page: "games", place: "settings", id: READY, text: "x" }, c);
  assert.equal(ok.shown, true);
  // miejsce bez gry (np. zakładka) — bez sprawdzania reguł
  const c2 = ctx();
  await tool(guide, "show_on_page").run({ page: "games", place: "tab_prepared", text: "x" }, c2);
  assert.ok(!c2.calls.includes("game_validate") && !c2.calls.includes("ai_page_entry_check"));
});

test("strona się nie otworzy: gra otwarta gdzie indziej, zły edytor logo, urządzenie — bez otwierania i wskazywania", async () => {
  const c = ctx();
  const busy = await tool(knowledge, "open_page").run({ page: "editor", id: BUSY }, c);
  assert.deepEqual([busy.error, busy.reason, busy.context], ["page_not_available", "open_elsewhere", "editor"]);
  const edit = await tool(guide, "show_on_page").run({ page: "games", place: "edit", id: BUSY, text: "x" }, c);
  assert.equal(edit.reason, "open_elsewhere");
  const logo = await tool(knowledge, "open_page").run({ page: "logoEditor" }, ctx());
  assert.equal(logo.ok, true, "lista logo bez id — bez sprawdzania");
  const wrong = await tool(guide, "show_on_page").run({ page: "logoDraw", place: Object.keys((await import("../../web/shared/js/ai/tools/targets.js")).POINT_TARGETS.logoDraw)[0], id: TEXT_LOGO, text: "x" }, c);
  assert.deepEqual([wrong.reason, wrong.page], ["wrong_logo_type", "logoText"]);
  assert.ok(!c.calls.includes("pointAt") && !c.calls.includes("navigate"));
  // urządzenie: edytor logo nie działa na telefonie (mapa nawigacji)
  const phone = ctx({ pageDeviceProblem: (page) => (page.startsWith("logo") ? { needs_device: ["tablet", "desktop"], this_device: "phone" } : null) });
  const dev = await tool(guide, "show_on_page").run({ page: "logoEditor", place: "edit", id: TEXT_LOGO, text: "x" }, phone);
  assert.deepEqual([dev.reason, dev.page, dev.this_device], ["device", "logoText", "phone"]);
});

test("open_page: strona ustawień gry niespełniającej warunków się nie otwiera", async () => {
  const c = ctx();
  const r = await tool(knowledge, "open_page").run({ page: "gameSettings", id: DRAFT }, c);
  assert.equal(r.error, "page_not_available");
  assert.equal(r.reason, "game_rule");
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

test("zmiany na zasobie otwartym gdzie indziej: czat nic nie zmienia, podaje gdzie (ankieta, typ gry, baza, demo)", async () => {
  const poll = await import("../../web/shared/js/ai/tools/polls.js");
  const bases = await import("../../web/shared/js/ai/tools/bases.js");
  const account = await import("../../web/shared/js/ai/tools/account.js");
  const c = ctx();
  const r = await tool(poll.default, "abort_poll").run({ game_id: BUSY }, c);
  assert.deepEqual([r.error, r.context], ["open_elsewhere", "editor"]);
  assert.ok(!c.calls.includes("poll_abort"));
  assert.equal((await tool(games, "change_game_type").run({ game_id: BUSY, type: "poll_text" }, c)).error, "open_elsewhere");
  assert.ok(!c.calls.includes("game_change_type"));
  const b = await tool(bases.default, "edit_base_question").run({ base_id: READY, question_id: BUSY, question: { text: "x" } }, c);
  assert.equal(b.error, "open_elsewhere");
  assert.ok(!c.calls.includes("qb_save_question"));
  assert.equal((await tool(account.default, "restore_demo").run({}, c)).error, "open_elsewhere");
  assert.ok(!c.calls.includes("restore_my_demo"));
  // wolne — zmiana idzie do bazy; zasoby bazy jak w Eksploratorze (folder z zawartością, baza współdzielona)
  const free = ctx();
  await tool(poll.default, "stop_poll").run({ game_id: READY }, free);
  assert.ok(free.calls.includes("poll_stop"));
  const { baseResources } = await import("../../web/shared/js/ai/tools/page-gate.js");
  assert.deepEqual(baseResources("B", { folders: ["F"], target: "T" }), [
    { type: "base", id: "B", mode: "shared" }, { type: "base_folder", id: "F", subtree: true }, { type: "base_folder", id: "T", mode: "shared" },
  ]);
});
