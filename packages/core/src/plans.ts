// Plany, czyli listy prezentacyjne (§9, §21.2, VO-030). Pozycja to typowana referencja do trwałego ID źródła, nie kopia treści.
// Brak zasobu (usunięty, plik lokalny niezsynchronizowany, przekład spoza urządzenia) daje jawne ostrzeżenie, nie pusty pokaz.
import {MEDIA_ROOTS, type MediaRoot} from './media';

export type PlanItemRef =
  | {kind: 'bible'; editions: string[]; selection: string[]}
  | {kind: 'song'; songId: string; sectionId?: string}
  | {kind: 'announcement'; announcementId: string}
  // §8.1: plan przechowuje źródło (korzeń lokalny albo chmura) i ID wpisu, nie ścieżkę pliku.
  | {kind: 'media'; root: MediaRoot; itemId: string}
  | {kind: 'media-folder'; root: MediaRoot; folderId: string};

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

export const PLAN_REF_KINDS = ['bible', 'song', 'announcement', 'media', 'media-folder'] as const;

const str = (v: unknown, max = 200) => typeof v === 'string' && v.length >= 1 && v.length <= max;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Czy referencja ma znany rodzaj i komplet pól (dane z bazy, importu albo chmury). */
export function isPlanItemRef(r: unknown): r is PlanItemRef {
  if (!isObj(r)) return false;
  switch (r.kind) {
    case 'bible': return Array.isArray(r.editions) && r.editions.length >= 1 && r.editions.length <= 4 && r.editions.every(e => str(e))
      && Array.isArray(r.selection) && r.selection.length >= 1 && r.selection.every(k => str(k));
    case 'song': return str(r.songId) && (r.sectionId === undefined || str(r.sectionId));
    case 'announcement': return str(r.announcementId);
    case 'media': return MEDIA_ROOTS.includes(r.root as MediaRoot) && str(r.itemId);
    case 'media-folder': return MEDIA_ROOTS.includes(r.root as MediaRoot) && str(r.folderId);
    default: return false;
  }
}

export type PlanProblem = 'invalid_name' | 'invalid_item' | 'duplicate_id';

export function validatePlan(plan: Plan): PlanProblem[] {
  // Plan może przyjść z niezaufanego źródła (most desktopu, import): najpierw sam kształt.
  if (!isObj(plan) || !str(plan.id, 100) || !Array.isArray(plan.items) || typeof plan.template !== 'boolean'
    || !(plan.categoryId === null || str(plan.categoryId, 100))) return ['invalid_item'];
  const out: PlanProblem[] = [];
  if (typeof plan.name !== 'string' || !plan.name.trim() || plan.name.length > 200) out.push('invalid_name');
  if (plan.items.some(i => !isObj(i) || !str(i.id, 100) || !isPlanItemRef(i.ref) || typeof i.skipped !== 'boolean' || typeof i.label !== 'string'
    || !(i.start === null || (Number.isInteger(i.start) && i.start >= 0)))) out.push('invalid_item');
  if (new Set(plan.items.map(i => i.id)).size !== plan.items.length) out.push('duplicate_id');
  return out;
}

export interface PlanCategory {id: string; name: string}

export class PlanError extends Error {
  constructor(public code: PlanProblem | 'not_found', detail = '') {
    super(code + (detail ? ': ' + detail : ''));
  }
}

export function assertPlanSavable(plan: Plan): void {
  const problems = validatePlan(plan);
  if (problems.length) throw new PlanError(problems[0]!, problems.join(','));
}

/** Kolejność listy planów: naturalnie po nazwie (daty w nazwach: „Niedziela 7.12” przed „Niedziela 14.12” tylko przy tym samym zapisie). */
export const comparePlans = (a: Plan, b: Plan) => a.name.localeCompare(b.name, 'pl', {numeric: true}) || a.id.localeCompare(b.id);

/** Kontrakt repozytorium planów: ten sam dla SQLite (desktop) i PostgreSQL (chmura). Zapis zastępuje cały plan. */
export interface PlanRepository {
  saveCategory(c: PlanCategory): Promise<void>;
  listCategories(): Promise<PlanCategory[]>;
  /** Usunięcie kategorii zostawia plany bez kategorii. */
  deleteCategory(id: string): Promise<void>;
  savePlan(plan: Plan): Promise<void>;
  getPlan(id: string): Promise<Plan | null>;
  /** Plany albo szablony (template), opcjonalnie w kategorii (null: bez kategorii). */
  listPlans(filter: {template: boolean; categoryId?: string | null}): Promise<Plan[]>;
  deletePlan(id: string): Promise<void>;
}

/** Repozytorium w pamięci: wzorzec zachowania dla adapterów i testów interfejsu. */
export class MemoryPlanRepository implements PlanRepository {
  private cats = new Map<string, PlanCategory>();
  private plans = new Map<string, Plan>();
  async saveCategory(c: PlanCategory) { this.cats.set(c.id, {...c}); }
  async listCategories() { return [...this.cats.values()].map(c => ({...c})).sort((a, b) => a.name.localeCompare(b.name, 'pl')); }
  async deleteCategory(id: string) {
    this.cats.delete(id);
    for (const p of this.plans.values()) if (p.categoryId === id) p.categoryId = null;
  }
  async savePlan(plan: Plan) {
    assertPlanSavable(plan);
    if (plan.categoryId !== null && !this.cats.has(plan.categoryId)) throw new PlanError('not_found', 'category');
    this.plans.set(plan.id, structuredClone(plan));
  }
  async getPlan(id: string) { return structuredClone(this.plans.get(id) ?? null); }
  async listPlans(f: {template: boolean; categoryId?: string | null}) {
    return [...this.plans.values()].filter(p => p.template === f.template && (f.categoryId === undefined || p.categoryId === f.categoryId))
      .map(p => structuredClone(p)).sort(comparePlans);
  }
  async deletePlan(id: string) { this.plans.delete(id); }
}
