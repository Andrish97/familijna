import {useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react';
import {Icon} from './icon';
import {placeUnder, placementStyle, type Placement} from './position';

export interface SelectOption {value: string; label: string; icon?: string; dirty?: boolean; disabled?: boolean}
interface Props {
  value: string; options: SelectOption[]; onChange: (value: string) => void;
  label?: string; placeholder?: string; disabled?: boolean; className?: string;
  /** Szersza lista niż przycisk (filtr, sortowanie). */ minMenuWidth?: number; testId?: string;
  /** Przycisk z samą ikoną wybranej opcji (nazwa w podpowiedzi i dla czytnika), bez strzałki. */ iconOnly?: boolean;
}

/**
 * Własna lista rozwijana (.ui-select): przycisk z wybraną wartością i menu position: fixed pod polem
 * (nad nim, gdy brak miejsca). Klawiatura: strzałki, Home, End, Enter/Spacja, Escape, pierwsza litera.
 * Przewinięcie strony zamyka menu (zostałoby w starym miejscu), przewijanie samego menu nie.
 */
export function Select({value, options, onChange, label, placeholder = '—', disabled = false, className = '', minMenuWidth, testId, iconOnly = false}: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<Placement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const current = options.find(o => o.value === value);
  const wide = minMenuWidth ?? (/\blist-(filter|sort)\b/.test(className) ? 220 : 0);

  const close = useCallback((focus = false) => { setOpen(false); setPlace(null); if (focus) btn.current?.focus(); }, []);
  const position = useCallback(() => {
    if (btn.current) setPlace(placeUnder(btn.current.getBoundingClientRect(), {w: innerWidth, h: innerHeight}, {minWidth: wide}));
  }, [wide]);
  useLayoutEffect(() => { if (open) position(); }, [open, position]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !menu.current?.contains(t)) close();
    };
    const onScroll = (e: Event) => { if (e.target !== menu.current && !menu.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', position);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', position);
    };
  }, [open, close, position]);
  // Przewija tylko samo menu: scrollIntoView ruszał też stronę, a przewinięcie strony zamyka listę.
  useEffect(() => {
    const box = menu.current;
    const item = open && active >= 0 ? box?.querySelectorAll<HTMLElement>('.menu-item')[active] : undefined;
    if (!box || !item) return;
    if (item.offsetTop < box.scrollTop) box.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = item.offsetTop + item.offsetHeight - box.clientHeight;
  }, [open, active]);

  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter(i => i >= 0);
  const openAt = (index: number) => { if (disabled) return; setActive(index); setOpen(true); };
  const choose = (o: SelectOption) => { if (o.disabled) return; close(true); if (o.value !== value) onChange(o.value); };
  const step = (dir: 1 | -1) => {
    const pos = enabled.indexOf(active);
    setActive(enabled[pos < 0 ? (dir > 0 ? 0 : enabled.length - 1) : (pos + dir + enabled.length) % enabled.length] ?? -1);
  };
  const onKey = (e: KeyboardEvent) => {
    const selected = options.findIndex(o => o.value === value);
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openAt(selected >= 0 ? selected : enabled[0] ?? -1); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(enabled[0] ?? -1); }
    else if (e.key === 'End') { e.preventDefault(); setActive(enabled.at(-1) ?? -1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const o = options[active]; if (o) choose(o); }
    else if (e.key === 'Tab') close();
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const hit = enabled.find(i => i > active && options[i]!.label.toLowerCase().startsWith(k)) ?? enabled.find(i => options[i]!.label.toLowerCase().startsWith(k));
      if (hit !== undefined) setActive(hit);
    }
  };

  return (
    <div ref={root} className={['ui-select', iconOnly ? 'ui-select--icon' : '', className, open ? 'open' : '', disabled ? 'is-disabled' : ''].filter(Boolean).join(' ')} data-testid={testId}>
      <button ref={btn} type="button" className="btn ui-select-btn" disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={id} aria-label={iconOnly && current ? `${label ? label + ': ' : ''}${current.label}` : label} title={current?.label} onClick={() => (open ? close() : openAt(options.indexOf(current!)))} onKeyDown={onKey}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}>
        {iconOnly && current?.icon ? <Icon name={current.icon} /> : <>
          <span className="ui-select-label">{current?.icon && <Icon name={current.icon} />}{current ? current.label : placeholder}</span>
          <span className="ui-select-caret"><Icon name="caret-down" animated /></span>
        </>}
      </button>
      {open && (
        <div ref={menu} id={id} className="ui-select-menu" role="listbox" aria-label={label} style={placementStyle(place)}>
          {options.map((o, i) => (
            <button key={o.value} id={`${id}-${i}`} type="button" role="option" tabIndex={-1} title={o.label}
              className={['menu-item', i === active ? 'is-active' : '', o.dirty ? 'has-unsaved-changes' : ''].filter(Boolean).join(' ')}
              aria-selected={o.value === value} disabled={o.disabled} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
              {o.icon && <Icon name={o.icon} />}<span className="menu-item-label">{o.label}</span>
              {o.dirty && <span className="ui-select-dirty-dot" aria-hidden="true">•</span>}
            </button>
          ))}
        </div>)}
    </div>
  );
}
