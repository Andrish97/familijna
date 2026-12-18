import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Icon} from './icon';
import {useI18n} from './i18n';
import {clamp, EDGE_PAD, placeDropdown, placementStyle, type Placement} from './position';
import {useDeviceProfile} from './device-react';
import {guardState, type GuardRule, type GuardState} from './device';
import type {MessageKey} from '@verseon/i18n';

export interface MenuItem {id: string; label: string; icon?: string; danger?: boolean; disabled?: boolean}
/** Menu pod przyciskiem (role menu): strzałki, Home/End, Enter, Escape wraca do przycisku; klik poza menu zamyka. */
/** text: napis obok ikony przycisku (np. „Pobierz”); bez niego sam przycisk z ikoną. */
export function Menu({label, icon = 'more', text, items, onSelect, align = 'end', testId}: {label: string; icon?: string; text?: string; items: MenuItem[]; onSelect: (id: string) => void; align?: 'start' | 'end'; testId?: string}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Placement | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = useCallback((focus = false) => { setOpen(false); setPlace(null); if (focus) btn.current?.focus(); }, []);
  useLayoutEffect(() => {
    if (!open || !btn.current || !menu.current) return;
    const m = menu.current.getBoundingClientRect();
    setPlace(placeDropdown(btn.current.getBoundingClientRect(), {width: m.width, height: m.height}, {w: innerWidth, h: innerHeight}, align));
  }, [open, align]);
  // Fokus dopiero, gdy menu jest już widoczne w docelowym miejscu.
  useEffect(() => { if (open && place) menu.current?.querySelector<HTMLElement>('.menu-item:not(:disabled)')?.focus(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(); };
    const onScroll = () => close();
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll); };
  }, [open, close]);
  const onKey = (e: React.KeyboardEvent) => {
    const list = [...(menu.current?.querySelectorAll<HTMLElement>('.menu-item:not(:disabled)') ?? [])];
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = ({ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1} as Record<string, number>)[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close();
    else if (next !== undefined) { e.preventDefault(); list[next]?.focus(); }
  };
  return (
    <>
      <button ref={btn} type="button" className="btn sm" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} data-testid={testId}
        onClick={() => (open ? close() : setOpen(true))} onKeyDown={e => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } }}>
        <Icon name={icon} />{text && <span>{text}</span>}
      </button>
      {open && createPortal(
        <div ref={menu} className="context-menu" role="menu" aria-label={label} style={{...placementStyle(place), visibility: place ? 'visible' : 'hidden'}} onKeyDown={onKey}>
          {items.map(it => (
            <button key={it.id} type="button" role="menuitem" className={'menu-item' + (it.danger ? ' is-danger' : '')} disabled={it.disabled}
              onClick={() => { close(true); onSelect(it.id); }}>{it.icon && <Icon name={it.icon} />}<span>{it.label}</span></button>
          ))}
        </div>, document.body)}
    </>
  );
}

/**
 * Podpowiedzi (.app-tooltip): jedna warstwa dla całej aplikacji. Elementy z data-tooltip albo title
 * (title przejmujemy, by nie pokazywać dymku przeglądarki). Pokaz po najechaniu i przy fokusie z klawiatury,
 * położenie nad elementem (pod nim, gdy brak miejsca), zawsze w oknie.
 */
export function TooltipLayer() {
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = tip.current!;
    let active: Element | null = null;
    let keyboard = false;
    const take = (node: Element) => {
      const title = node.getAttribute('title');
      if (title !== null) { if (title) node.setAttribute('data-tooltip', title); node.removeAttribute('title'); }
      return node.getAttribute('data-tooltip');
    };
    const show = (node: Element) => {
      const text = take(node);
      if (!text) return;
      active = node;
      el.textContent = text;
      el.hidden = false;
      const a = node.getBoundingClientRect();
      const m = el.getBoundingClientRect();
      let top = a.top - m.height - 8;
      if (top < EDGE_PAD) top = a.bottom + 8;
      el.style.left = clamp(a.left + a.width / 2 - m.width / 2, EDGE_PAD, innerWidth - m.width - EDGE_PAD) + 'px';
      el.style.top = clamp(top, EDGE_PAD, innerHeight - m.height - EDGE_PAD) + 'px';
    };
    const hide = () => { active = null; el.hidden = true; };
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest('[data-tooltip], [title]') : null);
    const over = (e: PointerEvent) => { if (e.pointerType === 'touch') return; const n = target(e); if (n && n !== active) show(n); else if (!n && active) hide(); };
    const focus = (e: FocusEvent) => { const n = target(e); if (n && keyboard) show(n); };
    const keys = (e: KeyboardEvent) => { keyboard = e.key === 'Tab'; if (e.key === 'Escape') hide(); };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', keys, true);
    window.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide); document.removeEventListener('keydown', keys, true); window.removeEventListener('scroll', hide, true);
    };
  }, []);
  return createPortal(<div ref={tip} className="app-tooltip" role="tooltip" hidden style={{position: 'fixed'}} />, document.body);
}

type ToastKind = 'info' | 'error';
const ToastCtx = createContext<((message: string, kind?: ToastKind) => void) | null>(null);
export const TOAST_MS = 3000;
/**
 * Jeden dymek komunikatu po akcji (.app-toast): nowy zastępuje poprzedni, zwykły znika po 3 s,
 * błąd zostaje do kliknięcia. Tylko tam, gdzie efektu akcji nie widać na ekranie.
 */
