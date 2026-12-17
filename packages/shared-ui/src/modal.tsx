import {createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Icon} from './icon';
import {useI18n} from './i18n';

const CLOSE_MS = 180;
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const stack: string[] = [];

export interface ModalAction {
  value: string; label: string; icon?: string; kind?: 'gold' | 'danger'; disabled?: boolean;
  /** Zapis z okna: tekst błędu zostawia okno i pokazuje błąd w stopce, false zostawia bez komunikatu. */
  run?: () => Promise<string | boolean | void> | string | boolean | void;
}
interface Props {
  open: boolean; title: string; text?: string; children?: ReactNode; actions?: ModalAction[];
  /** Wynik: value przycisku albo null (X, Escape, tło). */ onClose: (value: string | null) => void;
  closable?: boolean; sheet?: boolean | 'fit'; size?: 'doc'; className?: string; testId?: string;
}

/**
 * Okno modalne (.overlay > .modal.uni-modal). Escape i klik w tło (rozpoczęty na tle) zamykają najwyższe okno jak X;
 * okno bez X (closable=false) zostaje. Fokus wchodzi do okna, krąży w nim i wraca do przycisku, który je otworzył.
 * sheet: na telefonie i w wąskim oknie arkusz od dołu (style: :root[data-sheet] .modal--sheet.sheet-active).
 */
