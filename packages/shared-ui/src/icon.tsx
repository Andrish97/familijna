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

/** Ikona 24×24 rysowana currentColor (style: svg.ico). Nieznana nazwa nie rysuje niczego. */
export function Icon({name, className}: {name: string; className?: string}) {
  const icon = ICONS[name];
  if (!icon) return null;
  return <svg className={'ico' + (className ? ' ' + className : '')} aria-hidden="true" focusable="false" {...icon.attrs}
    dangerouslySetInnerHTML={{__html: icon.inner}} />;
}
