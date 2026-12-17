import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {LANG_LABELS, LANGS, isLangLoaded, loadLang, normalizeLang, translate, type Lang, type MessageKey} from '@verseon/i18n';
import {Select} from './select';

export const LANG_STORAGE_KEY = 'verseon.lang';
const LANG_ICONS: Record<Lang, string> = {pl: 'flag-pl', en: 'lang-en', uk: 'flag-ua'};
type T = (key: MessageKey, params?: Record<string, string | number>) => string;
interface I18n {lang: Lang; setLang: (lang: Lang) => void; t: T}
const Ctx = createContext<I18n | null>(null);

const LANG_TAG = /^\/(pl|en|uk)(?=\/|$)/;
/** Tag języka w ścieżce strony (/en/…), jeśli jest. */
export const langTag = (pathname = window.location.pathname): Lang | null => (LANG_TAG.exec(pathname)?.[1] as Lang | undefined) ?? null;

/** Język: tag w ścieżce (/en/…), ?lang= w adresie, zapamiętany wybór, przeglądarka. Wybór zapisuje się i ustawia <html lang>. */
export function initialLang(): Lang {
  const tag = langTag();
  if (tag) return tag;
  const fromUrl = new URL(window.location.href).searchParams.get('lang');
  let stored: string | null = null;
  try { stored = localStorage.getItem(LANG_STORAGE_KEY); } catch { /* tryb prywatny */ }
  return normalizeLang(fromUrl ?? stored ?? navigator.language);
}

export function I18nProvider({children, lang: fixed}: {children: ReactNode; lang?: Lang}) {
  const [lang, setLangInner] = useState<Lang>(() => fixed ?? initialLang());
  // Słownik języka pobierany osobno: do czasu pobrania nic nie pokazujemy (zwykle krócej niż start Reacta).
  const [ready, setReady] = useState(() => isLangLoaded(lang));
  const setLangState = useCallback((next: Lang) => {
    if (isLangLoaded(next)) { setLangInner(next); setReady(true); return; }
    void loadLang(next).then(() => { setLangInner(next); setReady(true); }, () => { setLangInner(next); setReady(true); });
  }, []);
  useEffect(() => { if (!ready) setLangState(lang); }, [ready, lang, setLangState]);
  const setLang = useCallback((next: Lang) => {
    try { localStorage.setItem(LANG_STORAGE_KEY, next); } catch { /* tryb prywatny */ }
    // Adres z tagiem języka: ta sama strona pod adresem w nowym języku (mapa stron, przekierowania Workera).
    const {pathname, search, hash} = window.location;
    // Bez przeładowania: adres dostaje nowy tag, a strona słucha zdarzenia verseon:navigate.
    if (!fixed && langTag(pathname) && langTag(pathname) !== next) {
      window.history.replaceState(window.history.state, '', pathname.replace(LANG_TAG, '/' + next) + search + hash);
      window.dispatchEvent(new Event('verseon:navigate'));
    }
    setLangState(next);
  }, [fixed, setLangState]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  // Zmiana w innym oknie tej samej aplikacji (okno ustawień desktopu, inna karta).
  useEffect(() => {
    if (fixed) return;
    const onStorage = (e: StorageEvent) => { if (e.key === LANG_STORAGE_KEY && e.newValue) setLangState(normalizeLang(e.newValue)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [fixed, setLangState]);
  const value = useMemo<I18n>(() => ({lang, setLang, t: (key, params) => translate(lang, key, params)}), [lang, setLang]);
  return <Ctx.Provider value={value}>{ready ? children : null}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n poza I18nProvider');
  return ctx;
}

/** Przełącznik języka: lista rozwijana z nazwami w danym języku; iconOnly: sam przycisk z flagą (strony dla niezalogowanych). */
export function LangSwitcher({className = '', iconOnly = false}: {className?: string; iconOnly?: boolean}) {
  const {lang, setLang, t} = useI18n();
  return <Select className={className} label={t('lang.label')} value={lang} onChange={v => setLang(normalizeLang(v))} iconOnly={iconOnly} minMenuWidth={iconOnly ? 170 : undefined}
    options={LANGS.map(code => ({value: code, label: LANG_LABELS[code], icon: LANG_ICONS[code]}))} testId="lang" />;
}
