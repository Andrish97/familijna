// Diagnostyka (tymczasowa): kopia folderu w Eksploratorze po migracji 551.
const { test, expect } = require("./helpers/e2e-test");
test.use({ serviceWorkers: "block", needs: { standard: 1 } });
test("diag: qb_copy_items przez ops.js", async ({ page, context, accounts, loginAs }) => {
  await loginAs(page, context, accounts.standard[0]);
  await page.goto("https://www.familijna.app/games/?lang=en", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__sbClient, null, { timeout: 20000 });
  const out = await page.evaluate(async () => {
    const sb = window.__sbClient;
    const ops = await import("/bases/explorer/js/ops.js");
    const base = (await sb.rpc("base_create", { p_name: `E2E diag ${Date.now()}` })).data.id;
    const log = {};
    try {
      const f = await ops.createFolder(base, null, "New folder");
      log.folder = f;
      try { log.copy = await ops.copyItems(base, { folderIds: [f] }, null); } catch (e) { log.copyErr = { m: e.message, c: e.code, d: e.details }; }
      const raw = await sb.rpc("qb_copy_items", { p_base_id: base, p_question_ids: null, p_folder_ids: [f], p_target: null, p_copy_label: "copy" });
      log.raw = { data: raw.data, error: raw.error };
      log.names = ((await sb.from("qb_categories").select("name").eq("base_id", base)).data || []).map((r) => r.name);
    } finally {
      await sb.rpc("delete_resource_checked", { p_resource_type: "base", p_resource_id: base, p_tab_id: null });
    }
    return log;
  });
  console.log(`[e2e-diag] copy ${JSON.stringify(out)}`);
  expect(out.names?.length).toBeGreaterThan(1);
});
