// Multimedia (§8.1, §21.2, VO-030): drzewo materiałów nad magazynem plików (VO-029). Model wspólny dla desktopu i web.
// Dwa korzenie: lokalny (zarządzany folder desktopu) i chmura. W korzeniu najwyżej jeden poziom folderów: folder nie ma
// rodzica innego niż korzeń, więc głębszego drzewa nie da się zapisać. Tożsamość pliku to ID, nie ścieżka.
// Folder w planie (reguła §8.1, zapisana tutaj): plan wskazuje folder, a przy odtwarzaniu rozwija jego aktualną
// zawartość w sortowaniu zapisanym w folderze (expandFolder). Pliki dodane później pojawiają się w planie, usunięte znikają.

export const MEDIA_ROOTS = ['local', 'cloud'] as const;
export type MediaRoot = (typeof MEDIA_ROOTS)[number];
export const MEDIA_TYPES = ['image', 'video', 'audio', 'pdf', 'slides', 'other'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];
export const MEDIA_SORTS = ['name', 'date', 'type', 'size'] as const;
export type MediaSortBy = (typeof MEDIA_SORTS)[number];
export interface MediaSort {by: MediaSortBy; dir: 'asc' | 'desc'}
export const DEFAULT_SORT: MediaSort = {by: 'name', dir: 'asc'};

export interface MediaFolder {id: string; root: MediaRoot; name: string; sort: MediaSort}

export interface MediaItem {
  id: string;
  root: MediaRoot;
  /** null: plik bezpośrednio w korzeniu. */
  folderId: string | null;
  /** Plik w magazynie (VO-029); baza nie przechowuje samych plików. */
  assetId: string;
  name: string;
  mediaType: MediaType;
  size: number;
  createdAt: string;
}

const EXT: Record<string, MediaType> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', avif: 'image', bmp: 'image', svg: 'image',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video', m4v: 'video', avi: 'video',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio', aac: 'audio', opus: 'audio',
  pdf: 'pdf', pptx: 'slides', ppt: 'slides', odp: 'slides', key: 'slides',
};

/** Rodzaj materiału (§8.2) z typu MIME, a gdy ten jest ogólny, z rozszerzenia nazwy. */
export function mediaTypeOf(mime: string, name: string): MediaType {
  const m = mime.toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'application/pdf') return 'pdf';
  if (m.includes('presentation') || m.includes('powerpoint')) return 'slides';
  return EXT[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'other';
}

/** Porównanie według sortowania folderu; przy remisie po nazwie, potem po ID (kolejność zawsze ta sama). */
export function compareMedia(sort: MediaSort): (a: MediaItem, b: MediaItem) => number {
  const byName = (a: MediaItem, b: MediaItem) => a.name.localeCompare(b.name, 'pl', {numeric: true, sensitivity: 'base'}) || a.id.localeCompare(b.id);
  const key: Record<MediaSortBy, (a: MediaItem, b: MediaItem) => number> = {
    name: () => 0,
    date: (a, b) => a.createdAt.localeCompare(b.createdAt),
    type: (a, b) => MEDIA_TYPES.indexOf(a.mediaType) - MEDIA_TYPES.indexOf(b.mediaType),
    size: (a, b) => a.size - b.size,
  };
  const sign = sort.dir === 'asc' ? 1 : -1;
  return (a, b) => sign * (key[sort.by](a, b) || byName(a, b));
}

/** Pliki folderu w kolejności do planu: kolejne pliki prezentujemy osobno, nigdy zbiorczo (§8.1). */
export function expandFolder(folder: MediaFolder, items: MediaItem[]): MediaItem[] {
  return items.filter(i => i.folderId === folder.id && i.root === folder.root).sort(compareMedia(folder.sort));
}

export class MediaError extends Error {
  constructor(public code: 'invalid_name' | 'duplicate_name' | 'not_found' | 'not_empty' | 'cross_root' | 'invalid_item', detail = '') {
    super(code + (detail ? ': ' + detail : ''));
  }
}

