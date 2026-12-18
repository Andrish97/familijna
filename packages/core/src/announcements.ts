// Ogłoszenia (§7, §21.2, VO-030): model wspólny dla desktopu (SQLite) i web (PostgreSQL).
// Treść to zwalidowana struktura JSON (podzbiór schematu ProseMirror/TipTap), nigdy wykonywalny HTML.
// Rozmiary tekstu są proporcjami (nagłówek 5, treść 2 → 5:2 w widoku); font i kolor wynikają z widoku.
// Adaptery spełniają kontrakt AnnouncementRepository (announcements.contract.ts).

export const MIN_SIZE = 1;
export const MAX_SIZE = 10;
/** Domyślne proporcje, gdy blok nie ma własnego rozmiaru. */
export const DEFAULT_SIZES = {heading: 4, paragraph: 2} as const;
export const ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type Align = (typeof ALIGNS)[number];
export const MARKS = ['bold', 'italic', 'underline', 'link'] as const;
export type MarkType = (typeof MARKS)[number];

/** Link jest tylko prezentowanym tekstem: na wyjściu nie nawiguje (§7). */
export interface Mark {type: MarkType; href?: string}
export interface TextNode {type: 'text'; text: string; marks?: Mark[]}
export interface BlockAttrs {
  align?: Align;
  /** Proporcja rozmiaru 1–10. */
  size?: number;
  /** Odstęp po bloku w jednostkach wielkości tekstu (0–3). */
  spacing?: number;
}
export interface Heading {type: 'heading'; attrs?: BlockAttrs; content?: TextNode[]}
export interface Paragraph {type: 'paragraph'; attrs?: BlockAttrs; content?: TextNode[]}
export interface ListItem {type: 'listItem'; content: Paragraph[]}
export interface List {type: 'bulletList' | 'orderedList'; attrs?: BlockAttrs; content: ListItem[]}
export type Block = Heading | Paragraph | List;
export interface AnnouncementDoc {type: 'doc'; content: Block[]}

export type AnnouncementStatus = 'draft' | 'approved';

/** Zapisane ogłoszenie: zasób edytowalny, oddzielny od historii prezentacji (§7). */
export interface Announcement {
  id: string;
  /** Nazwa na liście (metadana), nie osobny blok treści. */
  title: string;
  categoryId: string | null;
  doc: AnnouncementDoc;
  status: AnnouncementStatus;
  /** Numer wersji zapisu: kontrola współbieżnych zmian (web, desktop, synchronizacja). */
  revision: number;
  updatedAt: string;
}

export interface AnnouncementCategory {id: string; name: string}

export type AnnouncementProblem = 'invalid_doc' | 'invalid_title' | 'invalid_status' | 'too_large';
/** Górna granica rozmiaru treści (znaki JSON): ogłoszenie to tekst, nie dokument wielostronicowy. */
export const MAX_DOC_JSON = 100_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const onlyKeys = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every(k => keys.includes(k));

function validAttrs(a: unknown): boolean {
  if (a === undefined) return true;
  if (!isObj(a) || !onlyKeys(a, ['align', 'size', 'spacing'])) return false;
  if (a.align !== undefined && !ALIGNS.includes(a.align as Align)) return false;
  if (a.size !== undefined && !(typeof a.size === 'number' && a.size >= MIN_SIZE && a.size <= MAX_SIZE)) return false;
  if (a.spacing !== undefined && !(typeof a.spacing === 'number' && a.spacing >= 0 && a.spacing <= 3)) return false;
  return true;
}

function validMark(m: unknown): boolean {
  if (!isObj(m) || !onlyKeys(m, ['type', 'href']) || !MARKS.includes(m.type as MarkType)) return false;
  if (m.type !== 'link') return m.href === undefined;
  // Tylko adresy http(s) i mailto jako tekst; nigdy javascript: ani data:.
  return typeof m.href === 'string' && m.href.length <= 2000 && /^(https?:\/\/|mailto:)/i.test(m.href);
}

