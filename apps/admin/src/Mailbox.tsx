// Skrzynka wsparcia jak w dawnym panelu (mailbox.js): foldery, lista, rozmowa, zgłoszenia z numerem i statusem, odpowiedź.
// Odpowiedź wychodzi od razu przez funkcję serwera (bez kolejki), z Reply-To contact@ i numerem zgłoszenia w temacie.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {Button, EmptyState, Icon, Modal, SearchField, Select, ToggleGroup, useDialogs, useToast} from '@verseon/shared-ui';
import {type AttachmentInfo, type Counts, type Folder, type Message, type MessageRow, type Report, type ReportRow, type ThreadMessage,
  errorText, get, post} from './api';
import {Attachments, MailBody} from './MailView';
import {Compose, type ComposeDefaults} from './Compose';

type View = 'inbox' | 'unread' | 'sent' | 'reports' | 'trash';
type Pane = {kind: 'none'} | {kind: 'message'; id: string} | {kind: 'report'; id: string} | {kind: 'compose'; defaults: ComposeDefaults};

const PAGE = 50;
const FOLDERS: {id: View; label: string; icon: string}[] = [
  {id: 'inbox', label: 'Odebrane', icon: 'envelope-in'},
  {id: 'unread', label: 'Nieprzeczytane', icon: 'envelope'},
  {id: 'sent', label: 'Wysłane', icon: 'envelope-out'},
  {id: 'reports', label: 'Zgłoszenia', icon: 'tag'},
  {id: 'trash', label: 'Kosz', icon: 'trash'},
];
const SOURCE: Record<string, string> = {email: 'E-mail', form: 'Formularz', compose: 'Wiadomość'};