export function Modal({open, title, text, children, actions = [], onClose, closable = true, sheet = false, size, className = '', testId}: Props) {
  const {t} = useI18n();
  const [shown, setShown] = useState(open);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const pressed = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  const [topFit, setTopFit] = useState('is-inline');
  const sheetMode = !!sheet && typeof document !== 'undefined' && document.documentElement.hasAttribute('data-sheet');

  useEffect(() => {
    if (open) { setShown(true); setClosing(false); setError(''); return; }
    if (!shown) return;
    setClosing(true);
    const timer = setTimeout(() => { setShown(false); setClosing(false); }, CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, shown]);

  useEffect(() => {
    if (!shown) return;
    opener.current = document.activeElement as HTMLElement | null;
    stack.push(id);
    if (sheetMode) document.body.classList.add('sheet-open');
    const first = overlay.current?.querySelector<HTMLElement>('[data-autofocus]') ?? overlay.current?.querySelector<HTMLElement>('.uni-body ' + FOCUSABLE)
      ?? overlay.current?.querySelector<HTMLElement>('.uni-foot .btn.gold') ?? overlay.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => {
      stack.splice(stack.indexOf(id), 1);
      if (sheetMode && !document.querySelector('.modal--sheet.sheet-active')) document.body.classList.remove('sheet-open');
      if (opener.current?.isConnected) opener.current.focus();
    };
  }, [shown, id, sheetMode]);

  const dismiss = useCallback(() => { if (closable && !busy) onClose(null); }, [closable, busy, onClose]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (stack.at(-1) !== id) return;
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); dismiss(); }
      if (e.key === 'Tab' && overlay.current) {
        const items = [...overlay.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
        if (!items.length) return;
        const [first, last] = [items[0]!, items.at(-1)!];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, id, dismiss]);

  const act = async (a: ModalAction) => {
    if (busy) return;
    if (!a.run) return onClose(a.value);
    setBusy(true); setError('');
    try {
      const res = await a.run();
      if (typeof res === 'string' && res) setError(res);
      else if (res !== false) onClose(a.value);
    } catch (err) { setError(String((err as Error)?.message ?? err)); }
    finally { setBusy(false); }
  };

  // Górny pasek arkusza: kolejne próby jak fitTopBar z archiwum, aż tytuł się
  // nie łamie, a przyciski mieszczą w jednym wierszu.
  useLayoutEffect(() => {
    const el = top.current;
    if (!sheetMode || !el) return;
    const fit = () => {
      const title = el.querySelector<HTMLElement>('.mTitle');
      const row = el.querySelector<HTMLElement>('.sheet-modal-actions > .uni-foot');
      const rowFits = () => {
        if (!row) return true;
        const items = [...row.children].filter((c): c is HTMLElement => (c as HTMLElement).offsetWidth > 0);
        const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
        return items.reduce((sum, c) => sum + c.getBoundingClientRect().width, 0) + gap * Math.max(0, items.length - 1) <= row.clientWidth + 1;
      };
      el.className = 'sheet-modal-top is-oneline';
      const titleH = title?.offsetHeight ?? 0;
      for (const step of SHEET_TOP_STEPS) {
        el.className = 'sheet-modal-top ' + step;
        const inline = step.startsWith('is-inline');
        const ok = inline ? (!title || (title.offsetHeight <= titleH + 1 && title.scrollWidth <= title.clientWidth + 1)) && rowFits() : rowFits();
        if (ok) { setTopFit(step); return; }
      }
      setTopFit('is-oneline is-compact');
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [shown, sheetMode, title, text, actions.length, error]);

  const foot = actions.length > 0 ? (
    <div className="importRow uni-foot modal-actions fit-row">
      <div className="importMsg" data-kind={error ? 'error' : undefined} hidden={!error} role={error ? 'alert' : undefined}>{error}</div>
      {actions.map(a => (
        <button key={a.value} type="button" className={'btn sm' + (a.kind ? ' ' + a.kind : '')} disabled={a.disabled || busy}
          data-value={a.value} onClick={() => void act(a)}>{a.icon && <Icon name={a.icon} />}<span>{a.label}</span></button>
      ))}
    </div>
  ) : null;

  if (!shown) return null;
  const cls = ['overlay', 'uni-overlay', sheet ? 'modal--sheet' : '', sheetMode ? 'sheet-active' : '', sheet === 'fit' ? 'sheet-fit' : '',
    closing ? (sheetMode ? 'sheet-closing' : 'is-closing') : ''].filter(Boolean).join(' ');
  return createPortal(
    <div ref={overlay} className={cls} data-testid={testId}
      onPointerDown={e => { pressed.current = e.target === e.currentTarget; }}
      onClick={e => { if (e.target === e.currentTarget && pressed.current) dismiss(); pressed.current = false; }}>
      <div className={'modal uni-modal' + (size ? ' modal--' + size : '') + (className ? ' ' + className : '')} role="dialog" aria-modal="true" aria-labelledby={id + 't'} aria-describedby={text ? id + 's' : undefined}>
        {sheetMode && <div className="sheet-handle" aria-hidden="true" onClick={dismiss} />}
        {sheetMode ? (
          <>
            {/* Arkusz jak w archiwum: tytuł i przyciski w górnym pasku (w jednym
                wierszu, gdy się mieszczą), treść przewija się pod nim. */}
            <div ref={top} className={'sheet-modal-top ' + topFit}>
              <div className="sheet-modal-head">
                <div className="mTitle" id={id + 't'}>{title}</div>
                {text && <div className="mSub" id={id + 's'}>{text}</div>}
              </div>
              {foot && <div className="sheet-modal-actions">{foot}</div>}
            </div>
            <div className="sheet-modal-body">{children && <div className="uni-body">{children}</div>}</div>
          </>
        ) : (
          <>
            <div className="uni-head">
              <div className="mTitle" id={id + 't'}>{title}</div>
              {closable && <button type="button" className="btn sm" aria-label={t('ui.close')} onClick={dismiss} disabled={busy}><Icon name="close" /></button>}
            </div>
            {text && <div className="mSub" id={id + 's'}>{text}</div>}
            {children && <div className="uni-body">{children}</div>}
            {foot}
          </>
        )}
      </div>
    </div>, document.body);
}

const SHEET_TOP_STEPS = ['is-inline', 'is-inline is-compact', 'is-oneline', 'is-oneline is-compact'];

interface DialogRequest {kind: 'confirm' | 'alert'; title?: string; text?: string; ok?: string; cancel?: string; danger?: boolean; resolve: (v: boolean) => void}
interface Dialogs {confirm: (o?: Partial<Omit<DialogRequest, 'kind' | 'resolve'>>) => Promise<boolean>; alert: (o?: Partial<Omit<DialogRequest, 'kind' | 'resolve'>>) => Promise<void>}
const DialogCtx = createContext<Dialogs | null>(null);

/** Okna „potwierdź” i „informacja” wywoływane z kodu: await confirm({...}) daje true albo false. */
export function DialogProvider({children}: {children: ReactNode}) {
  const {t} = useI18n();
  const [req, setReq] = useState<DialogRequest | null>(null);
  const [open, setOpen] = useState(false);
  const api = useRef<Dialogs>({
    confirm: o => new Promise<boolean>(resolve => { setReq({kind: 'confirm', ...o, resolve}); setOpen(true); }),
    alert: o => new Promise<void>(resolve => { setReq({kind: 'alert', ...o, resolve: () => resolve()}); setOpen(true); }),
  });
  const finish = (value: string | null) => { setOpen(false); req?.resolve(value === 'ok'); };
  return (
    <DialogCtx.Provider value={api.current}>
      {children}
      {req && (
        <Modal open={open} onClose={finish} testId="dialog"
          title={req.title ?? t(req.kind === 'confirm' ? 'ui.confirm.title' : 'ui.alert.title')}
          text={req.text ?? (req.kind === 'confirm' ? t('ui.confirm.text') : undefined)}
          actions={req.kind === 'confirm'
            ? [{value: 'cancel', label: req.cancel ?? t('ui.no'), icon: 'close'}, {value: 'ok', label: req.ok ?? t('ui.yes'), icon: 'check', kind: req.danger ? 'danger' : 'gold'}]
            : [{value: 'ok', label: req.ok ?? t('ui.ok'), icon: 'check', kind: 'gold'}]} />
      )}
    </DialogCtx.Provider>
  );
}

export function useDialogs(): Dialogs {
  const ctx = useContext(DialogCtx);
  if (!ctx) throw new Error('useDialogs poza DialogProvider');
  return ctx;
}
