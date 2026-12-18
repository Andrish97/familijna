import {describe, expect, it} from 'vitest';
import {type EditionMapping, type MappingGroup, checkMapping, coupledPayload, indexMapping} from './bible';
import {MemoryBibleRepository} from './bible';
import {bibleRepositoryContract} from './bible.contract';

bibleRepositoryContract('pamięć', () => new MemoryBibleRepository());

// Dane syntetyczne według przypadków z ADR-012 (Pwt 5,17–20 jako jeden werset, przekład z samym NT, werset podzielony).
const one = (book: string, ch: number, from: number, to: number): MappingGroup[] =>
  Array.from({length: to - from + 1}, (_, i) => ({local: [`${book}.${ch}.${from + i}`], org: [`${book}.${ch}.${from + i}`], status: 'exact'}));
const A: EditionMapping = {editionId: 'A', groups: [...one('Deut', 5, 16, 23), ...one('John', 3, 16, 16)]};
const B: EditionMapping = {editionId: 'B', groups: [
  {local: ['Deut.5.16'], org: ['Deut.5.16'], status: 'exact'},
  {local: ['Deut.5.17'], org: ['Deut.5.17', 'Deut.5.18', 'Deut.5.19', 'Deut.5.20'], status: 'merged'},
  {local: ['Deut.5.18'], org: ['Deut.5.21'], status: 'exact'},
  {local: ['Deut.5.19'], org: ['Deut.5.22'], status: 'exact'},
  ...one('John', 3, 16, 16)]};
const C: EditionMapping = {editionId: 'C', groups: one('John', 3, 16, 16)};
const D: EditionMapping = {editionId: 'D', groups: [...one('Deut', 5, 16, 20),
  {local: ['Deut.5.21', 'Deut.5.22'], org: ['Deut.5.21'], status: 'split'},
  {local: ['Deut.5.23'], org: ['Deut.5.22'], status: 'exact'}, ...one('John', 3, 16, 16)]};
const E: EditionMapping = {editionId: 'E', groups: one('Deut', 5, 16, 23)};
const maps = new Map([A, B, C, D, E].map(m => [m.editionId, indexMapping(m)]));
const gaps = new Set<string>();
const text = (e: string, k: string) => (gaps.has(`${e}:${k}`) ? undefined : `${e} ${k}`);
const run = (controller: string, selection: string[], extra: {single?: boolean; set?: string[]} = {}) =>
  coupledPayload({set: extra.set ?? ['A', 'B', 'C', 'D'], controller, selection, maps, text, single: extra.single});
const keys = (p: ReturnType<typeof run>) => p.slots.map(s => [s.editionId, s.verses.map(v => v.key)]);

describe('zestaw sprzężony (§5.2, ADR-012)', () => {
  it('wiele do jednego: zaznaczenie rozszerza się do całej grupy; przekład bez księgi wypada i sloty się kompaktują', () => {
    const p = run('A', ['Deut.5.17']);
    expect(p.selection).toEqual(['Deut.5.17', 'Deut.5.18', 'Deut.5.19', 'Deut.5.20']);
    expect(p.expanded).toBe(true);
    expect(keys(p)).toEqual([
      ['A', ['Deut.5.17', 'Deut.5.18', 'Deut.5.19', 'Deut.5.20']],
      ['B', ['Deut.5.17']],
      ['D', ['Deut.5.17', 'Deut.5.18', 'Deut.5.19', 'Deut.5.20']]]);
    expect(p.variant).toBe(3);
    expect(p.missing).toEqual([{editionId: 'C', reason: 'none'}]);
  });

  it('sterowanie dowolnym członkiem: B steruje, kolejność slotów zostaje z zestawu', () => {
    const p = run('B', ['Deut.5.17']);
    expect(p.slots.map(s => s.editionId)).toEqual(['A', 'B', 'D']);
    expect(p.expanded).toBe(false);
    expect(p.slots[0]!.verses).toHaveLength(4);
  });

  it('jeden do wielu: D pokazuje oba wersety odpowiadające jednemu', () => {
    const p = run('A', ['Deut.5.21']);
    expect(keys(p)).toEqual([['A', ['Deut.5.21']], ['B', ['Deut.5.18']], ['D', ['Deut.5.21', 'Deut.5.22']]]);
  });

  it('brak w części zakresu: przekład zgłoszony jako częściowy, nie pokazany jako kompletny', () => {
    gaps.add('D:Deut.5.23');
    const p = run('A', ['Deut.5.21', 'Deut.5.22']);
    gaps.clear();
    expect(p.slots.map(s => s.editionId)).toEqual(['A', 'B']);
    expect(p.missing).toEqual([{editionId: 'C', reason: 'none'}, {editionId: 'D', reason: 'partial'}]);
    expect(p.variant).toBe(2);
  });

  it('przekład spoza zestawu i tryb jednego przekładu: tylko sterujący, wariant 1, zestaw bez zmian', () => {
    expect(keys(run('E', ['Deut.5.17']))).toEqual([['E', ['Deut.5.17']]]);
    const single = run('B', ['Deut.5.17'], {single: true});
    expect(keys(single)).toEqual([['B', ['Deut.5.17']]]);
    expect(single.variant).toBe(1);
  });

  it('wszystkie cztery z danymi: wariant 4; brak danych: wariant 0 bez starego tekstu', () => {
    expect(run('C', ['John.3.16']).variant).toBe(4);
    expect(run('C', ['Deut.5.17'])).toMatchObject({slots: [], variant: 0});
    expect(run('A', [])).toMatchObject({slots: [], variant: 0});
  });

  it('kontrola mapy przy imporcie: werset dwa razy, pusta grupa', () => {
    expect(checkMapping(B)).toEqual([]);
    expect(checkMapping({editionId: 'X', groups: [...one('Deut', 5, 1, 2), {local: ['Deut.5.2'], org: ['Deut.5.3'], status: 'exact'}]})).toEqual(['duplicate_local']);
    expect(checkMapping({editionId: 'X', groups: [{local: ['Deut.5.1'], org: [], status: 'exact'}]})).toEqual(['empty_group']);
    expect(checkMapping({editionId: 'X', groups: [{local: ['Deut.5.1'], org: [], status: 'unresolved'}]})).toEqual([]);
  });
});