export const fmtDate = (s: string) => new Date(s).toLocaleString('pl-PL', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
const shortDate = (s: string) => {
  const d = new Date(s);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('pl-PL', {hour: '2-digit', minute: '2-digit'})
    : d.toLocaleDateString('pl-PL', {day: '2-digit', month: '2-digit'});
};

function StatusTag({status}: {status: string | null}) {
  if (!status) return null;
  return <span className={'tag ' + (status === 'open' ? 'tag--gold' : 'tag--muted')}>{status === 'open' ? 'otwarte' : 'zamknięte'}</span>;
}

export function Mailbox() {
  const toast = useToast();
  const [view, setView] = useState<View>('inbox');
  const [rows, setRows] = useState<MessageRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [search, setSearch] = useState('');
  const [pane, setPane] = useState<Pane>({kind: 'none'});

  const loadCounts = useCallback(() => get<{counts: Counts}>('/counts').then(r => setCounts(r.counts), () => {}), []);
  const load = useCallback(async (append = false) => {
    setLoading(true);
    try {
      if (view === 'reports') {
        const r = await get<{rows: ReportRow[]}>('/reports', {status, limit: PAGE, offset: append ? reports.length : 0});
        setReports(prev => append ? [...prev, ...r.rows] : r.rows);
        setMore(r.rows.length === PAGE);
      } else {
        const r = await get<{rows: MessageRow[]}>('/messages', {filter: view as Folder, limit: PAGE, offset: append ? rows.length : 0});
        setRows(prev => append ? [...prev, ...r.rows] : r.rows);
        setMore(r.rows.length === PAGE);
      }
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setLoading(false);
    }
  }, [view, status, rows.length, reports.length, toast]);

  useEffect(() => { void load(false); }, [view, status]);
  useEffect(() => { void loadCounts(); }, [loadCounts]);
  const refresh = () => { void load(false); void loadCounts(); };

  const q = search.trim().toLowerCase();
  const shownRows = useMemo(() => !q ? rows : rows.filter(r =>
    [r.from_email, r.to_email, r.subject, r.ticket_number, r.body_preview].some(v => (v || '').toLowerCase().includes(q))), [rows, q]);
  const shownReports = useMemo(() => !q ? reports : reports.filter(r =>
    [r.ticket_number, r.subject, r.author_email].some(v => (v || '').toLowerCase().includes(q))), [reports, q]);

  const badge = (v: View) => v === 'inbox' || v === 'unread' ? counts?.unread : v === 'reports' ? counts?.open_reports : v === 'trash' ? counts?.trash : 0;
  const active = (id: string) => (pane.kind === 'message' || pane.kind === 'report') && pane.id === id;

  return (
    <div className="mail-client" data-pane={pane.kind} data-testid="mailbox">
      <nav className="mail-sidebar" aria-label="Foldery">
        <Button icon="edit-paper" kind="gold" className="mail-compose-btn" onClick={() => setPane({kind: 'compose', defaults: {}})} data-testid="compose">Napisz</Button>
        <div className="mail-folders">
          {FOLDERS.map(f => (
            <button key={f.id} type="button" className={'mail-folder' + (view === f.id ? ' active' : '')} aria-current={view === f.id || undefined}
              onClick={() => { setView(f.id); setPane({kind: 'none'}); }} data-testid={'folder-' + f.id}>
              <Icon name={f.icon} /><span className="mail-folder-name">{f.label}</span>
              {!!badge(f.id) && <span className="badge">{badge(f.id)}</span>}
            </button>
          ))}
        </div>
      </nav>
      <section className="mail-list" aria-label="Lista">
        <div className="mail-list-toolbar">
          <SearchField value={search} onChange={setSearch} placeholder="Szukaj: adres, temat, numer" className="mail-search" testId="mail-search" />
          <Button icon="refresh" size="sm" busy={loading} aria-label="Odśwież" title="Odśwież" onClick={refresh} />
        </div>
        {view === 'reports' && (
          <div className="mail-list-filter">
            <ToggleGroup size="sm" value={status} onChange={v => setStatus(v as typeof status)} label="Stan zgłoszeń" testId="report-status"
              options={[{value: 'all', label: 'Wszystkie'}, {value: 'open', label: 'Otwarte'}, {value: 'closed', label: 'Zamknięte'}]} />
          </div>
        )}
        <div className="mail-list-body" data-testid="mail-list">
          {view === 'reports'
            ? shownReports.map(r => (
              <button key={r.id} type="button" className={'mail-thread-item' + (r.unread ? ' unread' : '') + (active(r.id) ? ' active' : '')}
                onClick={() => setPane({kind: 'report', id: r.id})} data-testid="report-row">
                <span className="mail-ti-row"><span className="mail-ti-from">{r.ticket_number}</span><span className="mail-ti-date">{shortDate(r.last_message_at || r.created_at)}</span></span>
                <span className="mail-ti-subject mail-ti-tags"><StatusTag status={r.status} />
                  {r.author_account_deleted_at && <span className="tag tag--bad">konto usunięte</span>}<span className="mail-ti-text">{r.subject || '—'}</span></span>
                <span className="mail-ti-preview">{r.author_email || '—'} · {r.message_count} wiad.</span>
              </button>
            ))
            : shownRows.map(m => (
              <button key={m.id} type="button" className={'mail-thread-item' + (!m.is_read && m.direction === 'inbound' ? ' unread' : '') + (active(m.id) ? ' active' : '')}
                onClick={() => setPane({kind: 'message', id: m.id})} data-testid="message-row">
                <span className="mail-ti-row">
                  <span className="mail-ti-from">{(m.direction === 'inbound' ? m.from_email : m.to_email) || '—'}</span>
                  <span className="mail-ti-date">{shortDate(m.deleted_at && view === 'trash' ? m.deleted_at : m.created_at)}</span>
                </span>
                <span className="mail-ti-subject mail-ti-tags">
                  {m.ticket_number && <span className="tag tag--gold">{m.ticket_number}</span>}
                  {m.attachments > 0 && <Icon name="paperclip" className="mail-ti-clip" />}
                  <span className="mail-ti-text">{m.subject || '(bez tematu)'}</span>
                </span>
                <span className="mail-ti-preview">{m.body_preview}</span>
              </button>
            ))}
          {!loading && (view === 'reports' ? !shownReports.length : !shownRows.length) && (
            <EmptyState>{view === 'trash' ? 'Kosz jest pusty' : 'Brak wiadomości'}</EmptyState>
          )}
          {view === 'trash' && <p className="mail-list-note">Wiadomości w koszu dłużej niż 30 dni są usuwane automatycznie razem z załącznikami.</p>}
          {more && <div className="mail-list-more"><Button size="sm" busy={loading} onClick={() => void load(true)} data-testid="load-more">Wczytaj więcej</Button></div>}
        </div>
        {view === 'trash' && rows.length > 0 && <TrashFooter onDone={refresh} />}
      </section>
      <section className="mail-conv" aria-label="Rozmowa">
        {pane.kind !== 'none' && <button type="button" className="btn sm mail-back" onClick={() => setPane({kind: 'none'})}><Icon name="arrow-left" /><span>Lista</span></button>}
        {pane.kind === 'none' && <div className="mail-conv-placeholder"><Icon name="envelope" /><span>Wybierz wiadomość albo zgłoszenie</span></div>}
        {pane.kind === 'message' && <MessagePane key={pane.id} id={pane.id} onChanged={refresh}
          onReport={id => setPane({kind: 'report', id})} onCompose={defaults => setPane({kind: 'compose', defaults})} onClosed={() => { setPane({kind: 'none'}); refresh(); }} />}
        {pane.kind === 'report' && <ReportPane key={pane.id} id={pane.id} onChanged={refresh} onCompose={defaults => setPane({kind: 'compose', defaults})} />}
        {pane.kind === 'compose' && <Compose defaults={pane.defaults} onCancel={() => setPane({kind: 'none'})}
          onSent={reportId => { refresh(); setPane(reportId ? {kind: 'report', id: reportId} : {kind: 'none'}); }} />}
      </section>
    </div>
  );
}

function TrashFooter({onDone}: {onDone: () => void}) {
  const {confirm} = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!await confirm({title: 'Opróżnić kosz?', text: 'Wiadomości z kosza i ich załączniki zostaną usunięte na zawsze.', ok: 'Opróżnij', danger: true})) return;
    setBusy(true);
    try {
      const r = await post<{deleted: number}>('/trash/cleanup', {days: 0});
      toast(`Usunięto wiadomości: ${r.deleted}`);
      onDone();
    } catch (e) { toast(errorText(e), 'error'); } finally { setBusy(false); }
  };
  return <div className="mail-trash-footer"><Button icon="trash-forever" size="sm" kind="danger" busy={busy} onClick={run} data-testid="empty-trash">Opróżnij kosz</Button></div>;
}

