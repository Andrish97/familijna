import {useState} from 'react';
import {SAMPLE_OUTPUTS} from '@verseon/core';
import {Brand, Button, Checkbox, Drawer, EmptyState, Field, Menu, Modal, OutputCard, SearchField, Select, TabsCard, ToggleGroup, WindowGuard, useDialogs, useI18n, useToast} from '@verseon/shared-ui';

/** Galeria komponentów (#/ui): podgląd na żywo, sceny zrzutów i testy e2e działania. */
export function Gallery() {
  const {t} = useI18n();
  const dialogs = useDialogs();
  const toast = useToast();
  const [kind, setKind] = useState('songs');
  const [view, setView] = useState('list');
  const [tab, setTab] = useState('buttons');
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [check, setCheck] = useState(true);
  const [modal, setModal] = useState<null | 'plain' | 'sheet'>(null);
  const [drawer, setDrawer] = useState(false);
  const [guard, setGuard] = useState(false);
  const [result, setResult] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState<'' | 'busy' | 'saved'>('');
  const [copying, setCopying] = useState(false);
  const save = () => { setSaving('busy'); setTimeout(() => setSaving('saved'), 700); setTimeout(() => setSaving(''), 2200); };
  const copy = () => { setCopying(true); setTimeout(() => setCopying(false), 500); };
  const options = [{value: 'songs', label: t('gallery.option1')}, {value: 'verses', label: t('gallery.option2')}, {value: 'notices', label: t('gallery.option3'), dirty: true}];
  const items = options.filter(o => o.label.toLowerCase().includes(query.toLowerCase()));

  if (guard) return <WindowGuard rule={{minWidth: 100000}} onBack={() => setGuard(false)}><div /></WindowGuard>;
  return (
    <main className="wrap app-main gallery" data-testid="gallery">
      <h1 className="app-title">{t('gallery.title')}</h1>
      <TabsCard label={t('gallery.title')} value={tab} onChange={setTab} testId="gallery-tabs" className="gallery-card"
        items={[{id: 'buttons', label: t('gallery.buttons')}, {id: 'fields', label: t('gallery.fields')}, {id: 'choices', label: t('gallery.choices')}, {id: 'windows', label: t('gallery.windows')}, {id: 'outputs', label: t('gallery.outputs')}]}>

      <section className="gallery-panel" hidden={tab !== 'buttons'} data-testid="gallery-buttons">
        <div className="btn-group">
          <Button icon="save" kind="gold">{t('gallery.save')}</Button>
          <Button icon="pencil">{t('gallery.edit')}</Button>
          <Button icon="trash" kind="danger">{t('gallery.delete')}</Button>
          <Button icon="copy" size="sm" title={t('gallery.copy')} />
          <Button icon="save" busy>{t('ui.busy')}</Button>
          <Button disabled>{t('gallery.save')}</Button>
          <Menu label={t('ui.menu')} testId="gallery-menu" onSelect={id => setResult(id)}
            items={[{id: 'edit', label: t('gallery.edit'), icon: 'pencil'}, {id: 'copy', label: t('gallery.copy'), icon: 'copy'}, {id: 'delete', label: t('gallery.delete'), icon: 'trash', danger: true}]} />
        </div>
        <div className="gallery-row" data-testid="gallery-anim" aria-label={t('gallery.anim.title')}>
          <Button icon="hamburger" size="sm" title={t('gallery.anim.menu')} aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)} />
          <Button icon="eye" size="sm" title={t('gallery.anim.password')} aria-pressed={shown} onClick={() => setShown(v => !v)} />
          <Button icon="save" kind="gold" busy={saving === 'busy'} data-icon-state={saving === 'saved' ? 'saved' : undefined} onClick={save} data-testid="anim-save">{t('gallery.save')}</Button>
          <Button icon="copy" busy={copying} onClick={copy}>{t('gallery.copy')}</Button>
          <Button icon="coffee" kind="plain">{t('gallery.anim.coffee')}</Button>
        </div>
        <p className="gallery-marks" data-testid="gallery-marks">
          <Brand /> <span className="badge">3</span> <span className="badge">12</span> <span className="badge badge--muted">128</span>
          {' '}<span className="tag">Tag</span> <span className="tag tag--gold">Wersety</span> <span className="tag tag--ok tag--upper">ok</span>
        </p>
      </section>

      <section className="gallery-panel" hidden={tab !== 'fields'} data-testid="gallery-fields">
        <Field label={t('gallery.name')} hint={t('gallery.name.hint')} error={name ? undefined : t('gallery.name.error')}>
          {({id, describedBy, invalid}) => <input id={id} className="inp" value={name} aria-describedby={describedBy} aria-invalid={invalid} onChange={e => setName(e.target.value)} />}
        </Field>
        <SearchField value={query} onChange={setQuery} testId="gallery-search" />
        {items.length ? <ul className="display-list" data-testid="gallery-results">{items.map(i => <li key={i.value}>{i.label}</li>)}</ul> : <EmptyState />}
      </section>

      <section className="gallery-panel" hidden={tab !== 'choices'} data-testid="gallery-choices">
        <Select label={t('gallery.choices')} value={kind} onChange={setKind} options={options} testId="gallery-select" />
        <ToggleGroup label={t('gallery.choices')} value={view} onChange={setView} testId="gallery-toggle"
          options={[{value: 'list', label: t('gallery.option1'), icon: 'folder'}, {value: 'grid', label: t('gallery.option2'), icon: 'categories'}]} />
        <Checkbox checked={check} onChange={setCheck} label={t('gallery.checkbox')} hint={t('gallery.checkboxHint')} />
      </section>

      <section className="gallery-panel" hidden={tab !== 'windows'} data-testid="gallery-windows">
        <div className="gallery-row">
          <Button onClick={() => setModal('plain')} data-testid="open-modal">{t('gallery.openModal')}</Button>
          <Button onClick={() => setModal('sheet')} data-testid="open-sheet">{t('gallery.openSheet')}</Button>
          <Button onClick={async () => setResult(String(await dialogs.confirm({danger: true})))} data-testid="open-confirm">{t('gallery.confirm')}</Button>
          <Button onClick={() => toast(t('gallery.toastText'))} data-testid="open-toast">{t('gallery.toast')}</Button>
          <Button onClick={() => toast(t('gallery.toastError'), 'error')} data-testid="open-toast-error">{t('gallery.toastError')}</Button>
          <Button onClick={() => setDrawer(true)} data-testid="open-drawer">{t('gallery.drawer')}</Button>
          <Button onClick={() => setGuard(true)} data-testid="open-guard">{t('gallery.guard')}</Button>
        </div>
      </section>
      <section className="gallery-panel" hidden={tab !== 'outputs'} data-testid="gallery-outputs">
        {/* Karta wyjścia (ADR-016) we wszystkich stanach, na danych testowych; w kolumnie aplikacji ta sama karta. */}
        <div className="output-list gallery-outputs">{SAMPLE_OUTPUTS.map(o => <OutputCard key={o.id} output={o.transports.length ? o : {...o, state: 'disconnected'}} />)}</div>
      </section>
      </TabsCard>
      <p className="hint" data-testid="gallery-result">{result}</p>

      <Modal open={modal === 'plain'} title={t('gallery.openModal')} text={t('ui.confirm.text')} onClose={v => { setModal(null); setResult(String(v)); }} testId="gallery-modal"
        actions={[{value: 'cancel', label: t('ui.cancel'), icon: 'close'}, {value: 'ok', label: t('gallery.save'), icon: 'check', kind: 'gold'}]} />
      <Modal open={modal === 'sheet'} sheet="fit" title={t('gallery.openSheet')} onClose={v => { setModal(null); setResult(String(v)); }} testId="gallery-sheet"
        actions={[{value: 'cancel', label: t('ui.cancel'), icon: 'close'}, {value: 'ok', label: t('gallery.save'), icon: 'check', kind: 'gold', run: () => (name.trim() ? true : t('gallery.name.error'))}]}>
        <Field label={t('gallery.name')}>{({id}) => <input id={id} className="inp" value={name} onChange={e => setName(e.target.value)} data-autofocus />}</Field>
      </Modal>
      <Drawer open={drawer} onClose={() => setDrawer(false)} label={t('gallery.drawer')}>
        <div className="choice-list"><Button icon="close" onClick={() => setDrawer(false)}>{t('ui.close')}</Button></div>
      </Drawer>
    </main>
  );
}
