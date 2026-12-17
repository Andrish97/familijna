// Logi funkcji poczty (mail_function_logs, 30 dni): filtr poziomu i doczytywanie starszych wpisów jak w dawnym panelu.
// Adresy są skrócone już w bazie (an***@domena), treści maili nie ma.
import {useCallback, useEffect, useState} from 'react';
import {Button, EmptyState, ToggleGroup, useI18n, useToast} from '@verseon/shared-ui';
import {type LogRow, errorKey, get} from './api';
import {fmtDate} from './Mailbox';

const PAGE = 50;
const LEVEL: Record<string, string> = {info: 'tag--info', warn: 'tag--warn', error: 'tag--bad'};

export function Logs() {
  const {t, lang} = useI18n();
  const toast = useToast();
  const [level, setLevel] = useState('all');
  const [rows, setRows] = useState<LogRow[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (before?: number) => {
    setBusy(true);
    try {
      const r = await get<{rows: LogRow[]; more: boolean}>('/mail/logs', {level: level === 'all' ? null : level, before, limit: PAGE});
      setRows(prev => before ? [...prev, ...r.rows] : r.rows);
      setMore(r.more);
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setBusy(false); }
  }, [level, toast]);
  useEffect(() => { void load(); }, [load]);
  return (
    <section className="admin-logs" data-testid="logs">
      <div className="admin-section-head admin-logs-head">
        <h2>{t('admin.logs.title')}</h2>
        <ToggleGroup size="sm" value={level} onChange={setLevel} label={t('admin.level')} testId="log-level"
          options={[{value: 'all', label: t('admin.status.all')}, ...(['info', 'warn', 'error'] as const).map(v => ({value: v, label: t(`admin.level.${v}`)}))]} />
        <Button icon="refresh" size="sm" busy={busy} onClick={() => void load()}>{t('admin.refresh')}</Button>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table admin-table--logs">
          <thead><tr>{(['col.time', 'level', 'col.event', 'cd.kind', 'col.address', 'col.provider', 'col.details'] as const).map(k => <th key={k}>{t(`admin.${k}`)}</th>)}</tr></thead>
          <tbody>
            {rows.map(l => (
              <tr key={l.id} data-testid="log-row" data-level={l.level}>
                <td className="nowrap">{fmtDate(l.created_at, lang)}</td>
                <td><span className={'tag ' + (LEVEL[l.level] || 'tag--muted')}>{l.level}</span></td>
                <td>{l.event}<div className="hint">{l.function_name}</div></td>
                <td>{l.action_key || '—'}</td>
                <td>{l.recipient || '—'}</td>
                <td>{l.provider || '—'}</td>
                <td className="admin-log-error">{l.error || l.status || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!busy && !rows.length && <EmptyState>{t('admin.noLogs')}</EmptyState>}
      {more && <div className="mail-list-more"><Button size="sm" busy={busy} onClick={() => void load(rows[rows.length - 1]?.id)} data-testid="logs-more">{t('admin.older')}</Button></div>}
    </section>
  );
}