/** Cytat do odpowiedzi: poprzednia wiadomość z prefiksem „> ”. */
export function quote(m: {from_email: string | null; created_at: string; body: string}): string {
  return `\n\n${fmtDate(m.created_at)}, ${m.from_email || ''}:\n` + m.body.trim().split(/\r?\n/).map(l => '> ' + l).join('\n');
}

function MessagePane({id, onChanged, onReport, onCompose, onClosed}: {id: string; onChanged: () => void; onReport: (id: string) => void;
  onCompose: (d: ComposeDefaults) => void; onClosed: () => void}) {
  const toast = useToast();
  const {confirm} = useDialogs();
  const [msg, setMsg] = useState<Message | null>(null);
  const [atts, setAtts] = useState<AttachmentInfo[]>([]);
  const [assign, setAssign] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await get<{message: Message; attachments: AttachmentInfo[]}>('/messages/detail', {id});
      setMsg(r.message);
      setAtts(r.attachments);
      if (r.message.direction === 'inbound' && !r.message.is_read) { await post('/messages/read', {id}); onChanged(); }
    } catch (e) { toast(errorText(e), 'error'); }
  }, [id, toast, onChanged]);
  useEffect(() => { void load(); }, [id]);
  if (!msg) return <div className="mail-conv-placeholder"><span>Wczytywanie…</span></div>;
  const inbound = msg.direction === 'inbound';
  const act = async (path: string, body: object, done: string, close = false) => {
    try { await post(path, body); toast(done); if (close) onClosed(); else { onChanged(); void load(); } }
    catch (e) { toast(errorText(e), 'error'); }
  };
  const reply = () => onCompose({to: msg.from_email || '', subject: msg.subject.startsWith('Re:') ? msg.subject : 'Re: ' + msg.subject,
    reportId: msg.report_id, ticket: msg.ticket_number, body: quote(msg)});
  return (
    <div className="mail-conv-inner" data-testid="message-pane">
      <div className="mail-conv-header">
        <div className="mail-conv-subject">{msg.subject || '(bez tematu)'}</div>
        <div className="mail-conv-meta">
          {inbound ? 'Od' : 'Do'}: {(inbound ? msg.from_email : msg.to_email) || '—'} · {fmtDate(msg.created_at)} · {SOURCE[msg.source] || msg.source}
          {msg.provider && <> · {msg.provider}</>}
          {msg.ticket_number && <button type="button" className="tag tag--gold mail-ticket" onClick={() => onReport(msg.report_id!)} title="Przejdź do zgłoszenia">{msg.ticket_number}</button>}
          <StatusTag status={msg.report_status} />
        </div>
        <div className="mail-conv-actions">
          {inbound && !msg.deleted_at && <Button icon="reply" size="sm" kind="gold" onClick={reply} data-testid="reply">Odpowiedz</Button>}
          {inbound && !msg.deleted_at && <Button icon="envelope" size="sm" onClick={() => act('/messages/read', {id, read: false}, 'Oznaczono jako nieprzeczytane', true)}>Nieprzeczytane</Button>}
          {!msg.deleted_at && <Button icon="tag" size="sm" onClick={() => setAssign(true)} data-testid="assign">{msg.report_id ? 'Zmień zgłoszenie' : 'Przypisz do zgłoszenia'}</Button>}
          {!msg.deleted_at && msg.report_id && <Button icon="cancel" size="sm" onClick={() => act('/messages/assign', {message_id: id, report_id: null}, 'Odpięto od zgłoszenia')}>Odepnij</Button>}
          {!msg.deleted_at && <Button icon="trash" size="sm" onClick={() => act('/messages/trash', {id}, 'Przeniesiono do kosza', true)} data-testid="trash">Do kosza</Button>}
          {msg.deleted_at && <Button icon="restore" size="sm" onClick={() => act('/messages/restore', {id}, 'Przywrócono', true)} data-testid="restore">Przywróć</Button>}
          {msg.deleted_at && <Button icon="trash-forever" size="sm" kind="danger" data-testid="delete"
            onClick={async () => { if (await confirm({title: 'Usunąć na zawsze?', text: 'Wiadomość i jej załączniki znikną bez możliwości przywrócenia.', ok: 'Usuń', danger: true})) await act('/messages/delete', {id}, 'Usunięto na zawsze', true); }}>Usuń na zawsze</Button>}
        </div>
      </div>
      <div className="mail-conv-messages">
        <article className={'mail-msg mail-msg-central ' + (inbound ? 'inbound' : 'outbound')}>
          <MailBody body={msg.body} html={msg.body_html} />
          <Attachments list={atts} />
        </article>
      </div>
      {assign && <AssignModal message={msg} onClose={() => setAssign(false)} onDone={() => { setAssign(false); onChanged(); void load(); }} />}
    </div>
  );
}

