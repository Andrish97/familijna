/* global window, document */
// Mapa stron w interfejsie: bieżąca strona z adresu, linki z powrotem (ret) i cel „Wstecz” (packages/core/src/nav.ts).
import {backTarget, isSiteLang, linkTo, pageForPath, pagePath, splitLang, type PageId} from '@verseon/core';
import {useI18n} from '@verseon/shared-ui';

/** Strona z adresu (z tagiem języka albo bez); null: adres spoza mapy (404). */
export function currentPage(pathname = window.location.pathname): PageId | null {
  return pageForPath(splitLang(pathname.replace(/\/index\.html$/, '/')).rest);
}

export function useNav() {
  const {lang} = useI18n();
  const ctx = () => ({href: window.location.pathname + window.location.search + window.location.hash, lang});
  return {
    lang,
    path: (page: PageId) => pagePath(page, lang),
    link: (page: PageId, params: Record<string, string | null | undefined> = {}) => linkTo(page, params, ctx()),
    back: (page: PageId) => backTarget(page, ctx()),
  };
}

/** Adres strony w języku interfejsu, poza komponentami (przekierowania po zdarzeniach). */
export function sitePath(page: PageId): string {
  const lang = document.documentElement.lang;
  return pagePath(page, isSiteLang(lang) ? lang : 'pl');
}
