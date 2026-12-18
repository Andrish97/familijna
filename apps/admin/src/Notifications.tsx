// Powiadomienia panelu (krok 6a), jak admin-push.js w poprzednim projekcie: okno z włączeniem na tym urządzeniu,
// wyborem zdarzeń i testem. Zmiany zapisują się od razu, okno zamyka X. Urządzenie zapisuje funkcja serwera
// (/api/push/*), wysyła ją po zapisie maila albo zgłoszenia. Klucz publiczny VAPID podaje serwer (osobny dla środowiska).
import {useCallback, useEffect, useState} from 'react';
import {Button, Checkbox, Modal, useI18n, useToast} from '@verseon/shared-ui';
import {ApiError, get, post} from './api';

const KINDS = ['mail', 'ticket'] as const;
type Kind = (typeof KINDS)[number];
interface Status {subscribed: boolean; kinds: Kind[]; devices: number}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as {standalone?: boolean}).standalone === true;

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

/** Rejestracja service workera panelu (sw.js: tylko push i kliknięcie, bez pamięci podręcznej). */
export function registerPanelWorker(): void {
  if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // Błąd rejestracji (np. wygasła sesja Access) kończy sprawdzanie od razu; ready czeka na aktywację z limitem czasu.
  const reg = await navigator.serviceWorker.register('/sw.js');
  if (reg.active) return reg;
  return Promise.race([navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new ApiError('network')), 8000))]);
}

export function NotificationsDialog({open, onClose}: {open: boolean; onClose: () => void}) {
  const {t} = useI18n();
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const refresh = useCallback(async () => {
    const sub = supported() ? await registration().then(r => r.pushManager.getSubscription()).catch(() => null) : null;
    const s = await post<Status>('/push/status', {endpoint: sub?.endpoint || ''}).catch(() => null);
    setStatus(s ? {...s, subscribed: Boolean(sub && s.subscribed)} : {subscribed: false, kinds: [], devices: 0});
  }, []);
  useEffect(() => {
    if (!open) return;
    setStatus(null);
    void get<{key: string}>('/push/key').then(() => setUnavailable(false), () => setUnavailable(true));
    void refresh();
  }, [open, refresh]);

  const on = Boolean(status?.subscribed);
  const kinds: Kind[] = status?.kinds?.length ? status.kinds : [...KINDS];
  const denied = supported() && Notification.permission === 'denied';
  const message = !supported() ? t(isIOS() && !standalone() ? 'admin.push.ios' : 'admin.push.unsupported')
    : unavailable ? t('admin.push.unavailable') : denied ? t('admin.push.denied') : !status ? t('admin.push.checking')
    : t(on ? 'admin.push.on' : 'admin.push.off', {n: status.devices});

  const save = async (sub: PushSubscription, list: Kind[]) => {
    const json = sub.toJSON();
    await post('/push/subscribe', {endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, kinds: list.length === KINDS.length ? [] : list});
  };
  const run = async (task: () => Promise<string | void>) => {
    setBusy(true);
    try {
      const done = await task();
      if (done) toast(done);
    } catch (e) {
      toast(e instanceof Error && e.message === 'permission' ? t('admin.push.noPermission') : t('admin.err.server_error'), 'error');
    } finally {
      setBusy(false);
      await refresh();
    }
  };
  const toggle = (next: boolean) => run(async () => {
    const reg = await registration();
    if (next) {
      if (await Notification.requestPermission() !== 'granted') throw new Error('permission');
      const {key} = await get<{key: string}>('/push/key');
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(key)});
      await save(sub, kinds);
      return t('admin.push.enabled');
    }
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await post('/push/unsubscribe', {endpoint: sub.endpoint});
      await sub.unsubscribe().catch(() => false);
    }
    return t('admin.push.disabled');
  });
  const setKind = (kind: Kind, value: boolean) => {
    const list = KINDS.filter(k => (k === kind ? value : kinds.includes(k)));
    if (!list.length) return;
    void run(async () => {
      const sub = await (await registration()).pushManager.getSubscription();
      if (sub) await save(sub, list);
    });
  };
  const test = () => run(async () => {
    const r = await post<{delivered: number}>('/push/test');
    return t('admin.push.sent', {n: r.delivered});
  });

  return (
    <Modal open={open} title={t('admin.push.open')} onClose={onClose} sheet="fit" testId="push-dialog">
      <div className="stack">
        <p className="hint" data-testid="push-status">{message}</p>
        <Checkbox checked={on} onChange={v => void toggle(v)} label={t('admin.push.device')}
          disabled={busy || !status || !supported() || denied || unavailable} />
        <div className="field">
          <span className="field-label">{t('admin.push.kinds')}</span>
          {KINDS.map(k => <Checkbox key={k} checked={kinds.includes(k)} onChange={v => setKind(k, v)} label={t(`admin.push.kind.${k}`)} disabled={busy || !on} />)}
        </div>
        <div className="row">
          <Button icon="bell" busy={busy} disabled={!status?.devices || unavailable} onClick={() => void test()} data-testid="push-test">{t('admin.push.test')}</Button>
        </div>
      </div>
    </Modal>
  );
}
