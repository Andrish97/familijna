// Pieśni w lokalnej bazie desktopu (VO-030): adapter SQLite kontraktu SongRepository z @verseon/core.
// Zapis pieśni zastępuje ją w całości w jednej transakcji (wersje i części w podanej kolejności).
import {type Song, type SongRepository, type SongSection, type Songbook, SongError, assertSavable, compareSongNumbers} from '@verseon/core';
import type {Workspace} from './workspace';

interface BookRow {id: string; title: string; description: string; authors: string; edition: string; languages: string; license: string; read_only: number}

const toBook = (r: BookRow): Songbook => ({id: r.id, title: r.title, description: r.description, authors: r.authors, edition: r.edition,
  languages: JSON.parse(r.languages) as string[], license: r.license, readOnly: r.read_only === 1});

export class SqliteSongRepository implements SongRepository {
  constructor(private ws: Workspace) {}

  async saveSongbook(b: Songbook): Promise<void> {
    this.ws.db.prepare(`INSERT INTO songbooks (id, title, description, authors, edition, languages, license, read_only) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET title = excluded.title, description = excluded.description, authors = excluded.authors, edition = excluded.edition,
      languages = excluded.languages, license = excluded.license, read_only = excluded.read_only`)
      .run(b.id, b.title, b.description, b.authors, b.edition, JSON.stringify(b.languages), b.license, b.readOnly ? 1 : 0);
  }

  async getSongbook(id: string): Promise<Songbook | null> {
    const r = this.ws.db.prepare('SELECT * FROM songbooks WHERE id = ?').get(id) as BookRow | undefined;
    return r ? toBook(r) : null;
  }

  async listSongbooks(): Promise<Songbook[]> {
    return (this.ws.db.prepare('SELECT * FROM songbooks').all() as unknown as BookRow[]).map(toBook).sort((a, b) => a.title.localeCompare(b.title, 'pl'));
  }

  async saveSong(song: Song): Promise<void> {
    assertSavable(song, await this.getSongbook(song.songbookId));
    const db = this.ws.db;
    if (song.number !== '' && db.prepare('SELECT 1 FROM songs WHERE songbook_id = ? AND number = ? AND id <> ?').get(song.songbookId, song.number, song.id)) {
      throw new SongError('duplicate_number', song.number);
    }
    this.ws.transaction(() => {
      db.prepare('DELETE FROM songs WHERE id = ?').run(song.id);
      db.prepare('INSERT INTO songs (id, songbook_id, number, authors) VALUES (?, ?, ?, ?)').run(song.id, song.songbookId, song.number, song.authors);
      const version = db.prepare('INSERT INTO song_versions (id, song_id, position, language, title, author, translator) VALUES (?, ?, ?, ?, ?, ?, ?)');
      song.versions.forEach((v, i) => version.run(v.id, song.id, i, v.language, v.title, v.author, v.translator));
      const section = db.prepare('INSERT INTO song_sections (id, song_id, position, type, number, name) VALUES (?, ?, ?, ?, ?, ?)');
      const text = db.prepare('INSERT INTO song_section_texts (section_id, version_id, text) VALUES (?, ?, ?)');
      song.sections.forEach((s, i) => {
        section.run(s.id, song.id, i, s.type, s.number, s.name);
        for (const v of song.versions) if (v.id in s.texts) text.run(s.id, v.id, s.texts[v.id]!);
      });
    });
  }

  async getSong(id: string): Promise<Song | null> {
    const db = this.ws.db;
    const s = db.prepare('SELECT id, songbook_id, number, authors FROM songs WHERE id = ?').get(id) as {id: string; songbook_id: string; number: string; authors: string} | undefined;
    if (!s) return null;
    const versions = db.prepare('SELECT id, language, title, author, translator FROM song_versions WHERE song_id = ? ORDER BY position').all(id) as unknown as Song['versions'];
    const rows = db.prepare('SELECT id, type, number, name FROM song_sections WHERE song_id = ? ORDER BY position').all(id) as unknown as Omit<SongSection, 'texts'>[];
    const texts = db.prepare('SELECT t.section_id, t.version_id, t.text FROM song_section_texts t JOIN song_sections s ON s.id = t.section_id WHERE s.song_id = ?')
      .all(id) as {section_id: string; version_id: string; text: string}[];
    const sections = rows.map(r => ({...r, texts: Object.fromEntries(texts.filter(t => t.section_id === r.id).map(t => [t.version_id, t.text]))}));
    return {id: s.id, songbookId: s.songbook_id, number: s.number, authors: s.authors, versions: versions.map(v => ({...v})), sections};
  }

  async listSongs(songbookId: string): Promise<Song[]> {
    const ids = this.ws.db.prepare('SELECT id FROM songs WHERE songbook_id = ?').all(songbookId) as {id: string}[];
    const songs = (await Promise.all(ids.map(r => this.getSong(r.id)))).filter((s): s is Song => !!s);
    return songs.sort((a, b) => compareSongNumbers(a.number, b.number));
  }

  async deleteSong(id: string): Promise<void> {
    const s = this.ws.db.prepare('SELECT songbook_id FROM songs WHERE id = ?').get(id) as {songbook_id: string} | undefined;
    if (!s) return;
    if ((await this.getSongbook(s.songbook_id))?.readOnly) throw new SongError('read_only');
    this.ws.db.prepare('DELETE FROM songs WHERE id = ?').run(id);
  }
}
