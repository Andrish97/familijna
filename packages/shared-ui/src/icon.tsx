import {useEffect, useId, useRef} from 'react';
import {ICON_PARTS} from './icon-parts';

// Ikony z @verseon/shared-styles/icons jako <svg class="ico"> w treści (CSP bez zewnętrznych obrazków).
const files = import.meta.glob('../../shared-styles/icons/*/*.svg', {query: '?raw', import: 'default', eager: true}) as Record<string, string>;
interface Parsed {attrs: Record<string, string>; inner: string}
const ICONS: Record<string, Parsed> = {};
const KEEP = ['viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'];
const REACT: Record<string, string> = {'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin'};
for (const [path, svg] of Object.entries(files)) {
  const m = /^<svg([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg.trim());
  if (!m) continue;
  const attrs: Record<string, string> = {};
  for (const [, k, v] of m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)) if (KEEP.includes(k!)) attrs[REACT[k!] ?? k!] = v!;
  ICONS[path.split('/').pop()!.replace(/\.svg$/, '')] = {attrs, inner: m[2]!};
}
export const iconNames = (): string[] => Object.keys(ICONS).sort();

/** Czy ikona ma wersję z ruchomymi częściami. */
export const isAnimatedIcon = (name: string): boolean => name in ICON_PARTS;

/**
 * Ikona 24×24 rysowana currentColor (style: svg.ico). Nieznana nazwa nie rysuje niczego.
 * animated: wersja z częściami (data-icon-animation), jeśli ikona ją ma; stan daje rodzic.
 */
export function Icon({name, className, animated = false}: {name: string; className?: string; animated?: boolean}) {
  const uid = useId().replace(/[^\w-]/g, '');
  const ref = useRef<SVGSVGElement>(null);
  const parts = animated ? ICON_PARTS[name] : undefined;
  useIconMotion(ref, parts?.animation === 'steam');
  const icon = ICONS[name];
  if (!icon) return null;
  const cls = 'ico' + (className ? ' ' + className : '');
  if (parts) {
    // id masek i gradientów unikalne na stronie (kilka kopii tej samej ikony).
    const markup = parts.markup.replace(/\bid="([^"]+)"/g, `id="${uid}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${uid}-$1)`);
    return <svg ref={ref} className={cls} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"
      data-icon-animation={parts.animation} dangerouslySetInnerHTML={{__html: markup}} />;
  }
  return <svg className={cls} aria-hidden="true" focusable="false" {...icon.attrs}
    dangerouslySetInnerHTML={{__html: icon.inner}} />;
}

/** Ruch SMIL (para nad kawą) tylko w widocznym obszarze, na widocznej karcie i bez prefers-reduced-motion. */
function useIconMotion(ref: React.RefObject<SVGSVGElement | null>, on: boolean) {
  useEffect(() => {
    const svg = ref.current;
    if (!on || !svg || typeof IntersectionObserver !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false, started = false;
    const sync = () => {
      const run = visible && !document.hidden && !reduce.matches;
      if (run) {
        svg.unpauseAnimations();
        if (!started) { svg.querySelectorAll('animate').forEach(a => (a as SVGAnimationElement).beginElement()); started = true; }
      } else svg.pauseAnimations();
      svg.toggleAttribute('data-icon-running', run);
    };
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); });
    io.observe(svg);
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', sync); reduce.removeEventListener('change', sync); };
  }, [ref, on]);
}
