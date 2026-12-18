import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {type MappingIndex, coupledPayload, indexMapping} from '@verseon/core';
import {bibleRepositoryContract, edition} from '@verseon/core/bible.contract';
import {SqliteBibleRepository} from './bible';
import {Workspace} from './workspace';

const opened: Workspace[] = [];
const roots: string[] = [];
const open = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-bible-')); roots.push(d); const ws = Workspace.open(d); opened.push(ws); return ws; };
afterAll(() => { for (const ws of opened) ws.close(); for (const d of roots) rmSync(d, {recursive: true, force: true}); });

bibleRepositoryContract('SQLite (desktop)', () => new SqliteBibleRepository(open()));

describe('Biblia w SQLite', () => {
  it('zestaw sprzężony z danych bazy: werset scalony rozszerza zaznaczenie (ADR-012)', async () => {
    const repo = new SqliteBibleRepository(open());
    const a = edition({abbreviation: 'A'});
    const b = edition({abbreviation: 'B'});
    for (const e of [a, b]) await repo.saveEdition(e);
    await repo.putVerses(a.id, [{key: 'Deut.5.17', text: 'A17'}, {key: 'Deut.5.18', text: 'A18'}]);
    await repo.putVerses(b.id, [{key: 'Deut.5.17', text: 'B17–18'}]);
    await repo.saveMapping({editionId: a.id, groups: [{local: ['Deut.5.17'], org: ['Deut.5.17'], status: 'exact'}, {local: ['Deut.5.18'], org: ['Deut.5.18'], status: 'exact'}]});
    await repo.saveMapping({editionId: b.id, groups: [{local: ['Deut.5.17'], org: ['Deut.5.17', 'Deut.5.18'], status: 'merged'}]});
    const maps = new Map<string, MappingIndex>();
    for (const e of [a, b]) maps.set(e.id, indexMapping((await repo.getMapping(e.id))!));
    const texts = new Map<string, string>();
    for (const e of [a, b]) for (const v of await repo.chapter(e.id, 'Deut', 5)) texts.set(`${e.id}|${v.key}`, v.text);
    const p = coupledPayload({set: [a.id, b.id], controller: a.id, selection: ['Deut.5.17'], maps, text: (ed, k) => texts.get(`${ed}|${k}`)});
    expect(p.selection).toEqual(['Deut.5.17', 'Deut.5.18']);
    expect(p.slots.map(s => s.verses.map(v => v.text))).toEqual([['A17', 'A18'], ['B17–18']]);
  });
});
