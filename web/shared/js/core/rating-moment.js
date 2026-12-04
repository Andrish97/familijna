// js/core/rating-moment.js
// „Udana chwila” dla prośby o ocenę (decyzja użytkownika 2026-12-04):
// skończona gra w Control albo zatwierdzone wyniki ankiety. Znacznik w tej
// przeglądarce; prośba pojawia się przy następnym wejściu na spokojną stronę
// (rating-system.js). Mały moduł bez zależności -- Control go wczytuje.

const KEY = "fam:app_rating_moment";
// Znacznik starszy niż 14 dni się nie liczy.
export const RATING_MOMENT_MAX_AGE_DAYS = 14;
const KINDS = new Set(["game", "poll"]);

export function markRatingMoment(kind) {
  if (!KINDS.has(kind)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ kind, at: Date.now() }));
  } catch { /* Storage can be disabled. */ }
}

// Świeży znacznik { kind, at } albo null.
export function readRatingMoment(now = Date.now()) {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!value || !KINDS.has(value.kind) || !Number.isFinite(value.at)) return null;
    if (now - value.at > RATING_MOMENT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000 || value.at > now) return null;
    return value;
  } catch {
    return null;
  }
}

export function clearRatingMoment() {
  try { localStorage.removeItem(KEY); } catch { /* Storage can be disabled. */ }
}
