// Wygenerowane przez scripts/sync-ai-tools.mjs z web/shared/js/ai/tools — nie edytować.
// Narzędzia czatu AI: ustawienia konta, które AI może zmienić na polecenie
// (nazwa użytkownika — endpoint account_set_username, migracja 539)
// (spis czat-ai-czynnosci.md, rozdział 5). Hasła, e-mail, usunięcie konta,
// klucze AI i ocena — nigdy przez AI (tylko wskazanie: show_on_page account).
import { rpc } from "./common.js";
import { resourcesBusy } from "./page-gate.js";

export default [
  {
    name: "set_email_notifications",
    description: "Turn the user's e-mail notifications on or off (invitations, tasks, shared bases, copies). Items still appear in the service when off.",
    inputSchema: { type: "object", properties: { enabled: { type: "boolean" } }, required: ["enabled"] },
    async run({ enabled }, ctx) {
      if (!ctx.userId) return { ok: false, error: "not_authenticated" };
      await rpc(ctx, "set_my_email_notifications", { p_user_id: ctx.userId, p_enabled: !!enabled });
      return { ok: true, enabled: !!enabled };
    },
  },
  {
    name: "restore_demo",
    description: "Restore the demo games, question bases and logos in the user's language. Replaces existing demo items, also ones the user changed (duplicate them first to keep changes).",
    inputSchema: { type: "object", properties: {} },
    confirm: () => "irreversible",
    async run(_args, ctx) {
      { const busy = await resourcesBusy(ctx, [{ type: "my_demo" }]); if (busy) return busy; }
      await rpc(ctx, "restore_my_demo", { p_tab_id: ctx.tabId || null, p_lang: ctx.lang });
      ctx.changed({ type: "game", id: "demo" });
      return { ok: true };
    },
  },
  {
    name: "set_username",
    description: "Change the user's user name (3–20 characters: letters, digits, _ . -; unique; some names are reserved). Possible once per hour. Friends and subscribers see it.",
    inputSchema: { type: "object", properties: { username: { type: "string" } }, required: ["username"] },
    async run({ username }, ctx) {
      return rpc(ctx, "account_set_username", { p_username: username });
    },
  },
];
