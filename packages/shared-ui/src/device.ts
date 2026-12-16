// Profil urządzenia i kontrola rozmiaru okna. Typ urządzenia, orientacja i dostępny obszar to osobne cechy:
// typ wynika z dotyku i krótszego boku ekranu, a to, czy widok się mieści, z bieżącego okna.
export const PHONE_MAX_SHORT_SIDE = 700;
export const SHEET_MAX_WIDTH = 600;
/** Ekrany robocze (edytor, sterowanie): najmniejsze okno. Desktop ustawia to samo jako minimum okna. */
export const MIN_WORK_WIDTH = 980;
export const MIN_WORK_HEIGHT = 580;

export type FormFactor = 'phone' | 'tablet' | 'desktop' | 'tv';
export interface DeviceProfile {
  formFactor: FormFactor; touch: boolean; orientation: 'landscape' | 'portrait';
  viewportWidth: number; viewportHeight: number; screenShortSide: number; screenLongSide: number; keyboard: boolean;
}
export interface Env {
  innerWidth: number; innerHeight: number; screen: {width: number; height: number};
  coarse: boolean; hover: boolean; hasTouch: boolean; userAgent: string; editableFocused: boolean;
}

export function readEnv(): Env {
  const mm = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  const active = document.activeElement as HTMLElement | null;
  return {
    innerWidth: window.innerWidth, innerHeight: window.innerHeight, screen: {width: screen.width, height: screen.height},
    coarse: mm('(pointer: coarse)'), hover: mm('(hover: hover)'), hasTouch: navigator.maxTouchPoints > 0,
    userAgent: navigator.userAgent,
    editableFocused: !!active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)),
  };
}

export function deviceProfile(env: Env): DeviceProfile {
  // Laptop z ekranem dotykowym ma precyzyjny wskaźnik z najechaniem: to komputer.
  const touch = env.coarse && !env.hover;
  const isTv = /SmartTV|SMART-TV|Tizen|web0s|WebOS|HbbTV|BRAVIA|Android TV|GoogleTV|Roku/i.test(env.userAgent);
  const short = Math.min(env.screen.width, env.screen.height);
  const long = Math.max(env.screen.width, env.screen.height);
  return {
    formFactor: isTv ? 'tv' : touch ? (short < PHONE_MAX_SHORT_SIDE ? 'phone' : 'tablet') : 'desktop',
    touch, orientation: env.innerWidth >= env.innerHeight ? 'landscape' : 'portrait',
    viewportWidth: env.innerWidth, viewportHeight: env.innerHeight, screenShortSide: short, screenLongSide: long,
    keyboard: touch && env.editableFocused,
  };
}

/** Okno od dołu zamiast wyśrodkowanego: dotyk (poza TV) albo okno do 600 px. */
export const sheetLayout = (p: DeviceProfile) => (p.touch && p.formFactor !== 'tv') || p.viewportWidth <= SHEET_MAX_WIDTH;

export type GuardState = 'ok' | 'phone' | 'screen' | 'rotate' | 'narrow' | 'small';
export interface GuardRule {minWidth?: number; minHeight?: number; allowPhone?: boolean}

/**
 * Kolejność: fizyczny ekran, telefon, widok dzielony tabletu, szerokość i wysokość okna, obrót gdy pomoże.
 * Komputer i TV nigdy nie dostają prośby o obrót. Klawiatura ekranowa obniża okno, ale to nie jest za małe okno.
 */
export function guardState(p: DeviceProfile, {minWidth = MIN_WORK_WIDTH, minHeight = MIN_WORK_HEIGHT, allowPhone = false}: GuardRule = {}): GuardState {
  if (minWidth > p.screenLongSide) return p.formFactor === 'phone' && !allowPhone ? 'phone' : 'screen';
  if (p.formFactor === 'phone' && !allowPhone) return 'phone';
  if (minWidth > 0 && p.formFactor === 'tablet') {
    const splitHeight = p.viewportHeight < p.screenShortSide * 0.7 && !p.keyboard;
    const splitWidth = p.orientation === 'landscape' && p.viewportWidth < p.screenShortSide * 0.85;
    if (splitHeight || splitWidth) return 'narrow';
  }
  if (p.viewportWidth >= minWidth) {
    const tooShort = minHeight > 0 && p.orientation === 'landscape' && p.viewportHeight < minHeight && !p.keyboard;
    if (!tooShort) return 'ok';
    return p.formFactor === 'tablet' && p.screenShortSide >= minWidth ? 'rotate' : 'small';
  }
  const fullPortrait = p.viewportWidth >= p.screenShortSide * 0.85;
  if (p.formFactor === 'tablet' && p.orientation === 'portrait' && fullPortrait && p.viewportHeight >= minWidth) return 'rotate';
  return 'narrow';
}
