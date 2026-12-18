// Wspólny zestaw testów kontraktu MediaRepository (§20.1). Fabryka podaje repozytorium i sposób utworzenia pliku
// w magazynie danego adaptera (w SQLite wiersz assets), bo wpis multimediów zawsze wskazuje plik magazynu.
import {describe, expect, it} from 'vitest';
import type {MediaFolder, MediaItem, MediaRepository, MediaRoot} from './media';

let n = 0;
export const mediaUid = () => `00000000-0000-4000-a000-${String(++n).padStart(12, '0')}`;

export interface MediaFixture {repo: MediaRepository; newAsset: (size: number) => Promise<string>}

export const folder = (name: string, over: Partial<MediaFolder> = {}): MediaFolder => ({id: mediaUid(), root: 'local', name, sort: {by: 'name', dir: 'asc'}, ...over});

export function mediaRepositoryContract(name: string, make: () => Promise<MediaFixture> | MediaFixture) {
  describe(`kontrakt MediaRepository: ${name}`, () => {
    const item = async (fx: MediaFixture, name: string, over: Partial<MediaItem> = {}): Promise<MediaItem> => {
      const size = over.size ?? 100;
      return fx.repo.addItem({id: mediaUid(), root: 'local' as MediaRoot, folderId: null, assetId: await fx.newAsset(size), name, mediaType: 'image',
        size, createdAt: '2026-12-18T10:00:00.000Z', ...over});
    };

    it('pliki w korzeniu i w folderze, sortowanie naturalne po nazwie, dacie, typie i rozmiarze', async () => {
      const fx = await make();
      const f = folder('Niedziela');
      await fx.repo.saveFolder(f);
      expect(await fx.repo.listFolders('local')).toEqual([f]);
      expect(await fx.repo.listFolders('cloud')).toEqual([]);
      const a = await item(fx, 'slajd 10.png', {folderId: f.id, size: 300, createdAt: '2026-12-18T09:00:00.000Z'});
      const b = await item(fx, 'slajd 2.png', {folderId: f.id, size: 100, createdAt: '2026-12-18T11:00:00.000Z'});
      const c = await item(fx, 'pieśń.mp3', {folderId: f.id, size: 200, mediaType: 'audio', createdAt: '2026-12-18T10:00:00.000Z'});
      const root = await item(fx, 'logo.png');
      expect(await fx.repo.getItem(a.id)).toEqual(a);
      const ids = async (sort?: Parameters<MediaRepository['listItems']>[2]) => (await fx.repo.listItems('local', f.id, sort)).map(i => i.id);
      expect(await ids()).toEqual([c.id, b.id, a.id]);
      expect(await ids({by: 'date', dir: 'asc'})).toEqual([a.id, c.id, b.id]);
      expect(await ids({by: 'size', dir: 'desc'})).toEqual([a.id, c.id, b.id]);
      expect(await ids({by: 'type', dir: 'asc'})).toEqual([b.id, a.id, c.id]);
      expect((await fx.repo.listItems('local', null)).map(i => i.id)).toEqual([root.id]);
    });

    it('najwyżej jeden poziom folderów i nazwy unikalne w korzeniu; przeniesienie w obrębie korzenia', async () => {
      const fx = await make();
      const f = folder('Zdjęcia');
      await fx.repo.saveFolder(f);
      await expect(fx.repo.saveFolder(folder('zdjęcia'))).rejects.toThrow(/duplicate_name/);
      await fx.repo.saveFolder(folder('Zdjęcia', {root: 'cloud'}));
      await expect(fx.repo.saveFolder(folder('a/b'))).rejects.toThrow(/invalid_name/);
      await expect(fx.repo.saveFolder({...f, root: 'cloud'})).rejects.toThrow(/cross_root/);
      await fx.repo.saveFolder({...f, name: 'Zdjęcia 2026', sort: {by: 'date', dir: 'desc'}});
      expect((await fx.repo.listFolders('local'))[0]).toEqual({...f, name: 'Zdjęcia 2026', sort: {by: 'date', dir: 'desc'}});
      const i = await item(fx, 'a.jpg');
      await fx.repo.moveItem(i.id, f.id);
      expect((await fx.repo.getItem(i.id))!.folderId).toBe(f.id);
      const cloud = folder('Chmura', {root: 'cloud'});
      await fx.repo.saveFolder(cloud);
      await expect(fx.repo.moveItem(i.id, cloud.id)).rejects.toThrow(/cross_root/);
      await expect(fx.repo.moveItem(i.id, mediaUid())).rejects.toThrow(/not_found/);
      await expect(item(fx, 'x.jpg', {folderId: cloud.id})).rejects.toThrow(/cross_root/);
    });

    it('folder z plikami nie znika po cichu; zmiana nazwy i usunięcie wpisu', async () => {
      const fx = await make();
      const f = folder('Ogłoszenia');
      await fx.repo.saveFolder(f);
      const i = await item(fx, 'plakat.png', {folderId: f.id});
      await expect(fx.repo.deleteFolder(f.id)).rejects.toThrow(/not_empty/);
      await fx.repo.renameItem(i.id, 'plakat 2.png');
      expect((await fx.repo.getItem(i.id))!.name).toBe('plakat 2.png');
      await expect(fx.repo.renameItem(i.id, '  ')).rejects.toThrow(/invalid_name/);
      await fx.repo.deleteItem(i.id);
      expect(await fx.repo.getItem(i.id)).toBeNull();
      await fx.repo.deleteFolder(f.id);
      expect(await fx.repo.listFolders('local')).toEqual([]);
    });
  });
}
