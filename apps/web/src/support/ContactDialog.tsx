// Okno kontaktu (wsparcie): temat, treść, adres (bez sesji) i CAPTCHA. Funkcja serwera zapisuje zgłoszenie,
// nadaje numer i wysyła autorowi potwierdzenie mailem. Zalogowany odpowiada z adresu konta.
import {useEffect, useRef, useState} from 'react';
import {Button, Field, Modal, useI18n} from '@verseon/shared-ui';
import * as api from '../account/api';
import {Captcha, type CaptchaHandle} from '../account/Captcha';
import {errorKey, Status} from '../account/Shell';

type Sent = {ticket: string; email: string; mailed: boolean};

/**
 * inline: treść bez okna Modal, z własnymi przyciskami — natywne okno desktopu (#/okno/contact), jak ustawienia.
 * W web i na stronach to zwykłe okno Modal.
 */
export function ContactDialog({open, onClose, inline = false}: {open: boolean; onClose: () => void; inline?: boolean}) {
  const {t, lang} = useI18n();
  const [account, setAccount] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [token, setToken] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const captcha = useRef<CaptchaHandle>(null);

  useEffect(() => {
    if (!open) return;
    setSent(null);
    void api.user().then(u => setAccount(u?.email ?? null));
  }, [open]);

  const send = async (): Promise<string | boolean> => {
    const to = (account ?? email).trim();
    if (!account && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return t('auth.err.invalid_email');
    if (body.trim().length < 10 || body.length > 5000) return t('auth.err.invalid_body');
    if (!token) return t('auth.err.captcha_required');
    try {
      const s = await api.session();
      const r = await api.contact({email: account ? undefined : to, subject: subject.trim(), body, lang}, token, s?.access_token);
      if (!r.ok || !r.data.ticket_number) return t(errorKey(r.data.error));
      setSent({ticket: r.data.ticket_number, email: to, mailed: !!r.data.confirmation});
      setSubject(''); setBody('');
      return false;
    } finally {
      captcha.current?.reset();
    }
  };

  const form = (
      <div className="form">
          {account ? <Status kind="info" testId="contact-account">{t('contact.signedInAs', {email: account})}</Status> : (
            <Field label={t('auth.field.email')}>
              {({id}) => <input id={id} className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" data-testid="contact-email" />}
            </Field>
          )}
          <Field label={t('contact.subject')}>
            {({id}) => <input id={id} className="inp" value={subject} maxLength={200} onChange={e => setSubject(e.target.value)} data-testid="contact-subject" />}
          </Field>
          <Field label={t('contact.body')} hint={t('contact.bodyHint')}>
            {({id, describedBy}) => <textarea id={id} className="inp" rows={6} value={body} maxLength={5000} aria-describedby={describedBy}
              onChange={e => setBody(e.target.value)} data-testid="contact-body" />}
          </Field>
          {open && <Captcha ref={captcha} action="contact" onToken={setToken} testId="contact-captcha" />}
        </div>
  );

  if (inline) {
    const submit = async () => {
      setBusy(true); setError('');
      try { const r = await send(); if (typeof r === 'string') setError(r); } finally { setBusy(false); }
    };
    if (sent) {
      return (
        <div className="contact-window" data-testid="contact-dialog">
          <Status kind={sent.mailed ? 'ok' : 'warn'} testId="contact-sent">
            {t(sent.mailed ? 'contact.sent' : 'contact.sentNoMail', {ticket: sent.ticket, email: sent.email})}
          </Status>
          <div className="modal-actions"><Button kind="gold" onClick={onClose}>{t('ui.ok')}</Button></div>
        </div>
      );
    }
    return (
      <div className="contact-window" data-testid="contact-dialog">
        <p className="hint">{t('contact.intro')}</p>
        {form}
        <div className="importRow uni-foot modal-actions">
          <div className="importMsg" data-kind={error ? 'error' : undefined} hidden={!error} role={error ? 'alert' : undefined}>{error}</div>
          <Button size="sm" onClick={onClose}>{t('ui.cancel')}</Button>
          <Button size="sm" kind="gold" icon="envelope" busy={busy} onClick={() => void submit()} data-testid="contact-send">{t('contact.submit')}</Button>
        </div>
      </div>
    );
  }
  if (sent) {
    return (
      <Modal open={open} title={t('contact.title')} onClose={onClose} sheet testId="contact-dialog"
        actions={[{value: 'ok', label: t('ui.ok'), kind: 'gold'}]}>
        <Status kind={sent.mailed ? 'ok' : 'warn'} testId="contact-sent">
          {t(sent.mailed ? 'contact.sent' : 'contact.sentNoMail', {ticket: sent.ticket, email: sent.email})}
        </Status>
      </Modal>
    );
  }
  return (
    <Modal open={open} title={t('contact.title')} text={t('contact.intro')} onClose={onClose} sheet testId="contact-dialog"
      actions={[{value: 'cancel', label: t('ui.cancel')}, {value: 'send', label: t('contact.submit'), kind: 'gold', icon: 'envelope', run: send}]}>
      {form}
    </Modal>
  );
}
