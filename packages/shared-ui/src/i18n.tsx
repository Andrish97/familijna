import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {LANG_LABELS, LANGS, normalizeLang, translate, type Lang, type MessageKey} from '@verseon/i18n';
import {Select} from './select';

export const LANG_STORAGE_KEY = 'verseon.lang';
const LANG_ICONS: Record<Lang, string> = {pl: 'flag-pl', en: 'lang-en', uk: 'flag-ua'};
type T = (key: MessageKey, params?: Record<string, string | number>) => string;
interface I18n {lang: Lang; setLang: (lang: Lang) => void; t: T}
const Ctx = createContext<I18n | null>(null);

/** Język: ?lang= w adresie, potem zapamiętany wybór, potem przeglądarka. Wybór zapisuje się i ustawia <html lang>. */
export function initialLang(): Lang {
  const fromUrl = new URL(window.location.href).searchParams.get('lang');
  let stored: string | null = null;
  try { stored = localStorage.getItem(LANG_STORAGE_KEY); } catch { /* tryb prywatny */ }
  return normalizeLang(fromUrl ?? stored ?? navigator.language);
}

export function I18nProvider({children, lang: fixed}: {children: ReactNode; lang?: Lang}) {
  const [lang, setLangState] = useState<Lang>(() => fixed ?? initialLang());
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try { localStorage.setItem(LANG_STORAGE_KEY, next); } catch { /* tryb prywatny */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo<I18n>(() => ({lang, setLang, t: (key, params) => translate(lang, key, params)}), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n poza I18nProvider');
  return ctx;
}

/** Przełącznik języka: lista rozwijana z nazwami w danym języku. */
export function LangSwitcher({className = ''}: {className?: string}) {
  const {lang, setLang, t} = useI18n();
  return <Select className={className} label={t('lang.label')} value={lang} onChange={v => setLang(normalizeLang(v))}
    options={LANGS.map(code => ({value: code, label: LANG_LABELS[code], icon: LANG_ICONS[code]}))} testId="lang" />;
}