function AssignModal({message, onClose, onDone}: {message: Message; onClose: () => void; onDone: () => void}) {
  const toast = useToast();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [choice, setChoice] = useState<string>('new');
  useEffect(() => { get<{rows: ReportRow[]}>('/reports', {status: 'open', limit: 200}).then(r => setReports(r.rows), e => toast(errorText(e), 'error')); }, [toast]);
  const save = async () => {
    try {
      const r = await post<{ticket_number: string | null}>('/messages/assign', choice === 'new'
        ? {message_id: message.id, new_subject: message.subject || '(bez tematu)'} : {message_id: message.id, report_id: choice});
      toast(r.ticket_number ? `Utworzono zgłoszenie ${r.ticket_number}` : 'Przypisano do zgłoszenia');
      onDone();
      return true;
    } catch (e) { toast(errorText(e), 'error'); return false; }
  };
  return (
    <Modal open title="Przypisz do zgłoszenia" onClose={onClose} testId="assign-modal"
      actions={[{value: 'cancel', label: 'Anuluj', icon: 'close'}, {value: 'ok', label: 'Zapisz', icon: 'check', kind: 'gold', run: save}]}>
      <Select value={choice} onChange={setChoice} label="Zgłoszenie" testId="assign-select"
        options={[{value: 'new', label: 'Nowe zgłoszenie z tematem wiadomości', icon: 'plus'},
          ...reports.map(r => ({value: r.id, label: `${r.ticket_number} · ${r.subject || '—'}`}))]} />
    </Modal>
  );
}

