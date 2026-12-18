import {useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode} from 'react';
import {Icon} from './icon';
import {useI18n} from './i18n';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: string; kind?: 'gold' | 'danger' | 'plain'; size?: 'sm' | 'xs'; busy?: boolean;
}
/** Przycisk (.btn): ikona, wariant, rozmiar; busy blokuje i ustawia aria-busy (ikony mają animację zapisu). */
export function Button({icon, kind, size, busy = false, className = '', children, disabled, type = 'button', ...rest}: ButtonProps) {
  const cls = [kind === 'plain' ? 'btn-plain' : 'btn', kind && kind !== 'plain' ? kind : '', size ?? '', busy ? 'is-busy' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {icon && <Icon name={icon} animated />}{children !== undefined && children !== null && <span>{children}</span>}
    </button>
  );
}

/** Pole formularza (.field): etykieta, kontrolka, podpowiedź i błąd powiązane przez aria. */
export function Field({label, hint, error, children}: {label: string; hint?: string; error?: string; children: (ids: {id: string; describedBy?: string; invalid: boolean}) => ReactNode}) {
  const id = useId();
  const describedBy = [hint ? id + 'h' : '', error ? id + 'e' : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {children({id, describedBy, invalid: !!error})}
      {hint && <p className="hint" id={id + 'h'}>{hint}</p>}
      {error && <p className="field-error" id={id + 'e'} role="alert">{error}</p>}
    </div>
  );
}

/** Pole szukania (.searchBox): lupa, tekst, X czyści i wraca do pola; Escape czyści. */
export function SearchField({value, onChange, placeholder, className = '', testId}: {value: string; onChange: (v: string) => void; placeholder?: string; className?: string; testId?: string}) {
  const {t} = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const clear = () => { onChange(''); input.current?.focus(); };
  return (
    <div className={'searchBox searchBox--field ' + className} data-testid={testId}>
      <Icon name="search" />
      <input ref={input} className="searchText" type="search" value={value} placeholder={placeholder ?? t('ui.search')} aria-label={placeholder ?? t('ui.search')}
        onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); clear(); } }} />
      {value && <button type="button" className="btn-plain" aria-label={t('ui.search.clear')} onClick={clear}><Icon name="close" /></button>}
    </div>
  );
}

/** Wybór z etykietą (label.choice): pole wyboru albo opcja z opisem pod spodem. */
export function Checkbox({checked, onChange, label, hint, disabled, indeterminate = false}: {checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean; indeterminate?: boolean}) {
  return (
    <label className="choice">
      <input type="checkbox" checked={checked} disabled={disabled} ref={el => { if (el) el.indeterminate = indeterminate; }} onChange={e => onChange(e.target.checked)} />
      <span className="choice-text"><span>{label}</span>{hint && <span className="hint">{hint}</span>}</span>
    </label>
  );
}

export interface ToggleOption {value: string; label: string; icon?: string; title?: string}
/**
 * Przełącznik kilku stanów (.toggle-group): wszystkie wartości widoczne, wybrana wyróżniona.
 * onChange może zwrócić false (lub rzucić), wtedy wybór się cofa; na czas zapisu grupa jest zablokowana.
 * onPick: kliknięcie dowolnej opcji, także już wybranej (np. wysunięcie zasłonki z tą zawartością).
 */
export function ToggleGroup({value, options, onChange, onPick, label, size, testId}: {value: string; options: ToggleOption[]; onChange: (v: string) => boolean | void | Promise<boolean | void>; onPick?: (v: string) => void; label?: string; size?: 'sm'; testId?: string}) {
  const name = useId();
  const [pending, setPending] = useState(false);
  const choose = async (next: string) => {
    if (next === value || pending) return;
    setPending(true);
    try { await onChange(next); } finally { setPending(false); }
  };
  return (
    <div className={'toggle-group' + (size ? ' toggle-group--' + size : '')} role="radiogroup" aria-label={label} data-value={value} data-testid={testId}>
      {options.map(o => (
        <label key={o.value} className="toggle-item" title={o.title} onClick={onPick && (() => onPick(o.value))}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} disabled={pending} aria-label={o.title}
            onChange={e => { if (e.target.checked) void choose(o.value); }} />
          <span className="toggle-slider">{o.icon && <Icon name={o.icon} />}<span className="toggle-label">{o.label}</span></span>
        </label>
      ))}
    </div>
  );
}

export interface TabItem {id: string; label: string; icon?: string; disabled?: boolean}
/**
 * Zakładki (.tabs-strip > .tab-slot > .tab-label): role tab, fokus tylko na aktywnej, strzałki/Home/End wybierają.
 * Z param zakładka żyje w adresie (?param=id, replaceState): domyślna bez parametru, nieznana daje domyślną.
 */
export function Tabs({items, value, onChange, param, label, testId}: {items: TabItem[]; value: string; onChange: (id: string) => void; param?: string; label?: string; testId?: string}) {
  const select = (id: string) => {
    onChange(id);
    if (param) {
      const url = new URL(window.location.href);
      if (id === items[0]?.id) url.searchParams.delete(param); else url.searchParams.set(param, id);
      history.replaceState(history.state, '', url);
    }
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const live = items.filter(i => !i.disabled);
    const i = live.findIndex(x => x.id === value);
    const next = ({ArrowLeft: i ? i - 1 : live.length - 1, ArrowRight: i === live.length - 1 ? 0 : i + 1, Home: 0, End: live.length - 1} as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const target = live[next]!;
    select(target.id);
    (e.currentTarget.querySelector(`[data-tab="${target.id}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div className="tabs-strip" role="tablist" aria-label={label} onKeyDown={onKey} data-testid={testId}>
      {items.map(it => (
        <div key={it.id} className={'tab-slot' + (it.id === value ? ' active' : '')}>
          <button type="button" className={'tab-label' + (it.id === value ? ' active' : '')} role="tab" data-tab={it.id} aria-selected={it.id === value}
            tabIndex={it.id === value ? 0 : -1} disabled={it.disabled} onClick={() => select(it.id)}>{it.icon && <Icon name={it.icon} />}<span>{it.label}</span></button>
        </div>
      ))}
    </div>
  );
}

/**
 * Karta z wypustkami (.tabs-card > .tabs-strip + .card): aktywna wypustka łączy
 * się z kartą wklęsłymi narożnikami. Dzieci to treść aktywnej zakładki.
 */
export function TabsCard({children, className, ...tabs}: Parameters<typeof Tabs>[0] & {children: ReactNode; className?: string}) {
  return (
    <div className="tabs-card">
      <Tabs {...tabs} />
      <div className={'card' + (className ? ' ' + className : '')} role="tabpanel" aria-label={tabs.items.find(i => i.id === tabs.value)?.label}>{children}</div>
    </div>
  );
}

/** Zakładka z adresu: tylko z listy dozwolonych, inaczej domyślna. */
export function tabFromUrl(param: string, allowed: string[], fallback: string, search = window.location.search): string {
  const v = new URLSearchParams(search).get(param);
  return v && allowed.includes(v) ? v : fallback;
}

/** Pusty stan listy (.empty-state); inline: sam tekst bez ramki (np. w kolumnie listy). */
export function EmptyState({children, tile = false, inline = false}: {children?: ReactNode; tile?: boolean; inline?: boolean}) {
  const {t} = useI18n();
  return <div className={'empty-state' + (tile ? ' empty-state--tile' : '') + (inline ? ' empty-state--inline' : '')}>{children ?? t('ui.empty')}</div>;
}
