// Magazyn plików (§16.1, VO-029): import kopiuje plik do zarządzanego folderu (assets/media, assets/view-assets, assets/protected),
// liczy SHA-256 w trakcie kopiowania i zapisuje metadane w bazie. Kopia najpierw trafia do temp/*.part, potem jedną zmianą nazwy
// na miejsce, a dopiero wtedy powstaje wiersz; błąd po drodze usuwa plik. Sprzątanie przy starcie usuwa resztki przerwanych
// importów (temp/*.part i pliki magazynu bez wiersza). Ten sam plik tego samego rodzaju nie jest kopiowany drugi raz.
// Usunięcie pliku używanego (powiązania w asset_links: plany, widoki…) wymaga potwierdzenia (force).
import {createHash, randomUUID} from 'node:crypto';
import {createReadStream, createWriteStream} from 'node:fs';
import {readdir, rename, rm, stat} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {type Workspace, WorkspaceError} from './workspace';

export type AssetKind = 'media' | 'view-asset' | 'protected';
export type OwnerKind = 'project' | 'plan' | 'view' | 'announcement' | 'song' | 'media';
export interface AssetRow {id: string; kind: AssetKind; name: string; path: string; mime: string; size: number; sha256: string; created_at: string}
export interface Usage {owner_kind: OwnerKind; owner_id: string}

const DIR: Record<AssetKind, string> = {media: 'assets/media', 'view-asset': 'assets/view-assets', protected: 'assets/protected'};
const COLS = 'id, kind, name, path, mime, size, sha256, created_at';
const UUID_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z0-9]{1,10})?$/;

/** Rozszerzenie zachowane w nazwie pliku magazynu (odtwarzacze rozpoznają format), tylko bezpieczne znaki. */
const safeExt = (file: string) => {
  const e = extname(file).toLowerCase();
  return /^\.[a-z0-9]{1,10}$/.test(e) ? e : '';
};

export async function importFile(ws: Workspace, source: string, kind: AssetKind, opts: {name?: string; mime?: string} = {}): Promise<AssetRow> {
  if (!(kind in DIR)) throw new WorkspaceError('invalid_file', 'kind');
  const info = await stat(source).catch(() => null);
  if (!info?.isFile()) throw new WorkspaceError('invalid_file', 'source');
  const id = randomUUID();
  const part = join(ws.root, 'temp', id + '.part');
  const hash = createHash('sha256');
  let size = 0;
  try {
    await pipeline(createReadStream(source), new Transform({transform(chunk: Buffer, _enc, done) {
      hash.update(chunk); size += chunk.length; done(null, chunk);
    }}), createWriteStream(part, {flags: 'wx', flush: true}));
  } catch (e) {
    await rm(part, {force: true});
    throw new WorkspaceError('invalid_file', (e as Error).message);
  }
  const sha256 = hash.digest('hex');
  const same = ws.db.prepare(`SELECT ${COLS} FROM assets WHERE kind = ? AND sha256 = ? AND size = ? LIMIT 1`).get(kind, sha256, size) as AssetRow | undefined;
  if (same) {
    await rm(part, {force: true});
    return same;
  }
  const rel = `${DIR[kind]}/${id}${safeExt(opts.name || source)}`;
  const name = String(opts.name || source.split(/[\\/]/).pop() || '').slice(0, 255);
  try {
    await rename(part, join(ws.root, rel));
    ws.db.prepare('INSERT INTO assets (id, kind, name, path, mime, size, sha256) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, kind, name, rel, opts.mime || 'application/octet-stream', size, sha256);
  } catch (e) {
    await rm(part, {force: true});
    await rm(join(ws.root, rel), {force: true});
    throw new WorkspaceError('invalid_file', (e as Error).message);
  }
  return getAsset(ws, id);
}

export function getAsset(ws: Workspace, id: string): AssetRow {
  const row = ws.db.prepare(`SELECT ${COLS} FROM assets WHERE id = ?`).get(String(id)) as AssetRow | undefined;
  if (!row) throw new WorkspaceError('not_found');
  return row;
}

export const assetPath = (ws: Workspace, a: AssetRow) => join(ws.root, a.path);

export function linkAsset(ws: Workspace, id: string, owner: Usage): void {
  ws.db.prepare('INSERT OR IGNORE INTO asset_links (asset_id, owner_kind, owner_id) VALUES (?, ?, ?)').run(String(id), owner.owner_kind, owner.owner_id);
}

export function unlinkAsset(ws: Workspace, id: string, owner: Usage): void {
  ws.db.prepare('DELETE FROM asset_links WHERE asset_id = ? AND owner_kind = ? AND owner_id = ?').run(String(id), owner.owner_kind, owner.owner_id);
}

export function assetUsage(ws: Workspace, id: string): Usage[] {
  return ws.db.prepare('SELECT owner_kind, owner_id FROM asset_links WHERE asset_id = ? ORDER BY owner_kind, owner_id').all(String(id)) as unknown as Usage[];
}

/** Usuwa plik i wiersz. Plik używany (powiązania) tylko z force, po ostrzeżeniu w interfejsie; powiązania znikają razem z nim. */
export async function deleteAsset(ws: Workspace, id: string, {force = false} = {}): Promise<void> {
  const a = getAsset(ws, id);
  const used = assetUsage(ws, id);
  if (used.length && !force) throw new WorkspaceError('asset_in_use', String(used.length));
  ws.db.prepare('DELETE FROM assets WHERE id = ?').run(a.id);
  await rm(assetPath(ws, a), {force: true});
}

/** Sprawdza, czy plik na dysku ma zapisany rozmiar i sumę. */
export async function verifyAsset(ws: Workspace, id: string): Promise<boolean> {
  const a = getAsset(ws, id);
  const hash = createHash('sha256');
  let size = 0;
  try {
    for await (const chunk of createReadStream(assetPath(ws, a))) { hash.update(chunk as Buffer); size += (chunk as Buffer).length; }
  } catch { return false; }
  return size === a.size && hash.digest('hex') === a.sha256;
}

/**
 * Sprzątanie przy starcie: resztki przerwanych importów (temp/*.part) i pliki magazynu bez wiersza w bazie (przerwa między
 * zmianą nazwy a zapisem). Usuwa tylko pliki o nazwach nadawanych przez magazyn. Zwraca też wiersze, których plików brakuje.
 */
export async function cleanupAssets(ws: Workspace): Promise<{removed: number; missing: string[]}> {
  let removed = 0;
  for (const f of await readdir(join(ws.root, 'temp')).catch(() => [] as string[])) {
    if (!f.endsWith('.part')) continue;
    await rm(join(ws.root, 'temp', f), {force: true});
    removed++;
  }
  const known = new Set((ws.db.prepare('SELECT path FROM assets').all() as {path: string}[]).map(r => r.path));
  for (const dir of Object.values(DIR)) {
    for (const f of await readdir(join(ws.root, dir)).catch(() => [] as string[])) {
      if (!UUID_FILE.test(f) || known.has(`${dir}/${f}`)) continue;
      await rm(join(ws.root, dir, f), {force: true});
      removed++;
    }
  }
  const missing: string[] = [];
  for (const r of ws.db.prepare('SELECT id, path FROM assets').all() as {id: string; path: string}[]) {
    if (!(await stat(join(ws.root, r.path)).catch(() => null))) missing.push(r.id);
  }
  return {removed, missing};
}
