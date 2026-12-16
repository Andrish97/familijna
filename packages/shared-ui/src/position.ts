// Położenie elementów wyskakujących (position: fixed): zawsze w oknie, EDGE_PAD od krawędzi.
export const EDGE_PAD = 8;
export const ANCHOR_GAP = 8;
export const LIST_GAP = 6;
export const LIST_MIN_HEIGHT = 80;
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

interface Rect {left: number; top: number; right: number; bottom: number; width: number; height: number}
export interface Placement {left: number; top?: number; bottom?: number; width?: number; maxHeight?: number}

/** Lista pod polem: szerokość pola (min. minWidth); nad polem, gdy pod nim jest mniej miejsca. */
export function placeUnder(a: Rect, view: {w: number; h: number}, {minWidth = 0, gap = LIST_GAP, preferredHeight = 260} = {}): Placement {
  const width = Math.min(Math.max(a.width, minWidth), view.w - 2 * EDGE_PAD);
  const below = view.h - a.bottom - gap;
  const above = a.top - gap;
  const down = below >= Math.min(preferredHeight, above) || below >= above;
  const left = clamp(a.left, EDGE_PAD, view.w - width - EDGE_PAD);
  const maxHeight = Math.max(down ? below : above, LIST_MIN_HEIGHT);
  return down ? {left, width, top: a.bottom + gap, maxHeight} : {left, width, bottom: view.h - a.top + gap, maxHeight};
}

/** Menu pod przyciskiem, wyrównane do prawej (align "start": do lewej); gdy brak miejsca, nad nim. */
export function placeDropdown(a: Rect, size: {width: number; height: number}, view: {w: number; h: number}, align: 'start' | 'end' = 'end'): Placement {
  const left = clamp(align === 'start' ? a.left : a.right - size.width, EDGE_PAD, view.w - size.width - EDGE_PAD);
  let top = a.bottom + ANCHOR_GAP;
  if (top + size.height > view.h - EDGE_PAD) top = a.top - size.height - ANCHOR_GAP;
  return {left, top: clamp(top, EDGE_PAD, view.h - size.height - EDGE_PAD)};
}

export function placementStyle(p: Placement | null): React.CSSProperties {
  if (!p) return {left: -9999, top: 0};
  return {position: 'fixed', left: p.left, top: p.top, bottom: p.bottom, width: p.width, maxHeight: p.maxHeight};
}
