import pl from './locales/pl.json';

export const LANGS = ['pl', 'en', 'uk'] as const;
export type Lang = (typeof LANGS)[number];
export type MessageKey = keyof typeof pl;

type Dict = Record<MessageKey, string>;
// Polski jest w paczce (zapasowy). Angielski i ukraiński to osobne części pobierane od razu przy starcie (wydajność, krok 5).
const dictionaries: Partial<Record<Lang, Dict>> = {pl};
const loaders: Record<Exclude<Lang, 'pl'>, () => Promise<{default: unknown}>> = {
  en: () => import('./locales/en.json'),
  uk: () => import('./locales/uk.json'),
};

/** Czy słownik języka jest już pobrany. */
export const isLangLoaded = (lang: Lang): boolean => Boolean(dictionaries[lang]);

/** Pobiera słownik języka (raz). */
export async function loadLang(lang: Lang): Promise<void> {
  if (dictionaries[lang] || lang === 'pl') return;
  dictionaries[lang] = (await loaders[lang]()).default as Dict;
}

export const LANG_LABELS: Record<Lang, string> = {pl: 'Polski', en: 'English', uk: 'Українська'};

/** Język z ustawień lub przeglądarki. Nieznany kod daje polski. */
export function normalizeLang(raw: string | null | undefined): Lang {
  const v = String(raw ?? '').toLowerCase();
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('uk') || v.startsWith('ua')) return 'uk';
  return 'pl';
}

/** Tłumaczenie z podstawieniem {nazwa}. Brak klucza w języku daje tekst polski. */
export function translate(lang: Lang, key: MessageKey, params: Record<string, string | number> = {}): string {
  const text = dictionaries[lang]?.[key] ?? pl[key];
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Klucze obecne w polskim słowniku, a brakujące w innym języku. */
export async function missingKeys(lang: Lang): Promise<MessageKey[]> {
  await loadLang(lang);
  const dict = dictionaries[lang] ?? {};
  return (Object.keys(pl) as MessageKey[]).filter(key => !(key in dict));
}
