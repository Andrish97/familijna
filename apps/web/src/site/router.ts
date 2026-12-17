/* global window, document */
// Jedna strona bez przeładowań (ADR-014): przejścia w obrębie mapy stron zmieniają adres przez History API.
// Klik w zwykły link do strony z mapy jest przechwytywany. Zmiana języka i przekierowania używają navigate().
import {useEffect, useState} from 'react';
import {pageForPath, splitLang} from '@verseon/core';

const EVENT = 'verseon:navigate';

export function navigate(href: string, {replace = false} = {}) {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin) { window.location.assign(href); return; }
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url.pathname + url.search + url.hash);
  window.dispatchEvent(new Event(EVENT));
  if (!url.hash) window.scrollTo(0, 0);
}

/** Bieżący adres; komponent renderuje się ponownie po każdym przejściu. */
export function useLocationHref(): string {
  const [href, setHref] = useState(() => window.location.href);
  useEffect(() => {
    const update = () => setHref(window.location.href);
    window.addEventListener('popstate', update);
    window.addEventListener(EVENT, update);
    // Przejście z efektu dziecka mogło wyprzedzić nasłuch (efekty dzieci biegną przed rodzicem).
    update();
    return () => { window.removeEventListener('popstate', update); window.removeEventListener(EVENT, update); };
  }, []);
  return href;
}

/** Przechwytuje kliknięcia w linki do stron z mapy (bez nowej karty, modyfikatorów i pobierania). */
export function useLinkInterception() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute('download') || a.dataset.reload !== undefined) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      if (!pageForPath(splitLang(url.pathname).rest)) return;
      e.preventDefault();
      navigate(url.href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
}
