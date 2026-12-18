import {createHash} from 'node:crypto';
import {existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {assetPath, assetUsage, cleanupAssets, deleteAsset, importFile, linkAsset, unlinkAsset, verifyAsset} from './assets';
import {Workspace} from './workspace';

const roots: string[] = [];
const dir = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-assets-')); roots.push(d); return d; };
afterEach(() => { for (const d of roots.splice(0)) rmSync(d, {recursive: true, force: true}); });
const file = (name: string, body: string | Buffer) => { const p = join(dir(), name); writeFileSync(p, body); return p; };

describe('magazyn plików (§16.1, VO-029)', () => {
  it('import kopiuje do assets/media z sumą, rozmiarem i rozszerzeniem; źródło niepotrzebne do dalszej pracy', async () => {
    const ws = Workspace.open(dir());
    const src = file('Kazanie 1.MP4', Buffer.alloc(300_000, 7));
    const a = await importFile(ws, src, 'media', {mime: 'video/mp4'});
    expect(a.path).toMatch(/^assets\/media\/[0-9a-f-]{36}\.mp4$/);
    expect([a.name, a.size, a.mime]).toEqual(['Kazanie 1.MP4', 300_000, 'video/mp4']);
    expect(a.sha256).toBe(createHash('sha256').update(Buffer.alloc(300_000, 7)).digest('hex'));
    rmSync(src);
    expect(await verifyAsset(ws, a.id)).toBe(true);
    expect(readdirSync(join(ws.root, 'temp'))).toEqual([]);
    ws.close();
  });

  it('ten sam plik tego samego rodzaju nie jest kopiowany drugi raz, inny rodzaj tak', async () => {
    const ws = Workspace.open(dir());
    const a = await importFile(ws, file('a.png', 'obraz'), 'view-asset');
    const b = await importFile(ws, file('kopia.png', 'obraz'), 'view-asset');
    const c = await importFile(ws, file('a.png', 'obraz'), 'media');
    expect(b.id).toBe(a.id);
    expect(c.id).not.toBe(a.id);
    expect(readdirSync(join(ws.root, 'assets/view-assets'))).toHaveLength(1);
    ws.close();
  });

  it('usunięcie używanego pliku wymaga potwierdzenia; potem znika plik, wiersz i powiązania', async () => {
    const ws = Workspace.open(dir());
    const a = await importFile(ws, file('tlo.jpg', 'jpg'), 'view-asset');
    linkAsset(ws, a.id, {owner_kind: 'view', owner_id: 'widok-1'});
    linkAsset(ws, a.id, {owner_kind: 'plan', owner_id: 'plan-1'});
    linkAsset(ws, a.id, {owner_kind: 'plan', owner_id: 'plan-1'});
    expect(assetUsage(ws, a.id)).toEqual([{owner_kind: 'plan', owner_id: 'plan-1'}, {owner_kind: 'view', owner_id: 'widok-1'}]);
    await expect(deleteAsset(ws, a.id)).rejects.toThrow(/asset_in_use: 2/);
    unlinkAsset(ws, a.id, {owner_kind: 'plan', owner_id: 'plan-1'});
    await expect(deleteAsset(ws, a.id)).rejects.toThrow(/asset_in_use: 1/);
    const path = assetPath(ws, a);
    await deleteAsset(ws, a.id, {force: true});
    expect(existsSync(path)).toBe(false);
    expect(ws.db.prepare('SELECT count(*) AS n FROM asset_links').get()).toEqual({n: 0});
    ws.close();
  });

  it('sprzątanie po przerwanym imporcie: resztki w temp i pliki bez wiersza znikają, cudze pliki zostają, brakujące są zgłaszane', async () => {
    const root = dir();
    const ws = Workspace.open(root);
    const kept = await importFile(ws, file('a.mp3', 'dźwięk'), 'media');
    writeFileSync(join(root, 'temp', crypto.randomUUID() + '.part'), 'połowa');
    writeFileSync(join(root, 'assets/media', crypto.randomUUID() + '.mp4'), 'bez wiersza');
    writeFileSync(join(root, 'assets/media', 'notatka.txt'), 'nie z magazynu');
    const lost = await importFile(ws, file('b.mp3', 'inny'), 'media');
    rmSync(assetPath(ws, lost));
    expect(await cleanupAssets(ws)).toEqual({removed: 2, missing: [lost.id]});
    expect(readdirSync(join(root, 'assets/media')).sort()).toEqual([kept.path.split('/').pop(), 'notatka.txt'].sort());
    expect(await verifyAsset(ws, lost.id)).toBe(false);
    ws.close();
  });

  it('zły plik źródłowy i rodzaj są odrzucane bez śladów', async () => {
    const ws = Workspace.open(dir());
    await expect(importFile(ws, join(ws.root, 'brak.mp4'), 'media')).rejects.toThrow(/invalid_file/);
    await expect(importFile(ws, ws.root, 'media')).rejects.toThrow(/invalid_file/);
    await expect(importFile(ws, file('x.bin', 'x'), 'inne' as 'media')).rejects.toThrow(/invalid_file/);
    expect(readdirSync(join(ws.root, 'temp'))).toEqual([]);
    ws.close();
  });
});
