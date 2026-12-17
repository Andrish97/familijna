/* global setInterval, clearInterval */
// Jedna sesja na konto w interfejsie: zajęcie po wejściu, pytanie o przejęcie, znak życia co minutę
// i wylogowanie, gdy konto przejęła inna sesja (zapisy i tak blokuje baza).
import {useCallback, useEffect, useState} from 'react';
import {Button, useI18n} from '@verseon/shared-ui';
import * as api from './api';
import {Status} from './Shell';
import {sitePath} from '../site/nav';
import {navigate} from '../site/router';

/** offline: brak połączenia z serwerem; praca lokalna trwa, a zapisy w chmurze i tak chroni baza (ADR-010). */
export type Lease = 'checking' | 'held' | 'busy' | 'offline';

export function useLease(enabled: boolean) {
  const [state, setState] = useState<Lease>('checking');
  const [other, setOther] = useState<api.Claim | null>(null);
  const claim = useCallback(async (takeover = false) => {
    const c = await api.claimSession(takeover);
    if (c.ok) { setState('held'); setOther(null); return c; }
    if (c.error === 'session_active_elsewhere') { setState('busy'); setOther(c); }
    else setState(prev => (prev === 'checking' ? 'offline' : prev));
    return c;
  }, []);
  useEffect(() => { if (enabled) void claim(); }, [enabled, claim]);
  useEffect(() => {
    if (state !== 'held') return;
    const id = setInterval(() => {
      void api.heartbeat().then(h => {
        if (h.error === 'session_replaced' || h.error === 'not_claimed') {
          void api.signOut().then(() => navigate(sitePath('login') + '?replaced=1', {replace: true}));
        }
      });
    }, 60_000);
    return () => clearInterval(id);
  }, [state]);
  return {state, other, claim};
}

/** Konto otwarte gdzie indziej: kto, od kiedy, przejęcie albo wylogowanie. */
export function LeaseBusy({other, onTakeover, testId = 'lease-busy'}: {other: api.Claim | null; onTakeover: () => Promise<api.Claim>; testId?: string}) {
  const {t, lang} = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const where = [t(other?.client === 'desktop' ? 'session.client.desktop' : 'session.client.web'), other?.device].filter(Boolean).join(' · ');
  const since = other?.since ? new Date(other.since).toLocaleString(lang) : '';
  return (
    <div className="card card--entry auth-card" data-testid={testId}>
      <h1 className="auth-title">{t('session.busy.title')}</h1>
      <p className="auth-intro">{t('session.busy.text', {where, since})}</p>
      <p className="hint">{t('session.busy.hint')}</p>
      <Status kind="error">{error}</Status>
      <div className="auth-actions">
        <Button kind="gold" icon="arrow-right" busy={busy} data-testid="lease-takeover" onClick={async () => {
          setBusy(true);
          const c = await onTakeover();
          setBusy(false);
          if (!c.ok) setError(t(c.error === 'reauth_required' ? 'session.busy.reauth' : 'auth.err.generic'));
        }}>{t('session.busy.takeover')}</Button>
        <Button icon="arrow-left" data-testid="lease-signout" onClick={() => void api.signOut().then(() => navigate(sitePath('home'), {replace: true}))}>{t('account.signOut')}</Button>
      </div>
    </div>
  );
}
