import pl from './locales/pl.json';
import en from './locales/en.json';
import uk from './locales/uk.json';

export const LANGS = ['pl', 'en', 'uk'] as const;
export type Lang = (typeof LANGS)[number];
export type MessageKey = keyof typeof pl;

const dictionaries: Record<Lang, Record<MessageKey, string>> = {pl, en, uk};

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
  const text = dictionaries[lang][key] ?? dictionaries.pl[key];
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Klucze obecne w polskim słowniku, a brakujące w innym języku. */
export function missingKeys(lang: Lang): MessageKey[] {
  return (Object.keys(pl) as MessageKey[]).filter(key => !(key in dictionaries[lang]));
}