function validInline(content: unknown): boolean {
  if (content === undefined) return true;
  return Array.isArray(content) && content.every(n => isObj(n) && onlyKeys(n, ['type', 'text', 'marks']) && n.type === 'text'
    && typeof n.text === 'string' && n.text !== ''
    && (n.marks === undefined || (Array.isArray(n.marks) && n.marks.every(validMark) && new Set(n.marks.map(m => (m as Mark).type)).size === n.marks.length)));
}

function validParagraph(b: unknown): boolean {
  return isObj(b) && onlyKeys(b, ['type', 'attrs', 'content']) && b.type === 'paragraph' && validAttrs(b.attrs) && validInline(b.content);
}

function validBlock(b: unknown): boolean {
  if (!isObj(b)) return false;
  if (b.type === 'heading' || b.type === 'paragraph') return onlyKeys(b, ['type', 'attrs', 'content']) && validAttrs(b.attrs) && validInline(b.content);
  if (b.type === 'bulletList' || b.type === 'orderedList') {
    return onlyKeys(b, ['type', 'attrs', 'content']) && validAttrs(b.attrs) && Array.isArray(b.content) && b.content.length > 0
      && b.content.every(i => isObj(i) && onlyKeys(i, ['type', 'content']) && i.type === 'listItem' && Array.isArray(i.content)
        && i.content.length > 0 && i.content.every(validParagraph));
  }
  return false;
}

/** Czy wartość jest poprawnym dokumentem ogłoszenia (np. z importu albo z chmury). */
export function isAnnouncementDoc(doc: unknown): doc is AnnouncementDoc {
  return isObj(doc) && onlyKeys(doc, ['type', 'content']) && doc.type === 'doc' && Array.isArray(doc.content) && doc.content.every(validBlock);
}

export function validateAnnouncement(a: Announcement): AnnouncementProblem[] {
  const out: AnnouncementProblem[] = [];
  if (typeof a.title !== 'string' || a.title.length > 300) out.push('invalid_title');
  if (a.status !== 'draft' && a.status !== 'approved') out.push('invalid_status');
  if (!isAnnouncementDoc(a.doc)) out.push('invalid_doc');
  else if (JSON.stringify(a.doc).length > MAX_DOC_JSON) out.push('too_large');
  return out;
}

export const emptyDoc = (): AnnouncementDoc => ({type: 'doc', content: [{type: 'paragraph'}]});

/** Proporcja bloku (z domyślną dla nagłówka i treści); listy dziedziczą rozmiar listy. */
export function blockSize(b: Block): number {
  return b.attrs?.size ?? (b.type === 'heading' ? DEFAULT_SIZES.heading : DEFAULT_SIZES.paragraph);
}

/** Zwykły tekst dokumentu (podgląd na liście, wyszukiwanie): bloki w nowych liniach. */
export function plainText(doc: AnnouncementDoc): string {
  const inline = (c?: TextNode[]) => (c ?? []).map(n => n.text).join('');
  const block = (b: Block) => {
    if (b.type === 'heading' || b.type === 'paragraph') return inline(b.content);
    return b.content.map(i => i.content.map(p => inline(p.content)).join('\n')).join('\n');
  };
  return doc.content.map(block).join('\n').trim();
}

export interface Fit {
  /** Wielkość jednostki proporcji w pikselach pola (rozmiar bloku = size × unit). */
  unit: number;
  /** Najmniejszy tekst po dopasowaniu w pikselach. */
  smallest: number;
  /** Najmniejszy tekst byłby mniejszy niż dopuszczalny: ostrzeżenie przed wyświetleniem (§7). */
  tooSmall: boolean;
}

/**
 * Dopasowanie całego dokumentu do pola przy zachowaniu proporcji (§7, §11.4). measure podaje wysokość dokumentu
 * w pikselach dla jednostki 1 px (silnik renderowania mierzy naprawdę; tu tylko reguła). Jednostka nie przekracza maxUnit.
 */
