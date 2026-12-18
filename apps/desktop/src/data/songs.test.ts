import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {book, song, songRepositoryContract} from '@verseon/core/songs.contract';
import {SqliteSongRepository} from './songs';
import {Workspace} from './workspace';

const opened: Workspace[] = [];
const roots: string[] = [];
const open = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-songs-')); roots.push(d); const ws = Workspace.open(d); opened.push(ws); return ws; };
afterAll(() => { for (const ws of opened) ws.close(); for (const d of roots) rmSync(d, {recursive: true, force: true}); });

songRepositoryContract('SQLite (desktop)', () => new SqliteSongRepository(open()));

describe('pieśni w SQLite: więzy bazy niezależnie od walidacji', () => {
  it('baza sama nie przyjmie piątej wersji ani tego samego języka dwa razy', () => {
    const ws = open();
    const b = book();
    void new SqliteSongRepository(ws).saveSongbook(b);
    ws.db.prepare('INSERT INTO songs (id, songbook_id, number) VALUES (?, ?, ?)').run(b.id.replace(/.$/, 'f'), b.id, '1');
    const v = ws.db.prepare('INSERT INTO song_versions (id, song_id, position, language) VALUES (?, ?, ?, ?)');
    const songId = b.id.replace(/.$/, 'f');
    ['pl', 'en', 'uk', 'de'].forEach((l, i) => v.run(crypto.randomUUID(), songId, i, l));
    expect(() => v.run(crypto.randomUUID(), songId, 4, 'fr')).toThrow();
    expect(() => v.run(crypto.randomUUID(), songId, 3, 'fr')).toThrow();
    ws.db.prepare('DELETE FROM song_versions WHERE song_id = ? AND position = 3').run(songId);
    expect(() => v.run(crypto.randomUUID(), songId, 3, 'PL')).toThrow();
  });

  it('pieśń zostaje po ponownym otwarciu bazy', async () => {
    const d = mkdtempSync(join(tmpdir(), 'verseon-songs-')); roots.push(d);
    const ws = Workspace.open(d);
    const b = book();
    const s = song(b.id, '3');
    await new SqliteSongRepository(ws).saveSongbook(b);
    await new SqliteSongRepository(ws).saveSong(s);
    ws.close();
    const again = Workspace.open(d); opened.push(again);
    expect(await new SqliteSongRepository(again).getSong(s.id)).toEqual(s);
  });
});
