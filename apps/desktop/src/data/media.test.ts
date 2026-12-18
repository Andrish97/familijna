import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {folder, mediaRepositoryContract, mediaUid} from '@verseon/core/media.contract';
import {assetUsage} from './assets';
import {SqliteMediaRepository} from './media';
import {Workspace} from './workspace';

const opened: Workspace[] = [];
const roots: string[] = [];
const open = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-media-')); roots.push(d); const ws = Workspace.open(d); opened.push(ws); return ws; };
afterAll(() => { for (const ws of opened) ws.close(); for (const d of roots) rmSync(d, {recursive: true, force: true}); });

/** Wiersz magazynu bez pliku: kontrakt sprawdza drzewo, nie kopiowanie (to robi assets.test.ts). */
const asset = (ws: Workspace, size: number) => {
  const id = crypto.randomUUID();
  ws.db.prepare('INSERT INTO assets (id, kind, name, path, size, sha256) VALUES (?, ?, ?, ?, ?, ?)').run(id, 'media', 'x', `assets/media/${id}`, size, 'a'.repeat(64));
  return id;
};

mediaRepositoryContract('SQLite (desktop)', () => {
  const ws = open();
  return {repo: new SqliteMediaRepository(ws), newAsset: async (size: number) => asset(ws, size)};
});

describe('multimedia w SQLite', () => {
  it('wpis rejestruje powiązanie z plikiem magazynu, usunięcie wpisu je zwalnia; usunięty plik zabiera wpis', async () => {
    const ws = open();
    const repo = new SqliteMediaRepository(ws);
    const assetId = asset(ws, 10);
    const item = await repo.addItem({id: mediaUid(), root: 'local', folderId: null, assetId, name: 'a.png', mediaType: 'image', size: 0, createdAt: 'x'});
    expect(item.size).toBe(10);
    expect(assetUsage(ws, assetId)).toEqual([{owner_kind: 'media', owner_id: item.id}]);
    await repo.deleteItem(item.id);
    expect(assetUsage(ws, assetId)).toEqual([]);
    const again = await repo.addItem({...item, id: mediaUid()});
    ws.db.prepare('DELETE FROM assets WHERE id = ?').run(assetId);
    expect(await repo.getItem(again.id)).toBeNull();
  });

  it('baza sama nie przyjmie pliku w folderze innego korzenia', async () => {
    const ws = open();
    const f = folder('Chmura', {root: 'cloud'});
    await new SqliteMediaRepository(ws).saveFolder(f);
    expect(() => ws.db.prepare('INSERT INTO media_items (id, root, folder_id, asset_id, name, media_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(mediaUid(), 'local', f.id, asset(ws, 1), 'a', 'image', 'x')).toThrow();
  });
});
