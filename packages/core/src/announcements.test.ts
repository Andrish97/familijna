import {describe, expect, it} from 'vitest';
import {MemoryAnnouncementRepository, blockSize, emptyDoc, fitDocument, isAnnouncementDoc, plainText} from './announcements';
import {announcementRepositoryContract, sampleDoc} from './announcements.contract';

announcementRepositoryContract('pamięć', () => new MemoryAnnouncementRepository());

describe('dokument ogłoszenia (§7)', () => {
  it('pusty dokument i przykład są poprawne, tekst bez formatowania do listy', () => {
    expect(isAnnouncementDoc(emptyDoc())).toBe(true);
    expect(isAnnouncementDoc(sampleDoc())).toBe(true);
    expect(plainText(sampleDoc())).toBe('Zaproszenie\nW sobotę o 18:00 spotkanie, zapisy: verseon.app\nherbata\nciasto');
  });

  it('pusty tekst, zdublowany znak formatu i pusta lista są odrzucane', () => {
    expect(isAnnouncementDoc({type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: ''}]}]})).toBe(false);
    expect(isAnnouncementDoc({type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: 'a', marks: [{type: 'bold'}, {type: 'bold'}]}]}]})).toBe(false);
    expect(isAnnouncementDoc({type: 'doc', content: [{type: 'bulletList', content: []}]})).toBe(false);
  });

  it('proporcje: nagłówek 5 i treść 2 zostają 5:2 po dopasowaniu; ostrzeżenie, gdy najmniejszy tekst się nie mieści', () => {
    const doc = sampleDoc();
    expect(doc.content.map(blockSize)).toEqual([5, 2, 2]);
    // Wysokość dokumentu rośnie liniowo z jednostką: 40 px przy jednostce 1 px.
    const fit = fitDocument(doc, 400, u => 40 * u, {maxUnit: 30, minPx: 12});
    expect(fit.unit).toBe(10);
    expect(5 * fit.unit / (2 * fit.unit)).toBe(2.5);
    expect(fit.tooSmall).toBe(false);
    expect(fitDocument(doc, 400, u => 400 * u, {maxUnit: 30, minPx: 12}).tooSmall).toBe(true);
    expect(fitDocument(doc, 4000, u => 40 * u, {maxUnit: 30, minPx: 12}).unit).toBe(30);
  });
});
