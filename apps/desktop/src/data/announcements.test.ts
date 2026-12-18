import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {announcement, announcementRepositoryContract} from '@verseon/core/announcements.contract';
import {SqliteAnnouncementRepository} from './announcements';
import {Workspace} from './workspace';

const opened: Workspace[] = [];
const roots: string[] = [];
const dir = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-ann-')); roots.push(d); return d; };
const open = () => { const ws = Workspace.open(dir()); opened.push(ws); return ws; };
afterAll(() => { for (const ws of opened) ws.close(); for (const d of roots) rmSync(d, {recursive: true, force: true}); });

announcementRepositoryContract('SQLite (desktop)', () => new SqliteAnnouncementRepository(open()));

describe('ogłoszenia w SQLite: więzy bazy niezależnie od walidacji', () => {
  it('baza sama nie przyjmie treści spoza JSON dokumentu ani nieznanego statusu', () => {
    const ws = open();
    const ins = ws.db.prepare('INSERT INTO announcements (id, title, doc, status, revision, updated_at) VALUES (?, ?, ?, ?, 1, ?)');
    const id = () => crypto.randomUUID();
    expect(() => ins.run(id(), 'a', '<p>html</p>', 'draft', 'x')).toThrow();
    expect(() => ins.run(id(), 'a', '{"type":"html"}', 'draft', 'x')).toThrow();
    expect(() => ins.run(id(), 'a', '{"type":"doc","content":[]}', 'live', 'x')).toThrow();
    expect(() => ins.run(id(), 'a', '{"type":"doc","content":[]}', 'draft', 'x')).not.toThrow();
  });

  it('ogłoszenie zostaje po ponownym otwarciu bazy', async () => {
    const d = dir();
    const ws = Workspace.open(d);
    const saved = await new SqliteAnnouncementRepository(ws).saveAnnouncement(announcement());
    ws.close();
    const again = Workspace.open(d); opened.push(again);
    expect(await new SqliteAnnouncementRepository(again).getAnnouncement(saved.id)).toEqual(saved);
  });
});
