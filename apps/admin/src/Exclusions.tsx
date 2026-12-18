// Wykluczenia jak w poprzednim projekcie (exclusions.js): adresy i konta testów nie pokazują się w skrzynce, zgłoszeniach
// ani licznikach (konta także w przyszłych statystykach). Wzorce automatyczne (testy stagingu) zostają, własne dodaje się i usuwa tutaj.
// W skrzynce „Pokaż wykluczone” pokazuje je mimo to.
import {useCallback, useEffect, useState} from 'react';
import {Button, EmptyState, Field, Icon, useI18n, useToast} from '@verseon/shared-ui';
import {type Exclusion, errorKey, get, post} from './api';

export function ExclusionsTab() {
  const {t} = useI18n();
  const toast = useToast();
  const [rows, setRows] = useState<Exclusion[] | null>(null);
  const [pattern, setPattern] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => get<{rows: Exclusion[]}>('/exclusions').then(r => setRows(r.rows), e => toast(t(errorKey(e)), 'error')), [toast]);
  useEffect(() => { void load(); }, [load]);
  const add = async () => {
    const p = pattern.trim().toLowerCase();
    if (!p) return;
    setBusy('add');
    try {
      await post('/exclusions', {pattern: p, note: note.trim()});
      toast(t('admin.excl.added', {pattern: p}));
      setPattern(''); setNote('');
      await load();
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setBusy(''); }
  };
  const remove = async (p: string) => {
    setBusy(p);
    try { await post('/exclusions/remove', {pattern: p}); await load(); } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setBusy(''); }
  };
  if (!rows) return <EmptyState>{t('admin.loading')}</EmptyState>;
  return (
    <div className="admin-settings" data-testid="exclusions">
      <section className="card card--inset">
        <div className="admin-section-head">
          <h2>{t('admin.excl.title')}</h2>
          <span className="hint">{t('admin.excl.intro')}</span>
        </div>
        {rows.length ? (
          <table className="admin-table">
            <tbody>
              {rows.map(r => (
                <tr key={r.pattern} data-testid="exclusion-row">
                  <td><span className="admin-excl-pattern" title={t(`admin.excl.kind.${r.kind}`)}><Icon name={r.kind === 'username' ? 'person' : 'envelope'} /><code>{r.pattern}</code></span></td>
                  <td>{r.note}</td>
                  <td className="admin-table-end"><span className="tag tag--muted">{t('admin.excl.count', {n: r.messages})}</span> <span className="tag tag--muted">{t('admin.excl.accounts', {n: r.accounts})}</span></td>
                  <td className="admin-table-end">
                    {r.automatic
                      ? <span className="tag tag--info">{t('admin.excl.auto')}</span>
                      : <Button size="xs" icon="trash" busy={busy === r.pattern} onClick={() => void remove(r.pattern)} data-testid="exclusion-remove">{t('admin.excl.remove')}</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <EmptyState>{t('admin.excl.empty')}</EmptyState>}
        <form className="admin-excl-form" onSubmit={e => { e.preventDefault(); void add(); }}>
          <Field label={t('admin.excl.pattern')}>
            {({id}) => <input id={id} className="inp" value={pattern} maxLength={320} placeholder="test-*@example.org · konto_*" onChange={e => setPattern(e.target.value)} data-testid="exclusion-pattern" />}
          </Field>
          <Field label={t('admin.excl.note')}>
            {({id}) => <input id={id} className="inp" value={note} maxLength={200} onChange={e => setNote(e.target.value)} />}
          </Field>
          <Button type="submit" kind="gold" icon="plus" busy={busy === 'add'} disabled={!pattern.trim()} data-testid="exclusion-add">{t('admin.excl.add')}</Button>
        </form>
      </section>
    </div>
  );
}
