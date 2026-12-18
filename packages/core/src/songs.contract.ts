// Wspólny zestaw testów kontraktu SongRepository (§20.1: ten sam kontrakt dla SQLite i PostgreSQL).
// Każdy adapter uruchamia go ze swoją fabryką: core (pamięć), desktop (SQLite), później chmura (PostgreSQL).
import {describe, expect, it} from 'vitest';
import {type Song, type SongRepository, type Songbook, MAX_VERSIONS} from './songs';

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

export const book = (over: Partial<Songbook> = {}): Songbook => ({id: uid(), title: 'Śpiewnik', description: '', authors: '', edition: '',
  languages: ['pl', 'en'], license: '', readOnly: false, ...over});

export function song(bookId: string, number: string, langs = ['pl', 'en']): Song {
  const versions = langs.map(l => ({id: uid(), language: l, title: `Tytuł ${l}`, author: '', translator: ''}));
  const text = (l: string, t: string) => Object.fromEntries(versions.filter(v => v.language === l || l === '*').map(v => [v.id, `${t} ${v.language}`]));
  return {id: uid(), songbookId: bookId, number, authors: 'Autor', versions, sections: [
    {id: uid(), type: 'verse', number: 1, name: '', texts: text('*', 'Zwrotka 1')},
    {id: uid(), type: 'chorus', number: null, name: '', texts: text('*', 'Refren')},
    {id: uid(), type: 'verse', number: 2, name: '', texts: text(langs[0]!, 'Zwrotka 2')},
    {id: uid(), type: 'chorus', number: null, name: '', texts: text('*', 'Refren')},
  ]};
}

export function songRepositoryContract(name: string, make: () => Promise<SongRepository> | SongRepository) {
  describe(`kontrakt SongRepository: ${name}`, () => {
    it('zapis i odczyt zachowuje kolejność wersji, części i teksty; lista po numerze naturalnie', async () => {
      const repo = await make();
      const b = book({title: 'Własny'});
      await repo.saveSongbook(b);
      expect(await repo.getSongbook(b.id)).toEqual(b);
      const s10 = song(b.id, '10', ['en', 'pl']);
      const s2 = song(b.id, '2');
      const s12a = song(b.id, '12a');
      for (const s of [s10, s2, s12a]) await repo.saveSong(s);
      expect(await repo.getSong(s10.id)).toEqual(s10);
      expect((await repo.listSongs(b.id)).map(s => s.number)).toEqual(['2', '10', '12a']);
      expect(await repo.getSong('00000000-0000-4000-8000-ffffffffffff')).toBeNull();
    });

    it('ponowny zapis zastępuje całą pieśń (usunięta część i zmieniona kolejność języków)', async () => {
      const repo = await make();
      const b = book();
      await repo.saveSongbook(b);
      const s = song(b.id, '1');
      await repo.saveSong(s);
      const changed: Song = {...s, versions: [...s.versions].reverse(), sections: s.sections.slice(1)};
      await repo.saveSong(changed);
      expect(await repo.getSong(s.id)).toEqual(changed);
    });

    it('odrzuca więcej niż cztery wersje, zdublowany język, numer zajęty w śpiewniku i zapis w śpiewniku autora', async () => {
      const repo = await make();
      const b = book();
      const author = book({readOnly: true});
      await repo.saveSongbook(b);
      await repo.saveSongbook(author);
      await expect(repo.saveSong(song(b.id, '1', ['pl', 'en', 'uk', 'de', 'fr']))).rejects.toThrow(/too_many_versions/);
      expect(MAX_VERSIONS).toBe(4);
      await expect(repo.saveSong(song(b.id, '1', ['pl', 'PL']))).rejects.toThrow(/duplicate_language/);
      await repo.saveSong(song(b.id, '1'));
      await expect(repo.saveSong(song(b.id, '1'))).rejects.toThrow(/duplicate_number/);
      await repo.saveSong(song(b.id, ''));
      await repo.saveSong(song(b.id, ''));
      await expect(repo.saveSong(song(author.id, '1'))).rejects.toThrow(/read_only/);
      await expect(repo.saveSong(song('00000000-0000-4000-8000-eeeeeeeeeeee', '1'))).rejects.toThrow(/not_found/);
    });

    it('usunięcie pieśni; śpiewnik autora bez usuwania', async () => {
      const repo = await make();
      const b = book();
      await repo.saveSongbook(b);
      const s = song(b.id, '7');
      await repo.saveSong(s);
      await repo.deleteSong(s.id);
      expect(await repo.getSong(s.id)).toBeNull();
      expect(await repo.listSongs(b.id)).toEqual([]);
      const kept = song(b.id, '8');
      await repo.saveSong(kept);
      await repo.saveSongbook({...b, readOnly: true});
      await expect(repo.deleteSong(kept.id)).rejects.toThrow(/read_only/);
      expect(await repo.getSong(kept.id)).toEqual(kept);
    });
  });
}
