// Wygenerowane przez scripts/sync-ai-tools.mjs z web/shared/js/ai/tools — nie edytować.
// Narzędzia czatu AI: czy strona jednej rzeczy (gra, baza, logo) się otworzy,
// zanim czat ją otworzy albo wskaże przycisk, który do niej prowadzi
// (zgłoszenie właściciela 2026-12-02). Te same warunki co strona przy wejściu:
// baza (ai_page_entry_check, migracja 549: istnienie i dostęp, otwarcie w innej
// karcie/na innym urządzeniu, reguły gry, trwająca rozgrywka, rodzaj logo)
// i urządzenie (mapa nawigacji: deviceGuard, minimalny rozmiar okna — tylko
// w przeglądarce, ctx.pageDeviceProblem). Niedostępna strona → powód dla modelu.
import { rpc } from "./common.js";

/** Strony jednej rzeczy sprawdzane w bazie. */
export const ENTRY_PAGES = new Set(["editor", "gameSettings", "polls", "baseExplorer", "logoText", "logoDraw", "logoImage"]);

/** Przycisk na liście → strona, którą otwiera („logoEdit” = edytor wg rodzaju logo). */
export const PLACE_PAGE = {
  games: { settings: "gameSettings", edit: "editor", poll: "polls" },
  bases: { browse: "baseExplorer" },
  logoEditor: { edit: "logoEdit" },
};

const HINT = "This page would not open for that item — do not open it or point to the button leading to it. Tell the user why (reason, code/readiness, context) and what to do first.";

/** null, gdy strona się otworzy (albo nie da się tego sprawdzić — wtedy rozstrzyga strona); inaczej błąd z powodem. */
export async function pageEntryBlocked(ctx, page, id) {
  if (!id || !(ENTRY_PAGES.has(page) || page === "logoEdit")) return null;
  let r = null;
  try { r = await rpc(ctx, "ai_page_entry_check", { p_page: page, p_id: id, p_tab: ctx.tabId || null }); } catch { r = null; }
  if (r && r.ok === false && r.reason !== "unknown_page") {
    const { ok: _ok, ...why } = r;
    return { error: "page_not_available", page, ...why, hint: HINT };
  }
  const target = r?.page || page;
  const device = ctx.pageDeviceProblem?.(target);
  if (device) return { error: "page_not_available", page: target, reason: "device", ...device, hint: HINT };
  return null;
}

/**
 * Przed zmianą: czy zasoby są otwarte gdzie indziej (ai_resources_busy, migracja 549).
 * resources: [{ type, id, mode?, subtree? }] (puste id pomijane). null = można zmieniać
 * (albo nie da się sprawdzić — wtedy rozstrzyga baza); inaczej błąd z powodem.
 */
export async function resourcesBusy(ctx, resources) {
  const list = resources.filter((r) => r && (r.type === "my_demo" || r.id));
  if (!list.length) return null;
  let r = null;
  try { r = await rpc(ctx, "ai_resources_busy", { p_resources: list, p_tab: ctx.tabId || null }); } catch { r = null; }
  if (!r?.busy) return null;
  return {
    error: "open_elsewhere", resource_type: r.type, resource_id: r.id, context: r.context || null,
    hint: "Nothing was changed: this is open right now in another tab or device (context = which page: editor, settings, polls, control, base-explorer, logo-editor…). Ask the user to close it there, then try again.",
  };
}

/** Zasoby bazy pytań jak w Eksploratorze: baza współdzielona, pytania, foldery z zawartością, tagi, miejsce docelowe. */
export function baseResources(baseId, { questions = [], folders = [], tags = [], target = null, foldersFlat = [] } = {}) {
  return [
    { type: "base", id: baseId, mode: "shared" },
    ...(questions || []).map((id) => ({ type: "base_question", id })),
    ...(folders || []).map((id) => ({ type: "base_folder", id, subtree: true })),
    ...(foldersFlat || []).map((id) => ({ type: "base_folder", id })),
    ...(tags || []).map((id) => ({ type: "base_tag", id })),
    ...(target ? [{ type: "base_folder", id: target, mode: "shared" }] : []),
  ];
}
