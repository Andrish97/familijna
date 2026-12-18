import {describe, expect, it} from 'vitest';
import {MemorySongRepository, compareSongNumbers, incompleteSections, sectionPayload, validateSong} from './songs';
import {book, song, songRepositoryContract} from './songs.contract';

songRepositoryContract('pamięć', () => new MemorySongRepository());

describe('pieśń (§6.2, §6.3)', () => {
  const s = song(book().id, '5');
  const [pl, en] = s.versions;

  it('przykład ze specyfikacji: trzecia część tylko PL daje Pieśń 1, następny refren wraca do Pieśni 2', () => {
    expect(sectionPayload(s, 1)!.variant).toBe(2);
    const third = sectionPayload(s, 2)!;
    expect(third.variant).toBe(1);
    expect(third.current.map(c => c.language)).toEqual(['pl']);
    expect(third.previous!.texts.map(t => t.text)).toEqual(['Refren pl']);
    expect(third.next!.texts.map(t => t.language)).toEqual(['pl']);
    expect(sectionPayload(s, 3)!.variant).toBe(2);
  });

  it('jedna poprzednia i jedna następna część; brak tekstu sąsiada to puste pole, nie mniej wersji', () => {
    const first = sectionPayload(s, 0)!;
    expect(first.previous).toBeNull();
    expect(first.next!.section.id).toBe(s.sections[1]!.id);
    const before = sectionPayload(s, 3)!;
    expect(before.previous!.texts).toEqual([{versionId: pl!.id, language: 'pl', text: 'Zwrotka 2 pl'}, {versionId: en!.id, language: 'en', text: null}]);
    expect(sectionPayload(s, 9)).toBeNull();
  });

  it('tryb jednego tłumaczenia: tylko wybrana wersja, wariant 1, kolejność języków bez zmian', () => {
    const only = sectionPayload(s, 0, en!.id)!;
    expect(only.current.map(c => c.language)).toEqual(['en']);
    expect(only.variant).toBe(1);
    expect(s.versions.map(v => v.language)).toEqual(['pl', 'en']);
    expect(sectionPayload(s, 2, en!.id)!.variant).toBe(0);
  });

  it('niekompletne części i walidacja', () => {
    expect(incompleteSections(s)).toEqual([s.sections[2]!.id]);
    expect(validateSong(s)).toEqual([]);
    expect(validateSong({...s, versions: []})).toContain('missing_version');
    expect(validateSong({...s, sections: [{...s.sections[0]!, texts: {obca: 'x'}}]})).toEqual(['unknown_version']);
    expect(validateSong({...s, sections: [{...s.sections[0]!, number: 0}]})).toEqual(['invalid_section']);
    expect(validateSong({...s, sections: [s.sections[0]!, s.sections[0]!]})).toEqual(['duplicate_id']);
  });

  it('numery pieśni sortowane naturalnie', () => {
    expect(['10', '2', '12a', '12', '1b'].sort(compareSongNumbers)).toEqual(['1b', '2', '10', '12', '12a']);
  });
});
