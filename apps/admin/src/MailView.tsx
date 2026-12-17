// Treść wiadomości i załączniki (dawne attachment-view.js). HTML maila tylko w ramce bez skryptów i bez dostępu do panelu;
// obrazy zdalne blokuje polityka CSP panelu. Załączniki otwierane krótkotrwałym linkiem (5 min) z funkcji serwera.
import {useState} from 'react';
import {Icon, Modal, useI18n, useToast} from '@verseon/shared-ui';
import {type AttachmentInfo, attachmentUrl, errorKey} from './api';

const FRAME_STYLE = '<style>:root{color-scheme:light}body{margin:0;padding:12px;font:14px/1.5 system-ui,sans-serif;color:#161b28;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>';

export function MailBody({body, html}: {body: string; html: string | null}) {
  const {t} = useI18n();
  if (html && html.trim()) {
    return <iframe className="mail-msg-html-frame" sandbox="" title={t('admin.mailContent')} srcDoc={'<!doctype html><meta charset="utf-8"><base target="_blank">' + FRAME_STYLE + html} data-testid="mail-html" />;
  }
  return <div className="mail-msg-body" data-testid="mail-text">{body || t('admin.noBody')}</div>;
}

const kb = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

export function Attachments({list}: {list: AttachmentInfo[]}) {
  const {t} = useI18n();
  const toast = useToast();
  const [preview, setPreview] = useState<{url: string; name: string} | null>(null);
  const [busy, setBusy] = useState('');
  const files = list.filter(a => !a.inline);
  if (!files.length) return null;
  const open = async (a: AttachmentInfo, download = false) => {
    setBusy(a.id);
    try {
      const url = await attachmentUrl(a.id, download || !a.viewable);
      if (!download && a.viewable && a.mime_type.startsWith('image/')) setPreview({url, name: a.filename});
      else if (!download && a.viewable) window.open(url, '_blank', 'noopener');
      else {
        const link = document.createElement('a');
        link.href = url;
        link.download = a.filename;
        link.click();
      }
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setBusy(''); }
  };
  return (
    <div className="att-list" data-testid="attachments">
      {files.map(a => (
        <span key={a.id} className="att-chip" aria-busy={busy === a.id || undefined}>
          <button type="button" className="att-chip-open" onClick={() => void open(a)} title={t(a.viewable ? 'admin.preview' : 'admin.download')} data-testid="attachment">
            <Icon name={a.mime_type.startsWith('image/') ? 'image' : a.mime_type === 'application/pdf' ? 'file-doc' : 'paperclip'} />
            <span className="att-chip-name">{a.filename}</span><span className="att-chip-type">{kb(a.size)}</span>
          </button>
          {a.viewable && <button type="button" className="btn-plain att-chip-dl" aria-label={t('admin.downloadFile', {name: a.filename})} title={t('admin.download')} onClick={() => void open(a, true)}><Icon name="download" /></button>}
        </span>
      ))}
      {preview && (
        <Modal open title={preview.name} onClose={() => setPreview(null)} sheet="fit" testId="attachment-preview">
          <img className="att-preview" src={preview.url} alt={preview.name} />
        </Modal>
      )}
    </div>
  );
}