function ReportPane({id, onChanged, onCompose}: {id: string; onChanged: () => void; onCompose: (d: ComposeDefaults) => void}) {
  const toast = useToast();
  const [data, setData] = useState<{report: Report; messages: ThreadMessage[]; attachments: AttachmentInfo[]} | null>(null);
  const load = useCallback(() => get<{report: Report; messages: ThreadMessage[]; attachments: AttachmentInfo[]}>('/reports/detail', {id})
    .then(setData, e => toast(errorText(e), 'error')), [id, toast]);
  useEffect(() => { void load(); }, [load]);
  if (!data) return <div className="mail-conv-placeholder"><span>Wczytywanie…</span></div>;
  const {report, messages, attachments} = data;
  const lastIn = [...messages].reverse().find(m => m.direction === 'inbound');
  const toggle = async () => {
    try {
      await post('/reports/status', {id, status: report.status === 'open' ? 'closed' : 'open'});
      toast(report.status === 'open' ? 'Zgłoszenie zamknięte' : 'Zgłoszenie otwarte');
      onChanged(); void load();
    } catch (e) { toast(errorText(e), 'error'); }
  };
  const reply = () => onCompose({to: report.author_email || '', subject: 'Re: ' + (report.subject || report.ticket_number), reportId: id,
    ticket: report.ticket_number, lang: report.lang, body: lastIn ? quote(lastIn) : ''});
  return (
    <div className="mail-conv-inner" data-testid="report-pane">
      <div className="mail-conv-header">
        <div className="mail-conv-subject"><span className="tag tag--gold">{report.ticket_number}</span> {report.subject || '—'}</div>
        <div className="mail-conv-meta">
          Autor: {report.author_email || '—'} · {fmtDate(report.created_at)} · język {report.lang} <StatusTag status={report.status} />
          {report.author_account_deleted_at && <span className="tag tag--bad">konto usunięte</span>}
        </div>
        <div className="mail-conv-actions">
          {report.author_email && <Button icon="reply" size="sm" kind="gold" onClick={reply} data-testid="report-reply">Odpowiedz</Button>}
          <Button icon={report.status === 'open' ? 'check' : 'undo'} size="sm" onClick={toggle} data-testid="report-toggle">
            {report.status === 'open' ? 'Zamknij zgłoszenie' : 'Otwórz ponownie'}</Button>
        </div>
      </div>
      <div className="mail-conv-messages">
        {messages.map(m => (
          <article key={m.id} className={'mail-msg ' + (m.direction === 'inbound' ? 'inbound' : 'outbound')} data-testid="thread-message">
            <div className="mail-msg-meta"><span>{m.direction === 'inbound' ? m.from_email : 'Do: ' + (m.to_email || '')} · {SOURCE[m.source] || m.source}</span><span>{fmtDate(m.created_at)}</span></div>
            <MailBody body={m.body} html={m.body_html} />
            <Attachments list={attachments.filter(a => a.message_id === m.id)} />
          </article>
        ))}
        {!messages.length && <EmptyState>Brak wiadomości w zgłoszeniu</EmptyState>}
      </div>
    </div>
  );
}
