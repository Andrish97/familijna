// js/core/site-metrics.js
// Statystyki stron dla panelu admina (migracja 555): dzienne liczniki bez historii
// przeglądania — urządzenie (telefon / tablet / komputer / TV z page-boot.js), czas
// ładowania strony i komunikaty błędu pokazane użytkownikowi (wspólny dymek i komunikat
// w treści z toast.js; błędy skryptów nie są liczone). Do tego źródło pierwszego wejścia
// (wyszukiwarka, media społecznościowe, kod QR, mail, zaproszenie, link, bezpośrednio),
// zapisywane raz przy nowym koncie. Przeglądarkę rozpoznaje losowy identyfikator
// w localStorage; roboty i przeglądarka bez okna nic nie wysyłają, sterowana testami —
// identyfikator „e2e-” (serwer go pomija). Błąd zapisu nigdy nie przeszkadza.
import { activityPage } from "./activity.js";

const VISITOR_KEY = "familijna:visitor";
const SOURCE_KEY = "familijna:first-source";
const SOURCE_SENT_KEY = "familijna:first-source-sent";
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|inspectiontool/i;
const PAGES = new Set(["home", "games", "control", "editor", "game-settings", "bases", "base-explorer", "logo", "polls",
  "friends", "subscribers", "tasks", "account", "marketplace", "manual", "connect-device", "login", "privacy",
  "polls-vote", "go", "snake", "mail"]);
const DEVICE_PAGES = ["control/display", "control/host", "control/buzzer"];
const LOAD_BUCKETS = [500, 1000, 1500, 2000, 3000, 5000, 8000, 15000];
const MAX_FAILS = 20;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|brave|seznam|qwant|startpage|onet|wp|interia)\./i;
const SOCIAL = /(^|\.)(facebook|fb|instagram|tiktok|youtube|youtu|twitter|x|t|linkedin|lnkd|pinterest|reddit|threads|messenger|whatsapp|telegram|discord|wykop)\.(com|co|me|be|pl|org|net|gg)$/i;

/** Klucz strony w statystykach albo null (urządzenia gry nie są liczone). */
export function sitePage(pathname) {
  const joined = String(pathname || "").split("/").filter(Boolean).join("/");
  if (DEVICE_PAGES.some((p) => joined === p || joined.startsWith(`${p}/`))) return null;
  if (joined === "polls/vote" || joined.startsWith("polls/vote/")) return "polls-vote";
  const first = joined.split("/")[0];
  if (first === "logos") return "logo";
  if (first === "mails") return "mail";
  if (first === "connect") return "connect-device";
  const page = activityPage(`/${joined}`) || first;
  return PAGES.has(page) ? page : "other";
}

/** Przedział czasu ładowania w ms: le500 … le15000, gt15000. */
export function loadBucket(ms) {
  const top = LOAD_BUCKETS.find((b) => ms <= b);
  return top ? `le${top}` : "gt15000";
}

/** Źródło wejścia z adresu i strony odsyłającej. */
export function entrySourceOf(href, referrer = "") {
  let url;
  try { url = new URL(href); } catch { return "direct"; }
  const params = url.searchParams;
  const path = url.pathname;
  if (params.get("src") === "mail") return "mail";
  if (path.startsWith("/go/") || params.has("qr")) return "qr";
  if (path.startsWith("/polls/vote/") || path.startsWith("/mails/")
      || ["invite", "offer", "friend", "token"].some((k) => params.has(k))) return "invite";
  let ref = null;
  try { ref = referrer ? new URL(referrer) : null; } catch { ref = null; }
  if (!ref || ref.host === url.host || /(^|\.)familijna\.(app|online)$/i.test(ref.hostname)) return "direct";
  // Poczta w przeglądarce przed wyszukiwarkami (mail.google.com, poczta.onet.pl).
  if (/^(mail|poczta|outlook|webmail)\.|(^|\.)outlook\.(live|office)\.com$/i.test(ref.hostname)) return "mail";
  if (SEARCH.test(ref.hostname)) return "search";
  if (SOCIAL.test(ref.hostname) || /^(l|lm|m)\.facebook\.com$/i.test(ref.hostname)) return "social";
  return "link";
}

export const isBot = (ua = globalThis.navigator?.userAgent || "") => BOT.test(ua);

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

export function siteVisitor(storage = globalThis.localStorage, webdriver = globalThis.navigator?.webdriver) {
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

function deviceKind() {
  const kind = globalThis.FamilijnaDevice?.getDeviceProfile?.()?.formFactor;
  return ["phone", "tablet", "desktop", "tv"].includes(kind) ? kind : "desktop";
}

// Pierwsze wejście w tej przeglądarce: źródło zapamiętane, „src=mail” zdjęte z adresu.
function rememberSource() {
  try {
    const url = new URL(location.href);
    if (!localStorage.getItem(SOURCE_KEY)) localStorage.setItem(SOURCE_KEY, entrySourceOf(location.href, document.referrer));
    if (url.searchParams.get("src") === "mail") {
      url.searchParams.delete("src");
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
  } catch { /* bez localStorage nie ma źródła */ }
}

async function sendSource(client) {
  try {
    const source = localStorage.getItem(SOURCE_KEY);
    if (!source) return;
    const { data } = await client.auth.getSession();
    const uid = data?.session?.user?.id;
    if (!uid || localStorage.getItem(SOURCE_SENT_KEY) === uid) return;
    const { error } = await client.rpc("record_signup_source", { p_source: source });
    if (!error) localStorage.setItem(SOURCE_SENT_KEY, uid);
  } catch { /* spróbujemy przy następnej stronie */ }
}

export function startSiteMetrics(client) {
  if (typeof window === "undefined" || isBot()) return;
  const page = sitePage(location.pathname);
  if (!page) return;
  rememberSource();
  const visitor = siteVisitor();
  const send = (kind, bucket) => {
    void client.rpc("site_metric_log", { p_kind: kind, p_page: page, p_device: deviceKind(), p_bucket: bucket, p_visitor: visitor })
      .then(({ error }) => { if (error) console.warn("[site-metrics]", kind, error.message); }, () => {});
  };
  const reportLoad = () => {
    const nav = performance.getEntriesByType?.("navigation")?.[0];
    const ms = nav?.loadEventEnd > 0 ? nav.loadEventEnd - nav.startTime : performance.now();
    send("load", loadBucket(ms));
  };
  // loadEventEnd jest znany dopiero po zakończeniu obsługi „load”.
  if (document.readyState === "complete") setTimeout(reportLoad, 0);
  else window.addEventListener("load", () => setTimeout(reportLoad, 0), { once: true });
  let fails = 0;
  window.addEventListener("familijna:error-shown", (ev) => {
    if (fails >= MAX_FAILS) return;
    fails += 1;
    send("fail", ev.detail?.via === "message" ? "message" : "toast");
  });
  void sendSource(client);
}
