// Wspólny zestaw testów kontraktu PlanRepository (§20.1: ten sam kontrakt dla SQLite i PostgreSQL).
import {describe, expect, it} from 'vitest';
import type {Plan, PlanItem, PlanItemRef, PlanRepository} from './plans';

let n = 0;
const uid = () => `00000000-0000-4000-b000-${String(++n).padStart(12, '0')}`;

const item = (ref: PlanItemRef, over: Partial<PlanItem> = {}): PlanItem => ({id: uid(), ref, skipped: false, start: null, label: 'pozycja', ...over});

export const samplePlan = (name: string, over: Partial<Plan> = {}): Plan => ({id: uid(), name, categoryId: null, template: false, items: [
  item({kind: 'song', songId: uid(), sectionId: uid()}, {label: 'Pieśń 12'}),
  item({kind: 'bible', editions: [uid(), uid()], selection: ['JHN.3.16', 'JHN.3.17']}, {label: 'J 3,16–17'}),
  item({kind: 'announcement', announcementId: uid()}, {skipped: true}),
  item({kind: 'media', root: 'local', itemId: uid()}, {start: 3, label: 'kazanie.pdf'}),
  item({kind: 'media-folder', root: 'cloud', folderId: uid()}, {label: 'Zdjęcia'}),
], ...over});

export function planRepositoryContract(name: string, make: () => Promise<PlanRepository> | PlanRepository) {
  describe(`kontrakt PlanRepository: ${name}`, () => {
    it('zapis i odczyt zachowuje kolejność i wszystkie rodzaje pozycji; lista naturalnie po nazwie, osobno szablony', async () => {
      const repo = await make();
      const p10 = samplePlan('Niedziela 10');
      const p2 = samplePlan('Niedziela 2');
      const tpl = samplePlan('Szablon nabożeństwa', {template: true});
      for (const p of [p10, p2, tpl]) await repo.savePlan(p);
      expect(await repo.getPlan(p10.id)).toEqual(p10);
      expect((await repo.listPlans({template: false})).map(p => p.name)).toEqual(['Niedziela 2', 'Niedziela 10']);
      expect((await repo.listPlans({template: true})).map(p => p.id)).toEqual([tpl.id]);
      expect(await repo.getPlan(uid())).toBeNull();
    });

    it('ponowny zapis zastępuje cały plan (usunięta pozycja, nowa kolejność, pusta lista)', async () => {
      const repo = await make();
      const p = samplePlan('Wtorek');
      await repo.savePlan(p);
      const changed = {...p, name: 'Wtorek wieczór', items: [p.items[3]!, p.items[0]!]};
      await repo.savePlan(changed);
      expect(await repo.getPlan(p.id)).toEqual(changed);
      await repo.savePlan({...p, items: []});
      expect((await repo.getPlan(p.id))!.items).toEqual([]);
    });

    it('odrzuca pustą nazwę, nieznany rodzaj pozycji, zły korzeń multimediów i zdublowane ID pozycji', async () => {
      const repo = await make();
      const p = samplePlan('Plan');
      await expect(repo.savePlan({...p, name: ' '})).rejects.toThrow(/invalid_name/);
      await expect(repo.savePlan({...p, items: [item({kind: 'video', id: 'x'} as never)]})).rejects.toThrow(/invalid_item/);
      await expect(repo.savePlan({...p, items: [item({kind: 'media', root: 'disk', itemId: 'x'} as never)]})).rejects.toThrow(/invalid_item/);
      await expect(repo.savePlan({...p, items: [item({kind: 'bible', editions: [], selection: ['JHN.1.1']})]})).rejects.toThrow(/invalid_item/);
      await expect(repo.savePlan({...p, items: [p.items[0]!, p.items[0]!]})).rejects.toThrow(/duplicate_id/);
      expect(await repo.listPlans({template: false})).toEqual([]);
    });

    it('kategorie: filtr listy, nieznana kategoria odrzucona, usunięcie zostawia plany bez kategorii; usunięcie planu', async () => {
      const repo = await make();
      const cat = {id: uid(), name: 'Niedziele'};
      await repo.saveCategory(cat);
      expect(await repo.listCategories()).toEqual([cat]);
      const inCat = samplePlan('A', {categoryId: cat.id});
      await repo.savePlan(inCat);
      await repo.savePlan(samplePlan('B'));
      expect((await repo.listPlans({template: false, categoryId: cat.id})).map(p => p.id)).toEqual([inCat.id]);
      await expect(repo.savePlan(samplePlan('C', {categoryId: uid()}))).rejects.toThrow(/not_found/);
      await repo.deleteCategory(cat.id);
      expect((await repo.getPlan(inCat.id))!.categoryId).toBeNull();
      expect(await repo.listPlans({template: false, categoryId: null})).toHaveLength(2);
      await repo.deletePlan(inCat.id);
      expect(await repo.getPlan(inCat.id)).toBeNull();
    });
  });
}
