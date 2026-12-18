// Rozdzielnik kolumn (uwaga właściciela 2026-12-18): wyraźna linia od krawędzi do krawędzi, którą można chwycić
// i zmienić szerokość sąsiedniej kolumny w podanych granicach. Klawiatura: strzałki (±16 px), Home i End.
// Dwuklik przywraca szerokość domyślną. Szerokość zapamiętuje useStoredWidth (localStorage, tylko wygoda przeglądarki).
import {useCallback, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent} from 'react';

const STEP = 16;
const clamp = (v: number, min: number, max: number) => Math.round(Math.min(Math.max(v, min), Math.max(min, max)));

/** Szerokość kolumny zapamiętana pod kluczem, zawsze w granicach [min, max]. */
export function useStoredWidth(key: string, initial: number, min: number, max: number): [number, (w: number) => void] {
  const [width, setWidth] = useState(() => {
    try { const v = Number(localStorage.getItem(key)); return v ? clamp(v, min, max) : initial; } catch { return initial; }
  });
  const set = useCallback((w: number) => {
    setWidth(w);
    try { localStorage.setItem(key, String(w)); } catch { /* tryb prywatny */ }
  }, [key]);
  return [clamp(width, min, max), set];
}

/**
 * side: po której stronie rozdzielnika leży zmieniana kolumna ('before' — kolumna przed linią, np. lewa;
 * 'after' — kolumna za linią, np. prawa). Przeciągnięcie w stronę kolumny ją zwęża.
 */
export function Splitter({value, onChange, min, max, initial, side = 'before', label, testId}: {
  value: number; onChange: (w: number) => void; min: number; max: number; initial: number; side?: 'before' | 'after'; label: string; testId?: string;
}) {
  const drag = useRef<{x: number; w: number} | null>(null);
  const [active, setActive] = useState(false);
  const dir = side === 'before' ? 1 : -1;
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {x: e.clientX, w: value};
    setActive(true);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) onChange(clamp(drag.current.w + dir * (e.clientX - drag.current.x), min, max));
  };
  const up = () => { drag.current = null; setActive(false); };
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const by = {ArrowLeft: -STEP * dir, ArrowRight: STEP * dir}[e.key as 'ArrowLeft' | 'ArrowRight'];
    if (by !== undefined) onChange(clamp(value + by, min, max));
    else if (e.key === 'Home') onChange(min);
    else if (e.key === 'End') onChange(max);
    else return;
    e.preventDefault();
  };
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
      tabIndex={0} className={'splitter' + (active ? ' is-active' : '')} data-testid={testId} title={label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onDoubleClick={() => onChange(clamp(initial, min, max))} />
  );
}
