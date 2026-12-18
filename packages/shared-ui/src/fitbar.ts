// Pasek górny bez nakładania się (zasada „nic uciętego”, uwaga właściciela 2026-12-18: zawsze się mieści, przyciski
// z napisami albo same ikony zależnie od szerokości). Pasek ma trzy części (lewa, środek, prawa; środek na środku).
// Naturalną szerokość mierzymy w trybie pomiaru (data-measure: bez kurczenia, z napisami), zanim przeglądarka narysuje pasek;
// gdy się nie mieści, pasek dostaje data-compact (style: same ikony, napis w podpowiedzi).
import {useLayoutEffect, useState, type DependencyList, type RefObject} from 'react';

export function useFitBar(bar: RefObject<HTMLElement | null>, deps: DependencyList = []): boolean {
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      const was = el.hasAttribute('data-compact');
      el.setAttribute('data-measure', '');
      el.removeAttribute('data-compact');
      const [l, c, r] = [...el.children].map(p => (p as HTMLElement).scrollWidth);
      const cs = getComputedStyle(el);
      const need = (c ?? 0) + 2 * Math.max(l ?? 0, r ?? 0) + 2 * parseFloat(cs.columnGap || '0') + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      el.removeAttribute('data-measure');
      if (was) el.setAttribute('data-compact', '');
      setCompact(el.clientWidth < need);
    };
    measure();
    // Zmiana rozmiaru okna, nie obserwacja paska: sam pomiar zmienia na chwilę układ i nie może wywołać kolejnego pomiaru.
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, deps);
  return compact;
}
