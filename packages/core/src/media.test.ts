import {describe, expect, it} from 'vitest';
import {type MediaItem, MemoryMediaRepository, expandFolder, mediaTypeOf} from './media';
import {folder, mediaRepositoryContract, mediaUid} from './media.contract';

mediaRepositoryContract('pamięć', () => ({repo: new MemoryMediaRepository(), newAsset: async () => mediaUid()}));

describe('multimedia (§8.1, §8.2)', () => {
  it('rodzaj z MIME, a przy ogólnym typie z rozszerzenia', () => {
    expect(mediaTypeOf('image/webp', 'a')).toBe('image');
    expect(mediaTypeOf('application/octet-stream', 'Kazanie.MP4')).toBe('video');
    expect(mediaTypeOf('application/vnd.openxmlformats-officedocument.presentationml.presentation', 'a')).toBe('slides');
    expect(mediaTypeOf('application/pdf', 'a')).toBe('pdf');
    expect(mediaTypeOf('', 'bez rozszerzenia')).toBe('other');
  });

  it('folder w planie rozwija się do aktualnej zawartości w sortowaniu folderu, bez plików z innego folderu i korzenia', () => {
    const f = folder('Slajdy', {sort: {by: 'name', dir: 'desc'}});
    const at = (name: string, over: Partial<MediaItem> = {}): MediaItem => ({id: mediaUid(), root: 'local', folderId: f.id, assetId: mediaUid(), name,
      mediaType: 'image', size: 1, createdAt: '2026-12-18T10:00:00.000Z', ...over});
    const items = [at('1.png'), at('3.png'), at('2.png'), at('obcy.png', {folderId: null}), at('chmura.png', {root: 'cloud'})];
    expect(expandFolder(f, items).map(i => i.name)).toEqual(['3.png', '2.png', '1.png']);
  });
});
