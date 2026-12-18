import {describe, expect, it} from 'vitest';
import {MemoryPlanRepository, type Plan, type PlanItemRef, checkPlan, copyPlan, moveItem, stepPlan} from './plans';
import {planRepositoryContract} from './plans.contract';

planRepositoryContract('pamięć', () => new MemoryPlanRepository());

const item = (id: string, ref: PlanItemRef, skipped = false) => ({id, ref, skipped, start: null, label: id});
const plan: Plan = {id: 'p', name: 'Niedziela', categoryId: null, template: true, items: [
  item('a', {kind: 'song', songId: 's1'}),
  item('b', {kind: 'bible', editions: ['A', 'B'], selection: ['John.3.16']}),
  item('c', {kind: 'announcement', announcementId: 'o1'}, true),
  item('d', {kind: 'media', root: 'local', itemId: 'm1'}),
]};

describe('plany (§9)', () => {
  it('brak zasobu i plik tylko lokalny dają jawne ostrzeżenie, także dla pominiętej pozycji', () => {
    const resolve = (r: PlanItemRef) => (r.kind === 'media' ? 'local_only' : r.kind === 'announcement' ? 'missing' : 'ok');
    expect(checkPlan(plan, resolve)).toEqual([{itemId: 'c', state: 'missing', label: 'c'}, {itemId: 'd', state: 'local_only', label: 'd'}]);
  });

  it('następna i poprzednia pozycja omijają pominięte', () => {
    expect(stepPlan(plan, null, 1)!.id).toBe('a');
    expect(stepPlan(plan, 'b', 1)!.id).toBe('d');
    expect(stepPlan(plan, 'd', -1)!.id).toBe('b');
    expect(stepPlan(plan, 'd', 1)).toBeNull();
    expect(stepPlan({...plan, items: []}, null, 1)).toBeNull();
  });

  it('przeciąganie zmienia tylko kolejność, kopia z szablonu ma nowe ID i te same źródła', () => {
    expect(moveItem(plan, 'd', 0).items.map(i => i.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(plan, 'x', 0)).toBe(plan);
    let n = 0;
    const copy = copyPlan(plan, () => `n${++n}`, 'Niedziela 21.12');
    expect([copy.id, copy.name, copy.template]).toEqual(['n1', 'Niedziela 21.12', false]);
    expect(copy.items.map(i => i.id)).toEqual(['n2', 'n3', 'n4', 'n5']);
    expect(copy.items.map(i => i.ref)).toEqual(plan.items.map(i => i.ref));
    expect(copy.items[1]!.ref).not.toBe(plan.items[1]!.ref);
  });
});
