// Wspólny zestaw testów kontraktu BibleRepository (§20.1: ten sam kontrakt dla SQLite i PostgreSQL).
import {describe, expect, it} from 'vitest';
import type {BibleEdition, BibleRepository, EditionMapping} from './bible';

let n = 0;
export const edition = (over: Partial<BibleEdition> = {}): BibleEdition => ({id: `00000000-0000-4000-c000-${String(++n).padStart(12, '0')}`,
  title: 'Przekład próbny', abbreviation: 'PP', language: 'pl', license: 'test', readOnly: false, ...over});

export function bibleRepositoryContract(name: string, make: () => Promise<BibleRepository> | BibleRepository) {
  describe(`kontrakt BibleRepository: ${name}`, () => {
    it('wydania: zapis, lista po nazwie, zła nazwa odrzucona; usunięcie zabiera tekst i mapę', async () => {
      const repo = await make();
      const b = edition({title: 'Biblia B', abbreviation: 'BB'});
      const a = edition({title: 'Biblia A', readOnly: true});
      await repo.saveEdition(b);
      await repo.saveEdition(a);
      expect(await repo.getEdition(a.id)).toEqual(a);
      expect((await repo.listEditions()).map(e => e.title)).toEqual(['Biblia A', 'Biblia B']);
      await expect(repo.saveEdition(edition({title: ' '}))).rejects.toThrow(/invalid_edition/);
      await repo.putVerses(b.id, [{key: 'John.3.16', text: 'Tak bowiem'}]);
      await repo.saveMapping({editionId: b.id, groups: [{local: ['John.3.16'], org: ['John.3.16'], status: 'exact'}]});
      await repo.deleteEdition(b.id);
      expect(await repo.getEdition(b.id)).toBeNull();
      expect(await repo.getVerses(b.id, ['John.3.16'])).toEqual([]);
      expect(await repo.getMapping(b.id)).toBeNull();
    });

    it('tekst: import zastępuje werset, rozdział w kolejności liczbowej, brakujące wersety pominięte; zły klucz odrzuca całość', async () => {
      const repo = await make();
      const e = edition();
      await repo.saveEdition(e);
      await repo.putVerses(e.id, [{key: 'Deut.5.10', text: 'dziesiąty'}, {key: 'Deut.5.2', text: 'drugi'}, {key: 'Deut.6.1', text: 'inny rozdział'}]);
      await repo.putVerses(e.id, [{key: 'Deut.5.2', text: 'drugi poprawiony'}]);
      expect((await repo.chapter(e.id, 'Deut', 5)).map(v => v.text)).toEqual(['drugi poprawiony', 'dziesiąty']);
      expect(await repo.getVerses(e.id, ['Deut.5.10', 'Deut.5.99'])).toEqual([{key: 'Deut.5.10', text: 'dziesiąty'}]);
      await expect(repo.putVerses(e.id, [{key: 'Deut.5.3', text: 'a'}, {key: 'zły klucz', text: 'b'}])).rejects.toThrow(/invalid_verse/);
      expect(await repo.getVerses(e.id, ['Deut.5.3'])).toEqual([]);
      await expect(repo.putVerses(edition().id, [{key: 'Deut.5.3', text: 'a'}])).rejects.toThrow(/not_found/);
    });

    it('mapa: zapis i odczyt grup w kolejności, kontrola przy imporcie, nowa mapa zastępuje starą', async () => {
      const repo = await make();
      const e = edition();
      await repo.saveEdition(e);
      const m: EditionMapping = {editionId: e.id, groups: [
        {local: ['Deut.5.17'], org: ['Deut.5.17', 'Deut.5.18', 'Deut.5.19', 'Deut.5.20'], status: 'merged'},
        {local: ['Deut.5.18'], org: ['Deut.5.21'], status: 'exact'},
        {local: ['Deut.5.19'], org: [], status: 'unresolved'},
      ]};
      await repo.saveMapping(m);
      expect(await repo.getMapping(e.id)).toEqual(m);
      await expect(repo.saveMapping({editionId: e.id, groups: [{local: ['Deut.5.17'], org: ['Deut.5.17'], status: 'exact'}, {local: ['Deut.5.17'], org: ['Deut.5.18'], status: 'exact'}]}))
        .rejects.toThrow(/duplicate_local/);
      const next: EditionMapping = {editionId: e.id, groups: [{local: ['Deut.5.17'], org: ['Deut.5.17'], status: 'manually_verified'}]};
      await repo.saveMapping(next);
      expect(await repo.getMapping(e.id)).toEqual(next);
    });
  });
}