const NAME_MAX = 255;
export function assertMediaName(name: string): void {
  if (typeof name !== 'string' || !name.trim() || name.length > NAME_MAX || /[\\/]/.test(name)) throw new MediaError('invalid_name', name);
}

/**
 * Kontrakt repozytorium multimediów: ten sam dla SQLite (desktop, korzeń lokalny) i PostgreSQL (chmura).
 * Przeniesienie między korzeniami to jawna kopia z limitem (osobna operacja), więc moveItem go odmawia.
 */
export interface MediaRepository {
  /** Nowy albo zmieniony folder (nazwa, sortowanie); nazwa unikalna w korzeniu bez względu na wielkość liter. */
  saveFolder(f: MediaFolder): Promise<void>;
  listFolders(root: MediaRoot): Promise<MediaFolder[]>;
  /** Folder z plikami nie znika po cichu: not_empty. */
  deleteFolder(id: string): Promise<void>;
  addItem(item: MediaItem): Promise<MediaItem>;
  getItem(id: string): Promise<MediaItem | null>;
  /** Zawartość korzenia (folderId null) albo folderu w podanym sortowaniu. */
  listItems(root: MediaRoot, folderId: string | null, sort?: MediaSort): Promise<MediaItem[]>;
  moveItem(id: string, folderId: string | null): Promise<void>;
  renameItem(id: string, name: string): Promise<void>;
  /** Usuwa wpis; plik w magazynie zwalnia osobno magazyn (z ostrzeżeniem o powiązaniach). */
  deleteItem(id: string): Promise<void>;
}

/** Repozytorium w pamięci: wzorzec zachowania dla adapterów i testów interfejsu. */
export class MemoryMediaRepository implements MediaRepository {
  private folders = new Map<string, MediaFolder>();
  private items = new Map<string, MediaItem>();
  async saveFolder(f: MediaFolder) {
    assertMediaName(f.name);
    const stored = this.folders.get(f.id);
    if (stored && stored.root !== f.root) throw new MediaError('cross_root');
    const lower = f.name.trim().toLowerCase();
    if ([...this.folders.values()].some(o => o.id !== f.id && o.root === f.root && o.name.trim().toLowerCase() === lower)) throw new MediaError('duplicate_name', f.name);
    this.folders.set(f.id, structuredClone(f));
  }
  async listFolders(root: MediaRoot) {
    return [...this.folders.values()].filter(f => f.root === root).map(f => structuredClone(f)).sort((a, b) => a.name.localeCompare(b.name, 'pl', {numeric: true}));
  }
  async deleteFolder(id: string) {
    if ([...this.items.values()].some(i => i.folderId === id)) throw new MediaError('not_empty');
    this.folders.delete(id);
  }
  private checkFolder(root: MediaRoot, folderId: string | null) {
    if (folderId === null) return;
    const f = this.folders.get(folderId);
    if (!f) throw new MediaError('not_found', 'folder');
    if (f.root !== root) throw new MediaError('cross_root');
  }
  async addItem(item: MediaItem) {
    assertMediaName(item.name);
    if (!MEDIA_ROOTS.includes(item.root) || !MEDIA_TYPES.includes(item.mediaType) || this.items.has(item.id)) throw new MediaError('invalid_item');
    this.checkFolder(item.root, item.folderId);
    this.items.set(item.id, structuredClone(item));
    return structuredClone(item);
  }
  async getItem(id: string) { return structuredClone(this.items.get(id) ?? null); }
  async listItems(root: MediaRoot, folderId: string | null, sort: MediaSort = DEFAULT_SORT) {
    return [...this.items.values()].filter(i => i.root === root && i.folderId === folderId).map(i => structuredClone(i)).sort(compareMedia(sort));
  }
  async moveItem(id: string, folderId: string | null) {
    const i = this.items.get(id);
    if (!i) throw new MediaError('not_found');
    this.checkFolder(i.root, folderId);
    i.folderId = folderId;
  }
  async renameItem(id: string, name: string) {
    assertMediaName(name);
    const i = this.items.get(id);
    if (!i) throw new MediaError('not_found');
    i.name = name;
  }
  async deleteItem(id: string) { this.items.delete(id); }
}
