// Biblia: zestaw sprzężony i mapy wersetów (§5.2, §5.3, ADR-012, VO-030). Czyste funkcje bez bazy i interfejsu.
// Każde wydanie ma mapę swoich wersetów na wzorzec numeracji `org`; przejście między dowolnymi dwoma wydaniami idzie
// przez wzorzec. Klucz wersetu: „Księga.rozdział.werset” (skróty OSIS, np. Deut.5.17), osobno w każdym wydaniu.

export const MAX_COUPLED = 4;
export const MAPPING_STATUSES = ['exact', 'split', 'merged', 'approximate', 'unresolved', 'manually_verified'] as const;
export type MappingStatus = (typeof MAPPING_STATUSES)[number];

/** Grupa mapy: wersety wydania odpowiadające wersetom wzorca (1:1, 1:wiele, wiele:1, wiele:wiele). */
export interface MappingGroup {local: string[]; org: string[]; status: MappingStatus}

/** Mapa wydania na wzorzec, w kolejności wersetów wydania. Wersety spoza mapy nie mają odpowiednika. */
export interface EditionMapping {editionId: string; groups: MappingGroup[]}

/** Indeks mapy: werset wydania → grupa, werset wzorca → grupy, kolejność wersetów wydania. */
export interface MappingIndex {
  editionId: string;
  byLocal: Map<string, MappingGroup>;
  byOrg: Map<string, MappingGroup[]>;
  order: Map<string, number>;
}

export type MappingProblem = 'duplicate_local' | 'empty_group' | 'unresolved_with_org';

/** Kontrola mapy przy imporcie (ADR-012): żaden werset wydania dwa razy, grupy niepuste. */
export function checkMapping(m: EditionMapping): MappingProblem[] {
  const out = new Set<MappingProblem>();
  const seen = new Set<string>();
  for (const g of m.groups) {
    if (!g.local.length || (!g.org.length && g.status !== 'unresolved')) out.add('empty_group');
    if (g.status === 'unresolved' && g.org.length) out.add('unresolved_with_org');
    for (const k of g.local) { if (seen.has(k)) out.add('duplicate_local'); seen.add(k); }
  }
  return [...out];
}

export function indexMapping(m: EditionMapping): MappingIndex {
  const byLocal = new Map<string, MappingGroup>();
  const byOrg = new Map<string, MappingGroup[]>();
  const order = new Map<string, number>();
  let i = 0;
  for (const g of m.groups) {
    for (const k of g.local) { byLocal.set(k, g); order.set(k, i++); }
    for (const o of g.org) byOrg.set(o, [...(byOrg.get(o) ?? []), g]);
  }
  return {editionId: m.editionId, byLocal, byOrg, order};
}

export interface Slot {editionId: string; verses: {key: string; text: string}[]}
export interface CoupledPayload {
  /** Zwarte sloty w kolejności zestawu (albo jeden slot przekładu spoza zestawu / w trybie jednego przekładu). */
  slots: Slot[];
  /** Wariant „Biblia N”: liczba faktycznie dostępnych kompletnych przekładów. 0: brak aktywnej warstwy. */
  variant: number;
  /** Zaznaczenie w sterującym przekładzie po rozszerzeniu do pełnej grupy (do adresu, np. Pwt 5,17–20). */
  selection: string[];
  expanded: boolean;
  /** Przekłady pominięte: brak odpowiednika całości albo części zakresu (nie pokazujemy niepełnego jako kompletnego). */
  missing: {editionId: string; reason: 'none' | 'partial'}[];
}

export interface CoupledInput {
  /** Zestaw w zapisanej kolejności (najwyżej cztery trwałe ID przekładów). */
  set: string[];
  /** Przekład, w którym operator zaznaczył wersety (dowolny członek zestawu albo przekład spoza niego). */
  controller: string;
  /** Zaznaczone wersety sterującego przekładu. */
  selection: string[];
  maps: Map<string, MappingIndex>;
  /** Tekst wersetu wydania; brak to brak danych. */
  text: (editionId: string, key: string) => string | undefined;
  /** Szybki tryb jednego przekładu (uzupełnienie właściciela 2026-12-17): tylko sterujący, bez sprzężenia. */
  single?: boolean;
}

const sortBy = (idx: MappingIndex, keys: Iterable<string>) => [...keys].sort((a, b) => (idx.order.get(a) ?? 0) - (idx.order.get(b) ?? 0));

/**
 * Payload zestawu sprzężonego (§5.2, ADR-012). Zaznaczenie rozszerza się do najmniejszej grupy, która ma pełne odpowiedniki
 * we wszystkich przekładach z danymi; przekład bez odpowiednika wypada, a sloty się kompaktują.
 */
export function coupledPayload(input: CoupledInput): CoupledPayload {
  const {controller, maps, text} = input;
  const inSet = input.set.slice(0, MAX_COUPLED).includes(controller);
  const editions = input.single || !inSet ? [controller] : input.set.slice(0, MAX_COUPLED);
  const ctrl = maps.get(controller);
  const empty: CoupledPayload = {slots: [], variant: 0, selection: [], expanded: false, missing: []};
  if (!ctrl || !input.selection.length) return empty;
  const has = (ed: string, k: string) => (text(ed, k) ?? '').trim() !== '';

  // Tylko sterujący (spoza zestawu albo tryb jednego przekładu): bez map, wyłącznie wersety z tekstem.
  if (editions.length === 1) {
    const verses = sortBy(ctrl, input.selection).filter(k => has(controller, k)).map(k => ({key: k, text: text(controller, k)!}));
    return {...empty, slots: verses.length ? [{editionId: controller, verses}] : [], variant: verses.length ? 1 : 0, selection: verses.map(v => v.key)};
  }

  // Wersety wzorca zaznaczenia; potem rozszerzanie do punktu stałego po wszystkich przekładach z mapą.
  const org = new Set<string>();
  for (const k of input.selection) for (const o of ctrl.byLocal.get(k)?.org ?? []) org.add(o);
  const active = editions.filter(e => maps.has(e));
  const local = new Map<string, Set<string>>(active.map(e => [e, new Set<string>()]));
  for (let changed = true; changed;) {
    changed = false;
    for (const e of active) {
      const idx = maps.get(e)!;
      for (const o of [...org]) {
        for (const g of idx.byOrg.get(o) ?? []) {
          for (const k of g.local) if (!local.get(e)!.has(k)) { local.get(e)!.add(k); changed = true; }
          for (const x of g.org) if (!org.has(x)) { org.add(x); changed = true; }
        }
      }
    }
  }
  for (const k of input.selection) local.get(controller)?.add(k);

  const slots: Slot[] = [];
  const missing: CoupledPayload['missing'] = [];
  for (const e of editions) {
    const idx = maps.get(e);
    const keys = idx ? sortBy(idx, local.get(e) ?? []) : [];
    const covered = idx ? [...org].filter(o => idx.byOrg.has(o)) : [];
    const withText = keys.filter(k => has(e, k));
    if (!keys.length || !withText.length || !covered.length) { missing.push({editionId: e, reason: 'none'}); continue; }
    if (covered.length < org.size || withText.length < keys.length) { missing.push({editionId: e, reason: 'partial'}); continue; }
    slots.push({editionId: e, verses: keys.map(k => ({key: k, text: text(e, k)!}))});
  }
  const selection = sortBy(ctrl, local.get(controller) ?? []);
  const ctrlShown = slots.some(s => s.editionId === controller);
  return {slots, variant: slots.length, selection, expanded: ctrlShown && selection.length > new Set(input.selection).size, missing};
}
