// Ustawienia maili jak w dawnym panelu (mail-settings.js), bez kolejki i crona: dostawcy z kolejnością, aktywnością,
// dziennym limitem i licznikiem użycia, blokady czasowe maili na adres (mail_cooldown_policies), statystyki 24 h.
import {useCallback, useEffect, useState} from 'react';
import {Button, Checkbox, EmptyState, Icon, useI18n, useToast} from '@verseon/shared-ui';
import type {MessageKey} from '@verseon/i18n';
import {type Cooldown, type MailSettings, type Provider, errorKey, get, post} from './api';

const ACTIONS = ['auth:signup_confirm', 'auth:reset_password', 'auth:email_change', 'auth:email_change_notice', 'auth:password_changed',
  'auth:reauthentication', 'contact:confirmation', 'admin:compose'];

export function MailSettingsTab() {
  const {t} = useI18n();
  const toast = useToast();
  const [data, setData] = useState<MailSettings | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [cooldowns, setCooldowns] = useState<Cooldown[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => get<MailSettings>('/mail/settings').then(d => {
    setData(d); setProviders(d.providers); setCooldowns(d.cooldowns); setDirty(false);
  }, e => toast(t(errorKey(e)), 'error')), [toast]);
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
      toast(t('admin.done.saved'));
      await load();
    } catch (e) { toast(t(errorKey(e)), 'error'); } finally { setSaving(false); }
  };
  if (!data) return <EmptyState>{t('admin.loading')}</EmptyState>;
  return (
    <div className="admin-settings" data-testid="mail-settings">
      <section className="card card--inset">
        <div className="admin-section-head">
          <h2>{t('admin.providers.title')}</h2>
          <span className="hint">{t('admin.providers.hint')}</span>
        </div>
        <div className="admin-stats" data-testid="mail-stats">
          <span className="tag tag--ok">{t('admin.stats.sent', {n: data.stats.sent_24h})}</span>
          <span className={'tag ' + (data.stats.failed_24h ? 'tag--bad' : 'tag--muted')}>{t('admin.stats.failed', {n: data.stats.failed_24h})}</span>
          <span className="tag tag--muted">{t('admin.stats.cooldown', {n: data.stats.cooldown_24h})}</span>
        </div>
        <ol className="provider-list">
          {providers.map((p, i) => {
            const pct = p.daily_limit ? Math.min(100, Math.round(p.used_today / p.daily_limit * 100)) : 0;
            return (
              <li key={p.name} className={'provider' + (p.is_active ? '' : ' is-off')} data-testid={'provider-' + p.name}>
                <span className="provider-order">
                  <Button icon="caret-up" size="xs" aria-label={t('admin.up', {name: p.label})} disabled={i === 0} onClick={() => move(i, -1)} data-testid={'up-' + p.name} />
                  <Button icon="caret-down" size="xs" aria-label={t('admin.down', {name: p.label})} disabled={i === providers.length - 1} onClick={() => move(i, 1)} />
                </span>
                <span className="provider-name"><strong>{i + 1}. {p.label}</strong>
                  <span className={'tag ' + (p.configured ? 'tag--ok' : 'tag--muted')}>{t(p.configured ? 'admin.ready' : data.env === 'staging' && p.name !== 'inbox' ? 'admin.prodOnly' : p.name === 'inbox' ? 'admin.stagingOnly' : 'admin.noKey')}</span></span>
                <Checkbox checked={p.is_active} onChange={v => edit(p.name, {is_active: v})} label={t('admin.active')} />
                <label className="provider-limit"><span>{t('admin.limit')}</span>
                  <input className="inp" type="number" min={0} max={1000000} value={p.daily_limit} aria-label={t('admin.limitOf', {name: p.label})}
                    onChange={e => edit(p.name, {daily_limit: Math.max(0, Number(e.target.value) || 0)})} /></label>
                <span className="provider-usage" title={`${p.used_today} z ${p.daily_limit}`}>
                  <span className="usage-bar"><span className={'usage-fill' + (pct >= 90 ? ' is-high' : '')} style={{width: pct + '%'}} /></span>
                  <span className="hint">{t('admin.usage', {used: p.used_today, limit: p.daily_limit})}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="card card--inset">
        <div className="admin-section-head">
          <h2>{t('admin.cd.title')}</h2>
          <span className="hint">{t('admin.cd.hint')}</span>
        </div>
        <table className="admin-table admin-table--cd" data-testid="cooldowns">
          <thead><tr><th>{t('admin.cd.kind')}</th><th>{t('admin.cd.lock')}</th><th>{t('admin.cd.gap')}</th></tr></thead>
          <tbody>
            {cooldowns.map(c => (
              <tr key={c.action_key}>
                <td><strong>{ACTIONS.includes(c.action_key) ? t(`admin.action.${c.action_key}` as MessageKey) : c.action_key}</strong><div className="hint">{c.action_key}</div></td>
                <td><Checkbox checked={c.enforce} onChange={v => editCd(c.action_key, {enforce: v})} label={t('admin.cd.on')} /></td>
                <td><input className="inp admin-num" type="number" min={0} max={10080} value={Math.round(c.cooldown_seconds / 60)} aria-label={t('admin.cd.gapOf', {key: c.action_key})}
                  onChange={e => editCd(c.action_key, {cooldown_seconds: Math.max(0, Math.min(10080, Number(e.target.value) || 0)) * 60})} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="admin-savebar">
        {dirty && <span className="hint"><Icon name="warning" /> {t('admin.unsaved')}</span>}
        <Button onClick={() => void load()} disabled={saving}>{t('admin.revert')}</Button>
        <Button icon="save" kind="gold" busy={saving} disabled={!dirty} onClick={save} data-testid="settings-save">{t('admin.save')}</Button>
      </div>
    </div>
  );
}
