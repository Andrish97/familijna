// Plany, czyli listy prezentacyjne (§9, §21.2, VO-030). Pozycja to typowana referencja do trwałego ID źródła, nie kopia treści.
// Brak zasobu (usunięty, plik lokalny niezsynchronizowany, przekład spoza urządzenia) daje jawne ostrzeżenie, nie pusty pokaz.

export type PlanItemRef =
  | {kind: 'bible'; editions: string[]; selection: string[]}
  | {kind: 'song'; songId: string; sectionId?: string}
  | {kind: 'announcement'; announcementId: string}
  | {kind: 'media'; assetId: string}
  | {kind: 'media-folder'; folderId: string};

export interface PlanItem {
  id: string;
  ref: PlanItemRef;
  /** Pozycja pominięta w tym nabożeństwie (zostaje na liście). */
  skipped: boolean;
  /** Opcjonalna początkowa strona, slajd albo pozycja (np. numer slajdu pokazu). */
  start: number | null;
  /** Podpis podglądu zapisany przy dodaniu (gdy źródło zniknie, lista nadal wie, czego brakuje). */
  label: string;
}

export interface Plan {id: string; name: string; categoryId: string | null; template: boolean; items: PlanItem[]}

export type ItemState = 'ok' | 'missing' | 'local_only' | 'incomplete';
/** Stan źródła pozycji podaje adapter danych urządzenia (baza lokalna albo chmura). */
export type Resolver = (ref: PlanItemRef) => ItemState;

export interface PlanCheck {itemId: string; state: Exclude<ItemState, 'ok'>; label: string}

/** Ostrzeżenia planu: każda pozycja, której źródło nie jest w pełni dostępne na tym urządzeniu (pominięte też, bo mogą wrócić). */
export function checkPlan(plan: Plan, resolve: Resolver): PlanCheck[] {
  return plan.items.flatMap(i => {
    const state = resolve(i.ref);
    return state === 'ok' ? [] : [{itemId: i.id, state, label: i.label}];
  });
}

/** Następna i poprzednia pozycja w kolejności planu z pominięciem pozycji „pominiętych”. */
export function stepPlan(plan: Plan, currentId: string | null, dir: 1 | -1): PlanItem | null {
  const live = plan.items.filter(i => !i.skipped);
  if (!live.length) return null;
  const at = currentId ? live.findIndex(i => i.id === currentId) : -1;
  if (at < 0) return dir === 1 ? live[0]! : live[live.length - 1]!;
  return live[at + dir] ?? null;
}

/** Przeniesienie pozycji (przeciąganie): zwraca nową listę, bez zmiany innych pozycji. */
export function moveItem(plan: Plan, itemId: string, to: number): Plan {
  const items = [...plan.items];
  const from = items.findIndex(i => i.id === itemId);
  if (from < 0) return plan;
  const [item] = items.splice(from, 1);
  items.splice(Math.max(0, Math.min(to, items.length)), 0, item!);
  return {...plan, items};
}

/** Kopia planu albo planu z szablonu: nowe ID planu i pozycji, te same referencje źródeł (bez kopiowania treści). */
export function copyPlan(plan: Plan, newId: () => string, name: string): Plan {
  return {...plan, id: newId(), name, template: false, items: plan.items.map(i => ({...i, id: newId(), ref: structuredClone(i.ref)}))};
}
