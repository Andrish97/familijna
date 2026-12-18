// Multimedia w lokalnej bazie desktopu (VO-030): adapter SQLite kontraktu MediaRepository z @verseon/core.
// Wpis wskazuje plik magazynu (assets) i rejestruje powiązanie 'media', więc usuwanie pliku ostrzega o użyciu.
// Rozmiar pochodzi z magazynu, nie z wpisu.
import {DEFAULT_SORT, type MediaFolder, type MediaItem, type MediaRepository, type MediaRoot, type MediaSort, MEDIA_ROOTS, MEDIA_TYPES, MediaError,
  assertMediaName, compareMedia} from '@verseon/core';
import {linkAsset, unlinkAsset} from './assets';
import type {Workspace} from './workspace';

interface FolderRow {id: string; root: MediaRoot; name: string; sort_by: MediaSort['by']; sort_dir: MediaSort['dir']}
interface ItemRow {id: string; root: MediaRoot; folder_id: string | null; asset_id: string; name: string; media_type: MediaItem['mediaType']; size: number; created_at: string}

const toFolder = (r: FolderRow): MediaFolder => ({id: r.id, root: r.root, name: r.name, sort: {by: r.sort_by, dir: r.sort_dir}});
const toItem = (r: ItemRow): MediaItem => ({id: r.id, root: r.root, folderId: r.folder_id, assetId: r.asset_id, name: r.name, mediaType: r.media_type,
  size: r.size, createdAt: r.created_at});
const ITEM = 'SELECT i.id, i.root, i.folder_id, i.asset_id, i.name, i.media_type, a.size, i.created_at FROM media_items i JOIN assets a ON a.id = i.asset_id';

export class SqliteMediaRepository implements MediaRepository {
  constructor(private ws: Workspace) {}

  async saveFolder(f: MediaFolder): Promise<void> {
    assertMediaName(f.name);
    const db = this.ws.db;
    const stored = db.prepare('SELECT root FROM media_folders WHERE id = ?').get(f.id) as {root: MediaRoot} | undefined;
    if (stored && stored.root !== f.root) throw new MediaError('cross_root');
    const lower = f.name.trim().toLowerCase();
    const others = db.prepare('SELECT name FROM media_folders WHERE root = ? AND id <> ?').all(f.root, f.id) as {name: string}[];
    if (others.some(o => o.name.trim().toLowerCase() === lower)) throw new MediaError('duplicate_name', f.name);
    db.prepare(`INSERT INTO media_folders (id, root, name, sort_by, sort_dir) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, sort_by = excluded.sort_by, sort_dir = excluded.sort_dir`)
      .run(f.id, f.root, f.name, f.sort.by, f.sort.dir);
  }

  async listFolders(root: MediaRoot): Promise<MediaFolder[]> {
    return (this.ws.db.prepare('SELECT * FROM media_folders WHERE root = ?').all(root) as unknown as FolderRow[]).map(toFolder)
      .sort((a, b) => a.name.localeCompare(b.name, 'pl', {numeric: true}));
  }

  async deleteFolder(id: string): Promise<void> {
    if (this.ws.db.prepare('SELECT 1 FROM media_items WHERE folder_id = ?').get(id)) throw new MediaError('not_empty');
    this.ws.db.prepare('DELETE FROM media_folders WHERE id = ?').run(id);
  }

  private checkFolder(root: MediaRoot, folderId: string | null) {
    if (folderId === null) return;
    const f = this.ws.db.prepare('SELECT root FROM media_folders WHERE id = ?').get(folderId) as {root: MediaRoot} | undefined;
    if (!f) throw new MediaError('not_found', 'folder');
    if (f.root !== root) throw new MediaError('cross_root');
  }

  async addItem(item: MediaItem): Promise<MediaItem> {
    assertMediaName(item.name);
    if (!MEDIA_ROOTS.includes(item.root) || !MEDIA_TYPES.includes(item.mediaType)) throw new MediaError('invalid_item');
    this.checkFolder(item.root, item.folderId);
    const db = this.ws.db;
    if (!db.prepare('SELECT 1 FROM assets WHERE id = ?').get(item.assetId)) throw new MediaError('not_found', 'asset');
    if (db.prepare('SELECT 1 FROM media_items WHERE id = ?').get(item.id)) throw new MediaError('invalid_item', 'id');
    this.ws.transaction(() => {
      db.prepare('INSERT INTO media_items (id, root, folder_id, asset_id, name, media_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(item.id, item.root, item.folderId, item.assetId, item.name, item.mediaType, item.createdAt);
      linkAsset(this.ws, item.assetId, {owner_kind: 'media', owner_id: item.id});
    });
    return (await this.getItem(item.id))!;
  }

  async getItem(id: string): Promise<MediaItem | null> {
    const r = this.ws.db.prepare(`${ITEM} WHERE i.id = ?`).get(id) as ItemRow | undefined;
    return r ? toItem(r) : null;
  }

  async listItems(root: MediaRoot, folderId: string | null, sort: MediaSort = DEFAULT_SORT): Promise<MediaItem[]> {
    const rows = folderId === null ? this.ws.db.prepare(`${ITEM} WHERE i.root = ? AND i.folder_id IS NULL`).all(root)
      : this.ws.db.prepare(`${ITEM} WHERE i.root = ? AND i.folder_id = ?`).all(root, folderId);
    return (rows as unknown as ItemRow[]).map(toItem).sort(compareMedia(sort));
  }

  async moveItem(id: string, folderId: string | null): Promise<void> {
    const i = await this.getItem(id);
    if (!i) throw new MediaError('not_found');
    this.checkFolder(i.root, folderId);
    this.ws.db.prepare('UPDATE media_items SET folder_id = ? WHERE id = ?').run(folderId, id);
  }

  async renameItem(id: string, name: string): Promise<void> {
    assertMediaName(name);
    if (!this.ws.db.prepare('UPDATE media_items SET name = ? WHERE id = ?').run(name, id).changes) throw new MediaError('not_found');
  }

  async deleteItem(id: string): Promise<void> {
    const i = await this.getItem(id);
    if (!i) return;
    this.ws.transaction(() => {
      this.ws.db.prepare('DELETE FROM media_items WHERE id = ?').run(id);
      unlinkAsset(this.ws, i.assetId, {owner_kind: 'media', owner_id: id});
    });
  }
}
