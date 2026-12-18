// Biblia w lokalnej bazie desktopu (VO-030): adapter SQLite kontraktu BibleRepository z @verseon/core.
// Werset przechowywany jako księga, rozdział i numer (rozdział czytany indeksem); mapa jako grupy w kolejności wydania.
import {type BibleEdition, type BibleRepository, type EditionMapping, type MappingGroup, type Verse, BibleError, assertEdition, assertMapping,
  assertVerses} from '@verseon/core';
import type {Workspace} from './workspace';

interface EditionRow {id: string; title: string; abbreviation: string; language: string; license: string; read_only: number}
interface VerseRow {book: string; chapter: number; verse: number; text: string}

const toEdition = (r: EditionRow): BibleEdition => ({id: r.id, title: r.title, abbreviation: r.abbreviation, language: r.language, license: r.license,
  readOnly: r.read_only === 1});
const split = (key: string) => { const [book, c, v] = key.split('.'); return [book!, Number(c), Number(v)] as const; };
const toVerse = (r: VerseRow): Verse => ({key: `${r.book}.${r.chapter}.${r.verse}`, text: r.text});

export class SqliteBibleRepository implements BibleRepository {
  constructor(private ws: Workspace) {}

  private need(id: string) {
    if (!this.ws.db.prepare('SELECT 1 FROM bible_editions WHERE id = ?').get(id)) throw new BibleError('not_found', 'edition');
  }

  async saveEdition(e: BibleEdition): Promise<void> {
    assertEdition(e);
    this.ws.db.prepare(`INSERT INTO bible_editions (id, title, abbreviation, language, license, read_only) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET title = excluded.title, abbreviation = excluded.abbreviation, language = excluded.language,
      license = excluded.license, read_only = excluded.read_only`).run(e.id, e.title, e.abbreviation, e.language, e.license, e.readOnly ? 1 : 0);
  }

  async getEdition(id: string): Promise<BibleEdition | null> {
    const r = this.ws.db.prepare('SELECT * FROM bible_editions WHERE id = ?').get(id) as EditionRow | undefined;
    return r ? toEdition(r) : null;
  }

  async listEditions(): Promise<BibleEdition[]> {
    return (this.ws.db.prepare('SELECT * FROM bible_editions').all() as unknown as EditionRow[]).map(toEdition).sort((a, b) => a.title.localeCompare(b.title, 'pl'));
  }

  async deleteEdition(id: string): Promise<void> {
    this.ws.db.prepare('DELETE FROM bible_editions WHERE id = ?').run(id);
  }

  async putVerses(editionId: string, verses: Verse[]): Promise<void> {
    this.need(editionId);
    assertVerses(verses);
    const ins = this.ws.db.prepare(`INSERT INTO bible_verses (edition_id, book, chapter, verse, text) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (edition_id, book, chapter, verse) DO UPDATE SET text = excluded.text`);
    this.ws.transaction(() => { for (const v of verses) ins.run(editionId, ...split(v.key), v.text); });
  }

  async getVerses(editionId: string, keys: string[]): Promise<Verse[]> {
    const get = this.ws.db.prepare('SELECT book, chapter, verse, text FROM bible_verses WHERE edition_id = ? AND book = ? AND chapter = ? AND verse = ?');
    return keys.flatMap(k => {
      const r = get.get(editionId, ...split(k)) as VerseRow | undefined;
      return r ? [toVerse(r)] : [];
    });
  }

  async chapter(editionId: string, book: string, chapter: number): Promise<Verse[]> {
    return (this.ws.db.prepare('SELECT book, chapter, verse, text FROM bible_verses WHERE edition_id = ? AND book = ? AND chapter = ? ORDER BY verse')
      .all(editionId, book, chapter) as unknown as VerseRow[]).map(toVerse);
  }

  async saveMapping(m: EditionMapping): Promise<void> {
    this.need(m.editionId);
    assertMapping(m);
    const db = this.ws.db;
    this.ws.transaction(() => {
      db.prepare('DELETE FROM bible_mapping_groups WHERE edition_id = ?').run(m.editionId);
      const ins = db.prepare('INSERT INTO bible_mapping_groups (edition_id, position, local, org, status) VALUES (?, ?, ?, ?, ?)');
      m.groups.forEach((g, i) => ins.run(m.editionId, i, JSON.stringify(g.local), JSON.stringify(g.org), g.status));
    });
  }

  async getMapping(editionId: string): Promise<EditionMapping | null> {
    if (!(await this.getEdition(editionId))) return null;
    const rows = this.ws.db.prepare('SELECT local, org, status FROM bible_mapping_groups WHERE edition_id = ? ORDER BY position').all(editionId) as
      {local: string; org: string; status: MappingGroup['status']}[];
    if (!rows.length) return null;
    return {editionId, groups: rows.map(r => ({local: JSON.parse(r.local) as string[], org: JSON.parse(r.org) as string[], status: r.status}))};
  }
}