export function ToastProvider({children}: {children: ReactNode}) {
  const [state, setState] = useState<{text: string; kind: ToastKind; key: number} | null>(null);
  const [show, setShow] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((text: string, kind: ToastKind = 'info') => {
    if (!text.trim()) return;
    clearTimeout(timer.current);
    setShow(false);
    setState(s => ({text, kind, key: (s?.key ?? 0) + 1}));
    requestAnimationFrame(() => setShow(true));
    if (kind !== 'error') timer.current = setTimeout(() => setShow(false), TOAST_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      {state && createPortal(
        <div className={'app-toast' + (show ? ' show' : '') + (state.kind === 'error' ? ' error' : '')} role={state.kind === 'error' ? 'alert' : 'status'}
          aria-live={state.kind === 'error' ? 'assertive' : 'polite'} onClick={() => setShow(false)} data-testid="toast">
          <span className="app-toast-text">{state.text}</span><span className="app-toast-close" aria-hidden="true">✕</span>
        </div>, document.body)}
    </ToastCtx.Provider>
  );
}
export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast poza ToastProvider');
  return ctx;
}

/**
 * Boczny panel roboczy (.drawer + .drawer-scrim) w wąskim oknie (do 980 px). Escape i tło zamykają,
 * fokus wraca do przycisku; w szerokim oknie panel stoi w układzie strony.
 * side: strona, z której się wysuwa (kolumna planu: z lewej). below: pod paskiem górnym, pasek zostaje klikalny
 * (przycisk, który wysunął zasłonkę, ją chowa).
 */
export function Drawer({open, onClose, children, label, side = 'right', below = false}: {open: boolean; onClose: () => void; children: ReactNode; label: string; side?: 'left' | 'right'; below?: boolean}) {
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    panel.current?.querySelector<HTMLElement>('button, [href], input')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); (opener.current as HTMLElement | null)?.focus?.(); };
  }, [open, onClose]);
  return createPortal(
    <>
      <button type="button" className={'drawer-scrim is-float' + (below ? ' is-below' : '') + (open ? ' is-open' : '')} aria-hidden="true" tabIndex={-1} onClick={onClose} />
      <aside ref={panel} className={'drawer is-float' + (side === 'left' ? ' is-left' : '') + (below ? ' is-below' : '') + (open ? ' is-open' : '')} aria-label={label} inert={!open || undefined} data-testid="drawer">{children}</aside>
    </>, document.body);
}

export interface BlockingAction {key: string; label: string; icon?: string; accent?: boolean; onClick: () => void}
/** Pełnoekranowa blokada (.blocking-overlay): ikona, tytuł, tekst, przyciski. Nie zamyka się kliknięciem w tło. */
export function BlockingScreen({icon, title, message, actions = [], testId}: {icon: string; title: string; message: string; actions?: BlockingAction[]; testId?: string}) {
  useEffect(() => {
    document.documentElement.classList.add('blocking-open');
    return () => document.documentElement.classList.remove('blocking-open');
  }, []);
  return createPortal(
    <div className="blocking-overlay is-open" data-testid={testId}>
      <div className="blocking-card" role="alertdialog" aria-labelledby="blockingTitle" aria-describedby="blockingMsg">
        <div className="blocking-heading"><span className="blocking-icon"><Icon name={icon} /></span><h2 className="blocking-title" id="blockingTitle">{title}</h2></div>
        <div className="blocking-message" id="blockingMsg">{message}</div>
        {actions.length > 0 && (
          <div className="blocking-actions">
            {actions.map(a => <button key={a.key} type="button" className={'blocking-action' + (a.accent ? ' is-accent' : '')} onClick={a.onClick}>{a.icon && <Icon name={a.icon} />} {a.label}</button>)}
          </div>
        )}
      </div>
    </div>, document.body);
}

const GUARD_TEXT: Record<Exclude<GuardState, 'ok'>, {icon: string; title: MessageKey; message: MessageKey}> = {
  phone: {icon: 'phone', title: 'guard.phoneTitle', message: 'guard.phoneMessage'},
  screen: {icon: 'fullscreen-enter', title: 'guard.screenTitle', message: 'guard.screenMessage'},
  rotate: {icon: 'rotate-right', title: 'guard.rotateTitle', message: 'guard.rotateMessage'},
  narrow: {icon: 'fullscreen-enter', title: 'guard.narrowTitle', message: 'guard.narrowMessage'},
  small: {icon: 'fullscreen-enter', title: 'guard.smallTitle', message: 'guard.smallMessage'},
};
/**
 * Kontrola rozmiaru okna dla ekranów roboczych: za wąskie/niskie okno, telefon albo obrót pokazują blokadę
 * zamiast rozjechanego układu. Reaguje na zmianę rozmiaru, obrót i powiększenie. „Wróć” przy obrocie nie ma sensu.
 */
/** actions: dodatkowe przyciski blokady (np. powiadomienia panelu na telefonie), po „Wróć”. */
export function WindowGuard({children, rule, onBack, actions = []}: {children: ReactNode; rule?: GuardRule; onBack?: () => void; actions?: BlockingAction[]}) {
  const {t} = useI18n();
  const state = guardState(useDeviceProfile(), rule);
  if (state === 'ok') return <>{children}</>;
  const txt = GUARD_TEXT[state];
  return (
    <>
      <div aria-hidden="true" inert>{children}</div>
      <BlockingScreen testId="window-guard" icon={txt.icon} title={t(txt.title)} message={t(txt.message)}
        actions={state === 'rotate' ? [] : [...(onBack ? [{key: 'back', label: t('guard.back'), icon: 'arrow-left', onClick: onBack}] : []), ...actions]} />
    </>
  );
}
