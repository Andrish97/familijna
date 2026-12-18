// Wyjścia w kolumnie „Wyjścia” (§3.1, §12, ADR-016). Model podsumowania karty i kolejność ustawiana w module Widoki.
// Pełny model wyjść (PresentationOutput, OutputAssignment…) przyjdzie z runtime prezentacji; tu tylko to, czego potrzebuje karta.

export const TRANSPORTS = ['cable', 'lan', 'global'] as const;
export type Transport = (typeof TRANSPORTS)[number];
export const OUTPUT_STATES = ['coupled', 'frozen', 'independent', 'blackout', 'disconnected'] as const;
export type OutputState = (typeof OUTPUT_STATES)[number];

/** Treść podglądu: tytuł (np. „J 3,16”) i krótki tekst; brak to pusty ekran. */
export interface OutputFrame {title: string; text: string}

export interface OutputSummary {
  id: string;
  name: string;
  /** Widok OBS nie trafia do kolumny (§3.1). */
  kind: 'screen' | 'obs';
  /** Wyjście przypisane i włączone w module Widoki. */
  enabled: boolean;
  /** Połączone odbiorniki według transportu (okno, monitor, ekran web, urządzenie przez Global). */
  transports: Transport[];
  state: OutputState;
  now: OutputFrame | null;
  next: OutputFrame | null;
}

/** Ustawienia kolumny z modułu Widoki (zapis na koncie): kolejność kart i wyjścia schowane z kolumny. */
export interface OutputColumnPrefs {order: string[]; hidden: string[]}
export const EMPTY_COLUMN_PREFS: OutputColumnPrefs = {order: [], hidden: []};
/** Tyle kart mieści się w kolumnie bez przewijania (ADR-016); dalsze są dostępne przewijaniem. */
export const VISIBLE_CARDS = 4;

/**
 * Karty kolumny: zwykłe wyjścia włączone, bez schowanych, w kolejności z Widoków; wyjścia spoza zapisanej kolejności
 * (nowe) na końcu w kolejności nazw. Włączone bez odbiornika zostają z kartą „rozłączone”.
 */
export function columnOutputs(outputs: OutputSummary[], prefs: OutputColumnPrefs = EMPTY_COLUMN_PREFS): OutputSummary[] {
  const rank = new Map(prefs.order.map((id, i) => [id, i]));
  const hidden = new Set(prefs.hidden);
  return outputs
    .filter(o => o.kind === 'screen' && o.enabled && !hidden.has(o.id))
    .map(o => (o.transports.length ? o : {...o, state: 'disconnected' as const}))
    .sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.name.localeCompare(b.name, 'pl', {numeric: true}));
}

/** Przesunięcie karty o jedną pozycję (strzałki w Widokach); zwraca pełną nową kolejność. */
export function moveOutput(ids: string[], id: string, dir: -1 | 1): string[] {
  const at = ids.indexOf(id);
  const to = at + dir;
  if (at < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}

/** Dane testowe zalążka kolumny (do czasu runtime prezentacji i Global). */
export const SAMPLE_OUTPUTS: OutputSummary[] = [
  {id: 'o-main', name: 'Ekran główny', kind: 'screen', enabled: true, transports: ['cable'], state: 'coupled',
    now: {title: 'J 3,16', text: 'Tak bowiem Bóg umiłował świat, że Syna swego Jednorodzonego dał…'}, next: {title: 'J 3,17', text: 'Albowiem Bóg nie posłał Syna na świat po to, aby świat potępił…'}},
  {id: 'o-stage', name: 'Scena', kind: 'screen', enabled: true, transports: ['lan'], state: 'independent',
    now: {title: 'Pieśń 12 · Refren', text: 'Święty, święty, święty…'}, next: null},
  {id: 'o-stream', name: 'Transmisja', kind: 'obs', enabled: true, transports: ['lan'], state: 'coupled', now: null, next: null},
  {id: 'o-hall', name: 'Sala dolna', kind: 'screen', enabled: true, transports: ['global'], state: 'frozen',
    now: {title: 'Ogłoszenia', text: 'W sobotę o 18:00 spotkanie młodzieży.'}, next: null},
  {id: 'o-foyer', name: 'Hol', kind: 'screen', enabled: true, transports: [], state: 'coupled', now: null, next: null},
  {id: 'o-chapel', name: 'Kaplica', kind: 'screen', enabled: true, transports: ['global', 'lan'], state: 'blackout', now: null, next: null},
  {id: 'o-spare', name: 'Zapasowy', kind: 'screen', enabled: false, transports: ['cable'], state: 'blackout', now: null, next: null},
];
