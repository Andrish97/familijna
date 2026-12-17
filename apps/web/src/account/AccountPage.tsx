// Ustawienia konta (zalążek): nazwa użytkownika, język, adres e-mail (zmiana i anulowanie), hasło,
// wylogowanie i usunięcie konta. Hasło i usunięcie wymagają ponownego podania hasła (świeża sesja).
import {useCallback, useEffect, useState, type FormEvent, type ReactNode} from 'react';
import {Brand, Button, Field, Modal, Select, ThemeSwitcher, useI18n, useToast} from '@verseon/shared-ui';
import {LANG_LABELS, LANGS, normalizeLang} from '@verseon/i18n';
import * as api from './api';
import {AuthShell, errorKey, Status} from './Shell';
import {LeaseBusy, useLease} from './session';
import {sitePath} from '../site/nav';
import {navigate} from '../site/router';

function Section({title, children, testId, danger = false}: {title: string; children: ReactNode; testId?: string; danger?: boolean}) {
  return (
    <section className={'card account-section' + (danger ? ' account-section--danger' : '')} data-testid={testId}>
      <h2 className="account-section-title">{title}</h2>
      {children}
    </section>
  );
}

const LANG_ICONS: Record<string, string> = {pl: 'flag-pl', en: 'lang-en', uk: 'flag-ua'};
const USERNAME_ERRORS: Record<string, string> = {invalid: 'account.username.invalid', reserved: 'account.username.reserved', taken: 'auth.err.username_taken', cooldown: 'account.username.cooldown'};

