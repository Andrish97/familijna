// Wspólny zestaw testów kontraktu AnnouncementRepository (§20.1: ten sam kontrakt dla SQLite i PostgreSQL).
// Każdy adapter uruchamia go ze swoją fabryką: core (pamięć), desktop (SQLite), później chmura (PostgreSQL).
import {describe, expect, it} from 'vitest';
import type {Announcement, AnnouncementDoc, AnnouncementRepository} from './announcements';

let n = 0;
const uid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`;

export const sampleDoc = (): AnnouncementDoc => ({type: 'doc', content: [
  {type: 'heading', attrs: {size: 5, align: 'center'}, content: [{type: 'text', text: 'Zaproszenie'}]},
  {type: 'paragraph', attrs: {size: 2, spacing: 1}, content: [
    {type: 'text', text: 'W sobotę o '},
    {type: 'text', text: '18:00', marks: [{type: 'bold'}]},
    {type: 'text', text: ' spotkanie, zapisy: '},
    {type: 'text', text: 'verseon.app', marks: [{type: 'link', href: 'https://verseon.app'}, {type: 'underline'}]},
  ]},
  {type: 'bulletList', content: [
    {type: 'listItem', content: [{type: 'paragraph', content: [{type: 'text', text: 'herbata', marks: [{type: 'italic'}]}]}]},
    {type: 'listItem', content: [{type: 'paragraph', content: [{type: 'text', text: 'ciasto'}]}]},
  ]},
]});

export const announcement = (over: Partial<Announcement> = {}): Announcement => ({id: uid(), title: 'Zaproszenie', categoryId: null,
  doc: sampleDoc(), status: 'draft', revision: 0, updatedAt: '', ...over});

export function announcementRepositoryContract(name: string, make: () => Promise<AnnouncementRepository> | AnnouncementRepository) {
  describe(`kontrakt AnnouncementRepository: ${name}`, () => {
    it('zapis i odczyt zachowuje treść; revision rośnie; lista od ostatnio zmienionych', async () => {
      const repo = await make();
      const a = announcement({title: 'Pierwsze'});
      const b = announcement({title: 'Drugie'});
      const sa = await repo.saveAnnouncement(a);
      expect(sa.revision).toBe(1);
      expect(sa.updatedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
      await repo.saveAnnouncement(b);
      expect(await repo.getAnnouncement(a.id)).toEqual(sa);
      expect((await repo.listAnnouncements()).map(x => x.title)).toEqual(['Drugie', 'Pierwsze']);
      const again = await repo.saveAnnouncement({...sa, status: 'approved'});
      expect(again.revision).toBe(2);
      expect((await repo.listAnnouncements()).map(x => x.title)).toEqual(['Pierwsze', 'Drugie']);
      expect(await repo.getAnnouncement('00000000-0000-4000-9000-ffffffffffff')).toBeNull();
    });

    it('nieaktualny revision to konflikt (zmiana w innym miejscu), nie nadpisanie', async () => {
      const repo = await make();
      const a = announcement();
      const s1 = await repo.saveAnnouncement(a);
      await repo.saveAnnouncement({...s1, title: 'Zmiana tutaj'});
      await expect(repo.saveAnnouncement({...s1, title: 'Zmiana gdzie indziej'})).rejects.toThrow(/conflict/);
      await expect(repo.saveAnnouncement(announcement({id: a.id}))).rejects.toThrow(/conflict/);
      expect((await repo.getAnnouncement(a.id))!.title).toBe('Zmiana tutaj');
    });

    it('odrzuca HTML, skrypt w linku, nieznane pola i rozmiar spoza proporcji', async () => {
      const repo = await make();
      const bad = (doc: unknown) => repo.saveAnnouncement(announcement({doc: doc as AnnouncementDoc}));
      await expect(bad('<p>tekst</p>')).rejects.toThrow(/invalid_doc/);
      await expect(bad({type: 'doc', content: [{type: 'html', html: '<script>'}]})).rejects.toThrow(/invalid_doc/);
      await expect(bad({type: 'doc', content: [{type: 'paragraph', content: [{type: 'text', text: 'x', marks: [{type: 'link', href: 'javascript:alert(1)'}]}]}]})).rejects.toThrow(/invalid_doc/);
      await expect(bad({type: 'doc', content: [{type: 'paragraph', attrs: {size: 11}}]})).rejects.toThrow(/invalid_doc/);
      await expect(bad({type: 'doc', content: [{type: 'paragraph', attrs: {color: 'red'}}]})).rejects.toThrow(/invalid_doc/);
      await expect(repo.saveAnnouncement(announcement({status: 'live' as never}))).rejects.toThrow(/invalid_status/);
      expect(await repo.listAnnouncements()).toEqual([]);
    });

    it('kategorie: filtr listy, nieznana kategoria odrzucona, usunięcie zostawia ogłoszenia bez kategorii', async () => {
      const repo = await make();
      const cat = {id: '00000000-0000-4000-9000-c00000000001', name: 'Niedziela'};
      await repo.saveCategory(cat);
      expect(await repo.listCategories()).toEqual([cat]);
      const inCat = await repo.saveAnnouncement(announcement({categoryId: cat.id}));
      await repo.saveAnnouncement(announcement());
      expect((await repo.listAnnouncements(cat.id)).map(x => x.id)).toEqual([inCat.id]);
      expect(await repo.listAnnouncements(null)).toHaveLength(1);
      await expect(repo.saveAnnouncement(announcement({categoryId: '00000000-0000-4000-9000-c0000000000f'}))).rejects.toThrow(/not_found/);
      await repo.deleteCategory(cat.id);
      expect(await repo.listCategories()).toEqual([]);
      expect((await repo.getAnnouncement(inCat.id))!.categoryId).toBeNull();
      expect(await repo.listAnnouncements(null)).toHaveLength(2);
    });

    it('usunięcie ogłoszenia', async () => {
      const repo = await make();
      const a = await repo.saveAnnouncement(announcement());
      await repo.deleteAnnouncement(a.id);
      expect(await repo.getAnnouncement(a.id)).toBeNull();
      expect(await repo.listAnnouncements()).toEqual([]);
    });
  });
}
