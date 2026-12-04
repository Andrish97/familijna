// manual/js/manual-log.js
// Statystyki Wskazówek dla panelu admina (migracja 553): dzienne liczniki bez historii
// przeglądania — otwarty rozdział, strona, z której przyszedł czytelnik („?”), czy
// wyszukiwanie coś znalazło, powiększenie zrzutu. Frazę wysyłamy tylko, gdy nic nie
// znaleziono (555, zgoda właściciela) — serwer odrzuca e-maile i długie ciągi cyfr.
// Przeglądarkę rozpoznaje losowy identyfikator w localStorage (unikalni czytelnicy dnia).
// Roboty nic nie wysyłają; przeglądarka sterowana testami — identyfikator „e2e-”
// (serwer go pomija). Błąd zapisu nigdy nie przeszkadza w czytaniu.
import { activityPage } from "../../shared/js/core/activity.js";

const VISITOR_KEY = "familijna:manual:visitor";
const ENTRY_PAGES = new Set(["home", "games", "control", "editor", "game-settings", "bases", "base-explorer", "logo",
  "polls", "friends", "subscribers", "tasks", "account", "marketplace", "manual", "connect-device"]);
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|inspectiontool/i;

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

export function manualVisitor(storage = globalThis.localStorage, webdriver = globalThis.navigator?.webdriver) {
  let id = null;
  try {
    id = storage?.getItem(VISITOR_KEY);
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id || "")) {
      id = randomId();
      storage?.setItem(VISITOR_KEY, id);
    }
  } catch {
    id = randomId();
  }
  return webdriver ? `e2e-${id}` : id;
}

/** Strona, z której przyszedł czytelnik: z ?ret= (przycisk „?” i menu), inaczej „direct”. */
export function entrySource(href) {
  let ret = null;
  try { ret = new URL(href).searchParams.get("ret"); } catch { return "direct"; }
  if (!ret) return "direct";
  try {
    const page = activityPage(new URL(ret, "https://x.invalid").pathname);
    return page && ENTRY_PAGES.has(page) ? page : "other";
  } catch {
    return "other";
  }
}

export const isBot = (ua = globalThis.navigator?.userAgent || "") => BOT.test(ua);

export function logManual(kind, key, lang = null, query = null) {
  if (isBot()) return;
  // Supabase dopiero przy wysyłce (ten sam moduł co reszta strony; testy unit importują bez niego).
  import("../../shared/js/core/supabase.js")
    .then(({ sb }) => sb().rpc("manual_log", { p_kind: kind, p_key: String(key), p_visitor: manualVisitor(), p_lang: lang,
      ...(kind === "search" && key === "empty" && query ? { p_query: String(query).slice(0, 60) } : {}) }))
    .then(({ error }) => { if (error) console.warn("[manual-log]", kind, error.message); })
    .catch(() => { /* bez Supabase podręcznik działa dalej */ });
}