export function AccountPage() {
  const {t, lang, setLang} = useI18n();
  const toast = useToast();
  const [user, setUser] = useState<api.User | null>(null);
  const [profile, setProfile] = useState<api.Profile | null>(null);
  const [username, setUsername] = useState('');
  const [nameMsg, setNameMsg] = useState<{kind: 'ok' | 'error'; text: string} | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [emailMsg, setEmailMsg] = useState<{kind: 'ok' | 'error'; text: string} | null>(null);
  const [current, setCurrent] = useState('');
  const [pass1, setPass1] = useState('');
  const [pass2, setPass2] = useState('');
  const [passMsg, setPassMsg] = useState<{kind: 'ok' | 'error'; text: string} | null>(null);
  const [busy, setBusy] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deletePass, setDeletePass] = useState('');

  const load = useCallback(async () => {
    const [u, p] = await Promise.all([api.user(), api.profile()]);
    if (!u) { navigate(sitePath('login') + '?next=/account/', {replace: true}); return; }
    setUser(u);
    setProfile(p);
    setUsername(p?.username || '');
  }, []);
  useEffect(() => { void load(); }, [load]);

  const lease = useLease(!!user);
  if (!user || lease.state === 'checking') return <AuthShell lang={false} testId="account-loading"><p className="hint">{t('auth.confirm.busy')}</p></AuthShell>;
  if (lease.state === 'busy') {
    return <AuthShell lang={false} testId="account-busy">
      <LeaseBusy other={lease.other} onTakeover={async () => {
        const c = await lease.claim(true);
        if (c.error === 'reauth_required') { await api.signOut(); navigate(sitePath('login') + '?next=/account/&takeover=1', {replace: true}); }
        return c;
      }} />
    </AuthShell>;
  }

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('name'); setNameMsg(null);
    const r = await api.rpc<{ok?: boolean; error?: string; next_allowed_at?: string}>('account_set_username', {p_username: username.trim()});
    setBusy('');
    if (r.ok && r.data.ok) { setNameMsg({kind: 'ok', text: t('account.saved')}); void load(); return; }
    const key = USERNAME_ERRORS[r.data.error || ''];
    setNameMsg({kind: 'error', text: key ? t(key as never, {time: r.data.next_allowed_at ? new Date(r.data.next_allowed_at).toLocaleTimeString(lang) : ''}) : t(errorKey(r.data.error))});
  };

  const saveLang = async (v: string) => {
    const l = normalizeLang(v);
    setLang(l);
    const r = await api.setLanguage(user.id, l);
    if (r.ok) toast(t('account.saved')); else toast(t('auth.err.generic'), 'error');
  };

  const changeEmail = async (e: FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    setEmailMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEmailMsg({kind: 'error', text: t('auth.err.invalid_email')}); return; }
    if (email === user.email.toLowerCase()) { setEmailMsg({kind: 'error', text: t('account.email.same')}); return; }
    setBusy('email');
    await api.rpc('initiate_email_change_intent', {p_new_email: email});
    const r = await api.updateUser({email});
    setBusy('');
    if (r.ok) { setEmailMsg({kind: 'ok', text: t('account.email.sent', {email})}); setNewEmail(''); void load(); }
    else setEmailMsg({kind: 'error', text: t(String(r.data.error_code || '') === 'email_exists' ? 'auth.err.user_already_exists' : errorKey(r.data.error))});
  };

  const cancelEmail = async () => {
    setBusy('cancel');
    const r = await api.rpc('cancel_my_email_change');
    setBusy('');
    if (r.ok) { toast(t('account.email.cancelled')); setEmailMsg(null); void load(); } else toast(t('auth.err.generic'), 'error');
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (pass1.length < 8) { setPassMsg({kind: 'error', text: t('auth.err.weak_password')}); return; }
    if (pass1 !== pass2) { setPassMsg({kind: 'error', text: t('auth.err.password_mismatch')}); return; }
    setBusy('pass');
    const re = await api.reauth(current);
    if (!re.ok) { setBusy(''); setPassMsg({kind: 'error', text: t(re.data.error === 'invalid_credentials' ? 'account.password.wrong' : errorKey(re.data.error))}); return; }
    const r = await api.updateUser({password: pass1});
    setBusy('');
    if (r.ok) { setPassMsg({kind: 'ok', text: t('account.password.changed')}); setCurrent(''); setPass1(''); setPass2(''); }
    else setPassMsg({kind: 'error', text: t(String(r.data.error_code || '') === 'same_password' ? 'account.password.same' : String(r.data.error_code || '') === 'weak_password' ? 'auth.err.weak_password' : errorKey(r.data.error))});
  };

  const remove = async (): Promise<string | boolean> => {
    const re = await api.reauth(deletePass);
    if (!re.ok) return t(re.data.error === 'invalid_credentials' ? 'account.password.wrong' : errorKey(re.data.error));
    const r = await api.deleteAccount();
    if (!r.ok) return t('auth.err.generic');
    navigate(sitePath('login') + '?deleted=1', {replace: true});
    return true;
  };

  return (
    <AuthShell wide lang={false} testId="account-page">
      <header className="account-head">
        <Brand className="auth-brand" />
        <h1 className="auth-title">{t('account.title')}</h1>
        <p className="hint" data-testid="account-who">{t('account.signedInAs', {name: profile?.username || user.email})}</p>
      </header>

      <Section title={t('account.username.title')} testId="account-username">
        <form className="form account-row" onSubmit={saveName}>
          <Field label={t('auth.field.username')} hint={t('auth.field.usernameHint')}>
            {({id, describedBy}) => <input id={id} className="inp" value={username} onChange={e => setUsername(e.target.value)} aria-describedby={describedBy} autoComplete="username" data-testid="username" />}
          </Field>
          <Button type="submit" icon="save" busy={busy === 'name'} disabled={!username.trim() || username.trim() === profile?.username} data-testid="save-username">{t('account.save')}</Button>
        </form>
        {nameMsg && <Status kind={nameMsg.kind} testId="username-msg">{nameMsg.text}</Status>}
      </Section>

      <Section title={t('account.look.title')} testId="account-language">
        <div className="account-grid">
          <div className="field">
            <span className="field-label">{t('lang.label')}</span>
            <Select label={t('lang.label')} value={lang} onChange={v => void saveLang(v)} testId="account-lang"
              options={LANGS.map(code => ({value: code, label: LANG_LABELS[code], icon: LANG_ICONS[code]}))} />
          </div>
          <div className="field">
            <span className="field-label">{t('theme.label')}</span>
            <ThemeSwitcher />
          </div>
        </div>
        <p className="hint">{t('account.look.hint')}</p>
      </Section>

      <Section title={t('account.email.title')} testId="account-email">
        <p className="account-value">{t('account.email.current')}: <strong data-testid="email-current">{user.email}</strong></p>
        {user.new_email && (
          <div className="callout account-pending" data-testid="email-pending">
            <span>{t('account.email.pending', {email: user.new_email})}</span>
            <Button size="sm" icon="close" busy={busy === 'cancel'} onClick={() => void cancelEmail()} data-testid="email-cancel">{t('account.email.cancel')}</Button>
          </div>
        )}
        <form className="form account-row" onSubmit={changeEmail}>
          <Field label={t('account.email.new')} hint={t('account.email.hint')}>
            {({id, describedBy}) => <input id={id} className="inp" type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} aria-describedby={describedBy} autoComplete="email" data-testid="email-new" />}
          </Field>
          <Button type="submit" icon="envelope" busy={busy === 'email'} disabled={!newEmail.trim()} data-testid="email-change">{t('account.email.change')}</Button>
        </form>
        {emailMsg && <Status kind={emailMsg.kind} testId="email-msg">{emailMsg.text}</Status>}
      </Section>

      <Section title={t('account.password.title')} testId="account-password">
        <form className="form" onSubmit={changePassword}>
          <Field label={t('account.password.current')}>
            {({id}) => <input id={id} className="inp" type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" data-testid="pass-current" />}
          </Field>
          <Field label={t('auth.field.newPassword')} hint={t('auth.field.passwordHint')}>
            {({id, describedBy}) => <input id={id} className="inp" type="password" value={pass1} onChange={e => setPass1(e.target.value)} aria-describedby={describedBy} autoComplete="new-password" data-testid="pass-new" />}
          </Field>
          <Field label={t('auth.field.password2')}>
            {({id}) => <input id={id} className="inp" type="password" value={pass2} onChange={e => setPass2(e.target.value)} autoComplete="new-password" data-testid="pass-new2" />}
          </Field>
          <div className="auth-actions"><Button type="submit" icon="save" busy={busy === 'pass'} disabled={!current || !pass1} data-testid="pass-save">{t('account.password.change')}</Button></div>
        </form>
        {passMsg && <Status kind={passMsg.kind} testId="pass-msg">{passMsg.text}</Status>}
      </Section>

      <Section title={t('account.session.title')} testId="account-session">
        <div className="auth-actions">
          <Button icon="arrow-left" onClick={() => void api.signOut().then(() => navigate(sitePath('home'), {replace: true}))} data-testid="sign-out">{t('account.signOut')}</Button>
        </div>
      </Section>

      <Section title={t('account.delete.title')} testId="account-delete" danger>
        <p className="hint">{t('account.delete.text')}</p>
        <div className="auth-actions"><Button kind="danger" icon="trash" onClick={() => { setDeletePass(''); setDeleting(true); }} data-testid="delete-open">{t('account.delete.open')}</Button></div>
      </Section>

      <Modal open={deleting} title={t('account.delete.title')} text={t('account.delete.confirm')} testId="delete-modal"
        onClose={() => setDeleting(false)}
        actions={[{value: 'cancel', label: t('ui.cancel'), icon: 'close'},
          {value: 'delete', label: t('account.delete.submit'), icon: 'trash', kind: 'danger', run: remove}]}>
        <Field label={t('account.password.current')}>
          {({id}) => <input id={id} className="inp" type="password" value={deletePass} onChange={e => setDeletePass(e.target.value)} autoComplete="current-password" data-autofocus data-testid="delete-password" />}
        </Field>
      </Modal>
    </AuthShell>
  );
}