export function fitDocument(doc: AnnouncementDoc, fieldHeight: number, measure: (unit: number) => number, opts: {maxUnit: number; minPx: number}): Fit {
  const sizes = doc.content.map(blockSize);
  const min = sizes.length ? Math.min(...sizes) : DEFAULT_SIZES.paragraph;
  const atOne = measure(1);
  const unit = Math.min(opts.maxUnit, atOne > 0 ? fieldHeight / atOne : opts.maxUnit);
  const smallest = min * unit;
  return {unit, smallest, tooSmall: smallest < opts.minPx};
}

export class AnnouncementError extends Error {
  constructor(public code: AnnouncementProblem | 'not_found' | 'conflict', detail = '') {
    super(code + (detail ? ': ' + detail : ''));
  }
}

/** Sprawdzenia wspólne dla adapterów przed zapisem. */
export function assertAnnouncementSavable(a: Announcement): void {
  const problems = validateAnnouncement(a);
  if (problems.length) throw new AnnouncementError(problems[0]!, problems.join(','));
}

/**
 * Kontrakt repozytorium ogłoszeń: ten sam dla SQLite (desktop) i PostgreSQL (chmura).
 * Zapis z revision równym zapisanemu (albo 0 dla nowego) podnosi numer; inny numer to konflikt (zmiana w innym miejscu).
 */
export interface AnnouncementRepository {
  saveCategory(c: AnnouncementCategory): Promise<void>;
  listCategories(): Promise<AnnouncementCategory[]>;
  /** Usunięcie kategorii zostawia ogłoszenia bez kategorii. */
  deleteCategory(id: string): Promise<void>;
  /** Zwraca zapisane ogłoszenie z nowym revision i czasem zmiany. */
  saveAnnouncement(a: Announcement): Promise<Announcement>;
  getAnnouncement(id: string): Promise<Announcement | null>;
  /** Lista od ostatnio zmienionych; categoryId zawęża do kategorii (null: bez kategorii). */
  listAnnouncements(categoryId?: string | null): Promise<Announcement[]>;
  deleteAnnouncement(id: string): Promise<void>;
}

/** Kolejność listy: od ostatnio zmienionych, przy równym czasie po nazwie. */
export function compareAnnouncements(a: Announcement, b: Announcement): number {
  return b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title, 'pl');
}

/** Czas zmiany rosnący także przy kilku zapisach w tej samej milisekundzie. */
export function nextTimestamp(prev: string | undefined): string {
  const now = new Date();
  if (prev && now.toISOString() <= prev) return new Date(new Date(prev).getTime() + 1).toISOString();
  return now.toISOString();
}

/** Repozytorium w pamięci: wzorzec zachowania dla adapterów i testów interfejsu. */
export class MemoryAnnouncementRepository implements AnnouncementRepository {
  private cats = new Map<string, AnnouncementCategory>();
  private items = new Map<string, Announcement>();
  private last: string | undefined;
  async saveCategory(c: AnnouncementCategory) { this.cats.set(c.id, {...c}); }
  async listCategories() { return [...this.cats.values()].map(c => ({...c})).sort((a, b) => a.name.localeCompare(b.name, 'pl')); }
  async deleteCategory(id: string) {
    this.cats.delete(id);
    for (const a of this.items.values()) if (a.categoryId === id) a.categoryId = null;
  }
  async saveAnnouncement(a: Announcement) {
    assertAnnouncementSavable(a);
    if (a.categoryId !== null && !this.cats.has(a.categoryId)) throw new AnnouncementError('not_found', 'category');
    const stored = this.items.get(a.id);
    if ((stored?.revision ?? 0) !== a.revision) throw new AnnouncementError('conflict', String(stored?.revision ?? 0));
    this.last = nextTimestamp(this.last);
    const saved = {...structuredClone(a), revision: a.revision + 1, updatedAt: this.last};
    this.items.set(a.id, saved);
    return structuredClone(saved);
  }
  async getAnnouncement(id: string) { return structuredClone(this.items.get(id) ?? null); }
  async listAnnouncements(categoryId?: string | null) {
    return [...this.items.values()].filter(a => categoryId === undefined || a.categoryId === categoryId).map(a => structuredClone(a)).sort(compareAnnouncements);
  }
  async deleteAnnouncement(id: string) { this.items.delete(id); }
}
