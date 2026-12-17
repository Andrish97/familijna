// Ustawienia maili jak w dawnym panelu (mail-settings.js), bez kolejki i crona: dostawcy z kolejnością, aktywnością,
// dziennym limitem i licznikiem użycia, blokady czasowe maili na adres (mail_cooldown_policies), statystyki 24 h.
import {useCallback, useEffect, useState} from 'react';
import {Button, Checkbox, EmptyState, Icon, useToast} from '@verseon/shared-ui';
import {type Cooldown, type MailSettings, type Provider, errorText, get, post} from './api';

const ACTION: Record<string, string> = {
  'auth:signup_confirm': 'Potwierdzenie rejestracji', 'auth:reset_password': 'Reset hasła', 'auth:email_change': 'Zmiana adresu',
  'auth:email_change_notice': 'Powiadomienie o zmianie adresu', 'auth:password_changed': 'Powiadomienie o zmianie hasła',
  'auth:reauthentication': 'Kod ponownego potwierdzenia', 'contact:confirmation': 'Potwierdzenie zgłoszenia', 'admin:compose': 'Odpowiedzi z panelu',
};

export function MailSettingsTab() {
  const toast = useToast();
  const [data, setData] = useState<MailSettings | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [cooldowns, setCooldowns] = useState<Cooldown[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => get<MailSettings>('/mail/settings').then(d => {
    setData(d); setProviders(d.providers); setCooldowns(d.cooldowns); setDirty(false);
  }, e => toast(errorText(e), 'error')), [toast]);
  useEffect(() => { void load(); }, [load]);

  const edit = (name: string, patch: Partial<Provider>) => { setProviders(list => list.map(p => p.name === name ? {...p, ...patch} : p)); setDirty(true); };
  const move = (i: number, d: -1 | 1) => {
    setProviders(list => { const next = [...list]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x!); return next; });
    setDirty(true);
  };
  const editCd = (key: string, patch: Partial<Cooldown>) => { setCooldowns(list => list.map(c => c.action_key === key ? {...c, ...patch} : c)); setDirty(true); };
  const save = async () => {
    setSaving(true);
    try {
      await post('/mail/settings', {providers: providers.map((p, i) => ({name: p.name, priority: i + 1, daily_limit: p.daily_limit, is_active: p.is_active})),
        cooldowns: cooldowns.map(c => ({action_key: c.action_key, cooldown_seconds: c.cooldown_seconds, enforce: c.enforce}))});
      toast('Zapisano ustawienia maili');
      await load();
    } catch (e) { toast(errorText(e), 'error'); } finally { setSaving(false); }
  };
  if (!data) return <EmptyState>Wczytywanie…</EmptyState>;
  return (
    <div className="admin-settings" data-testid="mail-settings">
      <section className="card card--inset">
        <div className="admin-section-head">
          <h2>Dostawcy poczty</h2>
          <span className="hint">Kolejność wysyłki: pierwszy aktywny dostawca z wolnym limitem. Maile konta, potwierdzenia zgłoszeń i odpowiedzi z panelu.</span>
        </div>
        <div className="admin-stats" data-testid="mail-stats">
          <span className="tag tag--ok">wysłane 24 h: {data.stats.sent_24h}</span>
          <span className={'tag ' + (data.stats.failed_24h ? 'tag--bad' : 'tag--muted')}>błędy 24 h: {data.stats.failed_24h}</span>
          <span className="tag tag--muted">blokady 24 h: {data.stats.cooldown_24h}</span>
        </div>
        <ol className="provider-list">
          {providers.map((p, i) => {
            const pct = p.daily_limit ? Math.min(100, Math.round(p.used_today / p.daily_limit * 100)) : 0;
            return (
              <li key={p.name} className={'provider' + (p.is_active ? '' : ' is-off')} data-testid={'provider-' + p.name}>
                <span className="provider-order">
                  <Button icon="caret-up" size="xs" aria-label={'Wyżej: ' + p.label} disabled={i === 0} onClick={() => move(i, -1)} data-testid={'up-' + p.name} />
                  <Button icon="caret-down" size="xs" aria-label={'Niżej: ' + p.label} disabled={i === providers.length - 1} onClick={() => move(i, 1)} />
                </span>
                <span className="provider-name"><strong>{i + 1}. {p.label}</strong>
                  <span className={'tag ' + (p.configured ? 'tag--ok' : 'tag--muted')}>{p.configured ? 'gotowy' : data.env === 'staging' && p.name !== 'inbox' ? 'tylko produkcja' : p.name === 'inbox' ? 'tylko staging' : 'brak klucza'}</span></span>
                <Checkbox checked={p.is_active} onChange={v => edit(p.name, {is_active: v})} label="Aktywny" />
                <label className="provider-limit"><span>Limit dzienny</span>
                  <input className="inp" type="number" min={0} max={1000000} value={p.daily_limit} aria-label={'Limit dzienny ' + p.label}
                    onChange={e => edit(p.name, {daily_limit: Math.max(0, Number(e.target.value) || 0)})} /></label>
                <span className="provider-usage" title={`${p.used_today} z ${p.daily_limit}`}>
                  <span className="usage-bar"><span className={'usage-fill' + (pct >= 90 ? ' is-high' : '')} style={{width: pct + '%'}} /></span>
                  <span className="hint">dziś {p.used_today} / {p.daily_limit}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="card card--inset">
        <div className="admin-section-head">
          <h2>Blokady czasowe maili</h2>
          <span className="hint">Odstęp między mailami tego samego rodzaju na jeden adres. Wyłączona blokada nie zatrzymuje wysyłki.</span>
        </div>
        <table className="admin-table" data-testid="cooldowns">
          <thead><tr><th>Rodzaj</th><th>Blokada</th><th>Odstęp (min)</th></tr></thead>
          <tbody>
            {cooldowns.map(c => (
              <tr key={c.action_key}>
                <td><strong>{ACTION[c.action_key] || c.action_key}</strong><div className="hint">{c.action_key}</div></td>
                <td><Checkbox checked={c.enforce} onChange={v => editCd(c.action_key, {enforce: v})} label="Włączona" /></td>
                <td><input className="inp admin-num" type="number" min={0} max={10080} value={Math.round(c.cooldown_seconds / 60)} aria-label={'Odstęp ' + c.action_key}
                  onChange={e => editCd(c.action_key, {cooldown_seconds: Math.max(0, Math.min(10080, Number(e.target.value) || 0)) * 60})} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="admin-savebar">
        {dirty && <span className="hint"><Icon name="warning" /> Niezapisane zmiany</span>}
        <Button onClick={() => void load()} disabled={saving}>Cofnij</Button>
        <Button icon="save" kind="gold" busy={saving} disabled={!dirty} onClick={save} data-testid="settings-save">Zapisz</Button>
      </div>
    </div>
  );
}
