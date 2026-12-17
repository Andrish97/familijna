/* global document, localStorage, window */
// Motyw: Auto (według systemu), ciemny albo jasny. Wybór w localStorage, na <html data-theme>.
// Pierwszą klatkę ustawia public/theme-boot.js (przed stylami), dalej pilnuje tego ThemeProvider.
// Ekrany emisji mogą wymusić ciemny przez data-theme-lock na <html>.
import {createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode} from 'react';
import {useI18n} from './i18n';
import {Select} from './select';

export const THEME_STORAGE_KEY = 'verseon.theme';
export const THEME_PREFS = ['auto', 'dark', 'light'] as const;
export type ThemePref = (typeof THEME_PREFS)[number];
export type Theme = 'dark' | 'light';

const media = () => window.matchMedia?.('(prefers-color-scheme: light)');
export function storedThemePref(): ThemePref {
  let v: string | null = null;
  try { v = localStorage.getItem(THEME_STORAGE_KEY); } catch { /* tryb prywatny */ }
  return (THEME_PREFS as readonly string[]).includes(v ?? '') ? (v as ThemePref) : 'auto';
}
export function resolveTheme(pref: ThemePref): Theme {
  if (document.documentElement.hasAttribute('data-theme-lock')) return 'dark';
  if (pref === 'auto') return media()?.matches ? 'light' : 'dark';
  return pref;
}

interface ThemeCtx {pref: ThemePref; theme: Theme; setPref: (p: ThemePref) => void}
const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({children}: {children: ReactNode}) {
  const [pref, setPrefState] = useState<ThemePref>(storedThemePref);
  const [theme, setTheme] = useState<Theme>(() => resolveTheme(storedThemePref()));
  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    try { localStorage.setItem(THEME_STORAGE_KEY, p); } catch { /* tryb prywatny */ }
  }, []);
  useEffect(() => {
    const apply = () => {
      const t = resolveTheme(pref);
      setTheme(t);
      document.documentElement.dataset.theme = t;
    };
    apply();
    const m = media();
    m?.addEventListener('change', apply);
    // Zmiana w innej karcie.
    const onStorage = (e: StorageEvent) => { if (e.key === THEME_STORAGE_KEY) setPrefState(storedThemePref()); };
    window.addEventListener('storage', onStorage);
    return () => { m?.removeEventListener('change', apply); window.removeEventListener('storage', onStorage); };
  }, [pref]);
  const value = useMemo(() => ({pref, theme, setPref}), [pref, theme, setPref]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Bez ThemeProvider (np. testy komponentu): motyw z <html>, bez zmiany. */
export function useTheme(): ThemeCtx {
  return useContext(Ctx) ?? {pref: 'auto', theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark', setPref: () => {}};
}

/** Wybór motywu; iconOnly: sam przycisk z ikoną bieżącego motywu (pasek górny). */
export function ThemeSwitcher({className = '', iconOnly = false}: {className?: string; iconOnly?: boolean}) {
  const {t} = useI18n();
  const {pref, setPref} = useTheme();
  return <Select className={className} label={t('theme.label')} value={pref} onChange={v => setPref(v as ThemePref)} testId="theme" iconOnly={iconOnly} minMenuWidth={iconOnly ? 190 : undefined}
    options={THEME_PREFS.map(p => ({value: p, label: t(`theme.${p}`), icon: `theme-${p}`}))} />;
}
