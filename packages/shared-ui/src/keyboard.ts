/* global window, document, navigator, requestAnimationFrame */
// Klawiatura ekranowa jak w poprzednim projekcie (zasady UI, ADR-014): klawiatura zasłania stronę i nie zmienia układu
// (meta viewport interactive-widget=resizes-visual). Z VirtualKeyboard API (Chrome na Androidzie) strona przejmuje widok
// i jednym płynnym ruchem stawia aktywne pole 12 px nad klawiaturą, tylko gdy klawiatura by je zasłoniła.
// Bez API (Safari) przesuwa przeglądarka. Wysokość w --keyboard-h, otwarta klawiatura: <html data-keyboard>.
const FIELD_GAP = 12;
const KEYBOARD_MIN = 120;
type VK = EventTarget & {overlaysContent: boolean; boundingRect: DOMRect};

const editable = (el: Element | null): el is HTMLElement =>
  !!el && ((el as HTMLElement).isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
    && !/^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/i.test((el as HTMLInputElement).type || '')));

function scroller(el: HTMLElement): HTMLElement | null {
  for (let n = el.parentElement; n; n = n.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}

/** Odsłania aktywne pole nad klawiaturą o wysokości kb (px). */
export function revealAboveKeyboard(kb: number) {
  const field = document.activeElement;
  if (kb <= 0 || !editable(field)) return;
  const limit = window.innerHeight - kb - FIELD_GAP;
  const over = field.getBoundingClientRect().bottom - limit;
  if (over <= 0) return;
  const box = scroller(field);
  if (box) box.scrollBy({top: over, behavior: 'smooth'});
  else window.scrollBy({top: over, behavior: 'smooth'});
}

let installed = false;
/** Raz na stronę: przejęcie widoku (gdy jest API), atrybuty i odsłanianie pola. */
export function installKeyboard() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const vk = (navigator as Navigator & {virtualKeyboard?: VK}).virtualKeyboard;
  const root = document.documentElement;
  let full = window.visualViewport?.height ?? window.innerHeight;
  const apply = () => {
    const vv = window.visualViewport?.height ?? window.innerHeight;
    if (!editable(document.activeElement)) full = Math.max(vv, window.innerHeight);
    const kb = vk?.overlaysContent ? Math.round(vk.boundingRect.height) : Math.max(0, Math.round(full - vv));
    const open = editable(document.activeElement) && kb > KEYBOARD_MIN;
    root.toggleAttribute('data-keyboard', open);
    root.style.setProperty('--keyboard-h', `${open ? kb : 0}px`);
    if (open && vk?.overlaysContent) revealAboveKeyboard(kb);
  };
  if (vk) {
    try { vk.overlaysContent = true; } catch { /* starsza przeglądarka */ }
    vk.addEventListener('geometrychange', apply);
  }
  window.visualViewport?.addEventListener('resize', apply, {passive: true});
  document.addEventListener('focusin', () => requestAnimationFrame(apply));
  document.addEventListener('focusout', () => requestAnimationFrame(apply));
}
