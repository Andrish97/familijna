// Pieśni i śpiewniki (§6, §21.2, VO-030): model wspólny dla desktopu (SQLite) i web (PostgreSQL), walidacja i payload części.
// Bez zależności od Electrona, DOM i bazy. Adaptery spełniają kontrakt SongRepository (songs.contract.ts).

export const MAX_VERSIONS = 4;
export const SECTION_TYPES = ['verse', 'chorus', 'prechorus', 'bridge', 'intro', 'outro', 'other'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** Śpiewnik (§6.1): rzeczywisty obiekt, każda pieśń należy do jednego. Śpiewnik autora tylko do odczytu. */
export interface Songbook {
  id: string;
  title: string;
  description: string;
  /** Autor, redaktor, wydawca. */
  authors: string;
  edition: string;
  languages: string[];
  license: string;
  readOnly: boolean;
}

/** Wersja językowa pieśni (§6.2): kolejność wersji w pieśni jest trwała i zmienia się tylko w edytorze. */
export interface SongVersion {id: string; language: string; title: string; author: string; translator: string}

/** Część pieśni (§6.3): lista części to rzeczywista kolejność prezentacji, powtórzenie refrenu to osobna pozycja. */
export interface SongSection {
  id: string;
  type: SectionType;
  /** Numer w obrębie typu (Zwrotka 1, Refren 2); brak dla części bez numeru. */
  number: number | null;
  /** Nazwa własna (typ „other”) albo pusta. */
  name: string;
  /** Tekst według id wersji; brak klucza albo pusty tekst to brak tłumaczenia tej części. */
  texts: Record<string, string>;
}

export interface Song {
  id: string;
  songbookId: string;
  /** Numer w śpiewniku, niezależny od pozycji na liście (może mieć litery, np. „12a”). */
  number: string;
  authors: string;
  versions: SongVersion[];
  sections: SongSection[];
}

export type SongProblem = 'too_many_versions' | 'duplicate_language' | 'duplicate_id' | 'unknown_version' | 'invalid_section' | 'missing_version';

/** Błędy modelu, które blokują zapis. Brak tłumaczenia części nie jest błędem (incompleteSections). */
export function validateSong(song: Song): SongProblem[] {
  const out = new Set<SongProblem>();
  if (!song.versions.length) out.add('missing_version');
  if (song.versions.length > MAX_VERSIONS) out.add('too_many_versions');
  const langs = song.versions.map(v => v.language.trim().toLowerCase());
  if (new Set(langs).size !== langs.length || langs.some(l => !l)) out.add('duplicate_language');
  const ids = [...song.versions.map(v => v.id), ...song.sections.map(s => s.id)];
  if (new Set(ids).size !== ids.length) out.add('duplicate_id');
  const known = new Set(song.versions.map(v => v.id));
  for (const s of song.sections) {
    if (!SECTION_TYPES.includes(s.type) || (s.number !== null && (!Number.isInteger(s.number) || s.number < 1))) out.add('invalid_section');
    if (Object.keys(s.texts).some(k => !known.has(k))) out.add('unknown_version');
  }
  return [...out];
}

const filled = (s: SongSection | undefined, versionId: string) => !!s && (s.texts[versionId] ?? '').trim() !== '';

/** Części, którym brakuje tekstu w którejś wersji (do zachęty w edytorze, §6.2). */
export function incompleteSections(song: Song): string[] {
  return song.sections.filter(s => song.versions.some(v => !filled(s, v.id))).map(s => s.id);
}

export interface PayloadText {versionId: string; language: string; text: string | null}
export interface SectionPayload {
  section: SongSection;
  /** Teksty aktualnej części w kolejności wersji pieśni, bez pustych (kompaktowanie jak w Biblii). */
  current: PayloadText[];
  /** Wariant „Pieśń N”: liczba tekstów aktualnej części, nie liczba wersji zadeklarowanych w pieśni. */
  variant: number;
  /** Jedna poprzednia i jedna następna część dla tych samych wersji; brak tekstu to null (brakujące pole). */
  previous: {section: SongSection; texts: PayloadText[]} | null;
  next: {section: SongSection; texts: PayloadText[]} | null;
}

/**
 * Payload prezentowanej części (§6.2, §6.3). only: tryb jednego tłumaczenia (uzupełnienie właściciela 2026-12-17) —
 * tylko wskazana wersja, kolejność języków w pieśni się nie zmienia.
 */
export function sectionPayload(song: Song, index: number, only?: string): SectionPayload | null {
  const section = song.sections[index];
  if (!section) return null;
  const versions = song.versions.filter(v => (only ? v.id === only : true));
  const current = versions.filter(v => filled(section, v.id)).map(v => ({versionId: v.id, language: v.language, text: section.texts[v.id]!}));
  const around = (s: SongSection | undefined) => (s ? {section: s, texts: current.map(c => ({...c, text: filled(s, c.versionId) ? s.texts[c.versionId]! : null}))} : null);
  return {section, current, variant: current.length, previous: around(song.sections[index - 1]), next: around(song.sections[index + 1])};
}

/** Porównanie numerów pieśni: liczby naturalnie (2 < 10 < 12a), potem tekst. */
export function compareSongNumbers(a: string, b: string): number {
  return a.localeCompare(b, 'pl', {numeric: true, sensitivity: 'base'});
}

/** Kontrakt repozytorium pieśni: ten sam dla SQLite (desktop) i PostgreSQL (chmura). Asynchroniczny, bo chmura jest zdalna. */
export interface SongRepository {
  saveSongbook(book: Songbook): Promise<void>;
  getSongbook(id: string): Promise<Songbook | null>;
  listSongbooks(): Promise<Songbook[]>;
  /** Zapis całej pieśni (wersje i części w podanej kolejności). Odrzuca błędy modelu i śpiewnik tylko do odczytu. */
  saveSong(song: Song): Promise<void>;
  getSong(id: string): Promise<Song | null>;
  /** Pieśni śpiewnika posortowane po numerze. */
  listSongs(songbookId: string): Promise<Song[]>;
  deleteSong(id: string): Promise<void>;
}

export class SongError extends Error {
  constructor(public code: SongProblem | 'read_only' | 'not_found' | 'duplicate_number', detail = '') {
    super(code + (detail ? ': ' + detail : ''));
  }
}

/** Sprawdzenia wspólne dla adapterów przed zapisem pieśni. */
export function assertSavable(song: Song, book: Songbook | null): void {
  if (!book) throw new SongError('not_found', 'songbook');
  if (book.readOnly) throw new SongError('read_only');
  const problems = validateSong(song);
  if (problems.length) throw new SongError(problems[0]!, problems.join(','));
}

/** Repozytorium w pamięci: wzorzec zachowania dla adapterów i testów interfejsu. */
export class MemorySongRepository implements SongRepository {
  private books = new Map<string, Songbook>();
  private songs = new Map<string, Song>();
  async saveSongbook(book: Songbook) { this.books.set(book.id, structuredClone(book)); }
  async getSongbook(id: string) { return structuredClone(this.books.get(id) ?? null); }
  async listSongbooks() { return [...this.books.values()].map(b => structuredClone(b)).sort((a, b) => a.title.localeCompare(b.title, 'pl')); }
  async saveSong(song: Song) {
    assertSavable(song, this.books.get(song.songbookId) ?? null);
    const clash = song.number !== '' && [...this.songs.values()].some(s => s.songbookId === song.songbookId && s.id !== song.id && s.number === song.number);
    if (clash) throw new SongError('duplicate_number', song.number);
    this.songs.set(song.id, structuredClone(song));
  }
  async getSong(id: string) { return structuredClone(this.songs.get(id) ?? null); }
  async listSongs(songbookId: string) {
    return [...this.songs.values()].filter(s => s.songbookId === songbookId).map(s => structuredClone(s)).sort((a, b) => compareSongNumbers(a.number, b.number));
  }
  async deleteSong(id: string) {
    const s = this.songs.get(id);
    if (!s) return;
    if (this.books.get(s.songbookId)?.readOnly) throw new SongError('read_only');
    this.songs.delete(id);
  }
}
