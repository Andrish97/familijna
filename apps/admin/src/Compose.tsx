// Nowa wiadomość albo odpowiedź w zgłoszeniu. Wysyłka od razu przez funkcję serwera (te same dostawcy co maile konta),
// numer zgłoszenia trafia do tematu, Reply-To i nadawca to skrzynka wsparcia. Załączniki do 10 MB każdy, do 5 plików.
import {useRef, useState} from 'react';
import {Button, Field, Icon, Select, useI18n, useToast} from '@verseon/shared-ui';
import {LANG_LABELS} from '@verseon/i18n';
import {type Uploaded, errorKey, post, uploadFile} from './api';

export interface ComposeDefaults {to?: string; subject?: string; body?: string; reportId?: string | null; ticket?: string | null; lang?: string}

const MAX_FILES = 5;

export function Compose({defaults, onCancel, onSent}: {defaults: ComposeDefaults; onCancel: () => void; onSent: (reportId: string | null) => void}) {
  const {t} = useI18n();
  const toast = useToast();
  const [to, setTo] = useState(defaults.to || '');
  const [subject, setSubject] = useState(defaults.subject || '');
  const [body, setBody] = useState(defaults.body || '');
  const [lang, setLang] = useState(['pl', 'en', 'uk'].includes(defaults.lang || '') ? defaults.lang! : 'pl');
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const report = !!defaults.reportId;

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      for (const file of [...list].slice(0, MAX_FILES - files.length)) {
        if (file.size > 10 * 1024 * 1024) { toast(t('admin.err.file_too_large'), 'error'); continue; }
        const up = await uploadFile(file);
        setFiles(prev => [...prev, up]);
      }
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };
  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim()) || !body.trim()) { toast(t('admin.err.invalid_body'), 'error'); return; }
    setSending(true);
    try {
      const r = await post<{subject: string; provider: string}>('/send', {to: to.trim(), subject, body, lang, report_id: defaults.reportId || null,
        attachments: files.map(f => ({path: f.path, name: f.name, type: f.type}))});
      toast(t('admin.done.sent', {provider: r.provider, subject: r.subject}));
      onSent(defaults.reportId || null);
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setSending(false); }
  };
  return (
    <form className="mail-compose" onSubmit={e => { e.preventDefault(); void send(); }} data-testid="compose-pane">
      <div className="mail-conv-header compose-head">
        <div className="mail-conv-subject">{t(report ? 'admin.compose.reply' : 'admin.compose.new')}
          {defaults.ticket && <span className="tag tag--gold mail-ticket">{defaults.ticket}</span>}</div>
        <Button icon="close" size="sm" aria-label={t('admin.close')} title={t('admin.close')} onClick={onCancel} />
      </div>
      <div className="compose-body">
        <Field label={t('admin.to')} hint={report ? t('admin.compose.toHint') : undefined}>
          {({id, describedBy}) => <input id={id} aria-describedby={describedBy} className="inp" type="email" value={to} readOnly={report}
            onChange={e => setTo(e.target.value)} placeholder="adres@example.com" data-testid="compose-to" />}
        </Field>
        <div className="compose-row">
          <Field label={t('admin.compose.subject')} hint={defaults.ticket ? t('admin.compose.ticketHint', {ticket: defaults.ticket}) : undefined}>
            {({id, describedBy}) => <input id={id} aria-describedby={describedBy} className="inp" value={subject} maxLength={200}
              onChange={e => setSubject(e.target.value)} data-testid="compose-subject" />}
          </Field>
          <Select value={lang} onChange={setLang} label={t('admin.compose.lang')} testId="compose-lang"
            options={[{value: 'pl', label: LANG_LABELS.pl, icon: 'flag-pl'}, {value: 'en', label: LANG_LABELS.en, icon: 'lang-en'}, {value: 'uk', label: LANG_LABELS.uk, icon: 'flag-ua'}]} />
        </div>
        <Field label={t('admin.compose.body')}>
          {({id}) => <textarea ref={area} id={id} className="inp compose-text" rows={12} value={body} onChange={e => setBody(e.target.value)} data-testid="compose-body" />}
        </Field>
        <div className="compose-files">
          {files.map(f => (
            <span key={f.path} className="att-chip"><span className="att-chip-open"><Icon name="paperclip" /><span className="att-chip-name">{f.name}</span></span>
              <button type="button" className="btn-plain att-chip-dl" aria-label={t('admin.removeFile', {name: f.name})} onClick={() => setFiles(prev => prev.filter(x => x !== f))}><Icon name="close" /></button></span>
          ))}
          <input ref={input} type="file" multiple hidden onChange={e => void add(e.target.files)} data-testid="compose-file" />
          {files.length < MAX_FILES && <Button icon="paperclip" size="sm" busy={uploading} onClick={() => input.current?.click()}>{t('admin.addFile')}</Button>}
        </div>
      </div>
      <div className="compose-actions">
        <Button onClick={onCancel}>{t('admin.cancel')}</Button>
        <Button type="submit" icon="send" kind="gold" busy={sending} disabled={uploading} data-testid="compose-send">{t('admin.send')}</Button>
      </div>
    </form>
  );
}
