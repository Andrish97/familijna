// E31 (migracja 550): funkcje zmian same sprawdzają blokady stron — „dwie karty”.
// Druga karta trzyma pytanie bazy (jak Eksplorator) albo grę (jak edytor):
// zapis z tej karty (moduł Eksploratora ops.js, kod brancha) dostaje odmowę
// z komunikatem, z karty trzymającej blokadę przechodzi; po zwolnieniu — przechodzi.
const { test, expect } = require("./helpers/e2e-test");
const { serveBranchCode } = require("./helpers/branch-code");

test.use({ serviceWorkers: "block", needs: { standard: 1 } });

const ORIGIN = "https://www.familijna.app";
const OTHER = "e2e-other-tab";

test("blokady w bazie: pytanie edytowane w innej karcie, gra otwarta w innej karcie", async ({ page, context, accounts, loginAs }) => {
  test.setTimeout(120_000);
  await serveBranchCode(context, { pages: ["games"] });
  await loginAs(page, context, accounts.standard[0]);
  await page.goto(`${ORIGIN}/games/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__sbClient, null, { timeout: 20000 });
  const ids = await page.evaluate(async () => {
    const sb = window.__sbClient;
    const base = (await sb.rpc("base_create", { p_name: `E2E blokady ${Date.now()}` })).data.id;
    const folder = (await sb.rpc("qb_create_folder", { p_base_id: base, p_parent_id: null, p_name: "F" })).data;
    const question = (await sb.rpc("qb_create_question", { p_base_id: base, p_category_id: folder, p_payload: { text: "Pytanie?", answers: [] } })).data;
    const game = (await sb.rpc("game_create", { p_type: "prepared", p_name: `E2E blokady ${Date.now()}` })).data.id;
    return { base, folder, question, game };
  });
  const lock = (type, id, release = false) => page.evaluate(async ([t, i, tab, rel]) => window.__sbClient.rpc(rel ? "release_edit_locks" : "acquire_edit_locks",
    rel ? { p_resources: [{ type: t, id: i, mode: "exclusive" }], p_tab_id: tab }
      : { p_resources: [{ type: t, id: i, mode: "exclusive" }], p_tab_id: tab, p_context: t === "game" ? "editor" : "base-explorer", p_mode: "exclusive" }), [type, id, OTHER, release]);
  try {
    // pytanie trzymane przez drugą kartę: zapis z tej karty — odmowa z komunikatem Eksploratora
    await lock("base_question", ids.question);
    const denied = await page.evaluate(async ({ base, question }) => {
      const ops = await import("/bases/explorer/js/ops.js");
      try { await ops.saveQuestion(base, question, { text: "Zmiana?", answers: [] }); return { ok: true }; }
      catch (e) { return { code: e.code, msg: e.userMessage }; }
    }, ids);
    expect(denied).toEqual({ code: "LOCKED", msg: "Ten element bazy jest właśnie edytowany w innej karcie lub przez innego użytkownika." });
    // usunięcie folderu z tym pytaniem — też odmowa (folder z zawartością)
    const delFolder = await page.evaluate(async ({ base, folder }) => {
      const ops = await import("/bases/explorer/js/ops.js");
      try { await ops.deleteItems(base, { folderIds: [folder] }); return "ok"; } catch (e) { return e.code; }
    }, ids);
    expect(delFolder).toBe("LOCKED");
    // karta trzymająca blokadę zapisuje
    const own = await page.evaluate(async ([{ base, question }, tab]) => (await window.__sbClient.rpc("qb_save_question", { p_base_id: base, p_id: question, p_payload: { text: "Z karty?", answers: [] }, p_tab_id: tab })).error?.message || "ok", [ids, OTHER]);
    expect(own).toBe("ok");
    await lock("base_question", ids.question, true);

    // gra otwarta w drugiej karcie: zmiana typu z tej karty — odmowa
    await lock("game", ids.game);
    const change = await page.evaluate(async (game) => {
      const { getTabId } = await import("/shared/js/core/resource-lock.js");
      return (await window.__sbClient.rpc("game_change_type", { p_game_id: game, p_type: "poll_text", p_tab_id: getTabId() })).error?.message || "ok";
    }, ids.game);
    expect(change).toBe("resource_locked");
    await lock("game", ids.game, true);
    // po zwolnieniu — zmiana przechodzi
    const after = await page.evaluate(async (game) => {
      const { getTabId } = await import("/shared/js/core/resource-lock.js");
      const r = await window.__sbClient.rpc("game_change_type", { p_game_id: game, p_type: "poll_text", p_tab_id: getTabId() });
      return r.error?.message || (r.data?.ok ? "ok" : JSON.stringify(r.data));
    }, ids.game);
    expect(after).toBe("ok");
  } finally {
    await lock("base_question", ids.question, true).catch(() => {});
    await lock("game", ids.game, true).catch(() => {});
    await page.evaluate(async ({ base, game }) => {
      const sb = window.__sbClient;
      await sb.rpc("delete_resource_checked", { p_resource_type: "base", p_resource_id: base, p_tab_id: null });
      await sb.rpc("delete_resource_checked", { p_resource_type: "game", p_resource_id: game, p_tab_id: null });
    }, ids).catch(() => {});
  }
});
