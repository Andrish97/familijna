// Wygenerowane przez scripts/sync-ai-tools.mjs z web/shared/js/ai/tools — nie edytować.
// Narzędzia czatu AI: ograniczenia gry przed wskazaniem lub otwarciem jej akcji.
// Źródło jak na stronie Moje gry — game_validate (reguły w bazie): przycisk
// akcji jest tam wyłączony z powodem w podpowiedzi. Czat nie pokazuje ani nie
// otwiera niedostępnej akcji, tylko dostaje powód (kod + parametry) do wyjaśnienia.
import { rpc } from "./common.js";

/** Miejsce na stronie Moje gry → akcja reguł gry (games.js: setButtonReasons). */
export const PLACE_ACTION = {
  play: "play", settings: "play", edit: "edit", poll: "poll_entry", duplicate: "duplicate",
  change_type: "change_type", export_file: "export", export_to_base: "export", send_copy: "send",
};
/** Strona jednej gry → akcja reguł gry. */
export const PAGE_ACTION = { editor: "edit", gameSettings: "play", polls: "poll_entry" };

/**
 * null, gdy akcja dostępna (albo nie dotyczy gry / reguł nie da się odczytać —
 * wtedy rozstrzyga strona); inaczej błąd z powodem dla modelu.
 */
export async function gameActionBlocked(ctx, action, gameId) {
  if (!action || !gameId) return null;
  let rules = null;
  try { rules = await rpc(ctx, "game_validate", { p_game_id: gameId }); } catch { return null; }
  const a = rules?.[action];
  if (!rules || !a || a.ok !== false) return null;
  return {
    error: "not_available_for_this_game",
    action,
    reason_code: a.code || null,
    reason_params: a.params || undefined,
    readiness: rules.readiness || undefined,
    hint: "This action is disabled for this game on the site. Do not show or open it — tell the user why (reason_code, readiness) and what to do first.",
  };
}

/** Akcje niedostępne dla gry z zapisanego stanu reguł (games.rules_state): { akcja: kod }. */
export function blockedActions(state) {
  if (!state || typeof state !== "object") return undefined;
  const out = {};
  for (const k of ["play", "edit", "poll_entry", "poll_open", "export", "send", "duplicate", "change_type"]) {
    if (state[k] && state[k].ok === false) out[k] = state[k].code || "blocked";
  }
  return Object.keys(out).length ? out : undefined;
}
