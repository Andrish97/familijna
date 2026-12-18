// Rozstrzyganie kodu ze strony „Podłącz” (ADR-017) przez funkcję serwera kanału (`/functions/v1/connect/resolve`):
// limity nieudanych prób liczy serwer (10 na 10 minut z adresu, 200 na godzinę łącznie, potem CAPTCHA).
// Poza produkcją serwer zna dwa kody pokazowe: 111111 ekran i 222222 pilot. LAN rozstrzygnie desktop (VO-031).
import {fn} from '../account/api';

export type DeviceType = 'output' | 'remote';
export type Resolved =
  | {ok: true; type: DeviceType; label: string; owner: string; key: string}
  | {ok: false; error: 'not_found' | 'rate_limited' | 'captcha' | 'network'};

export async function resolveCode(code: string, captchaToken = ''): Promise<Resolved> {
  const r = await fn<{type?: string; label?: string; owner?: string; key?: string}>('/connect/resolve',
    captchaToken ? {code, captcha_token: captchaToken} : {code});
  const d = r.data;
  if (r.ok && (d.type === 'output' || d.type === 'remote') && typeof d.key === 'string') {
    return {ok: true, type: d.type, label: String(d.label ?? ''), owner: String(d.owner ?? ''), key: d.key};
  }
  if (d.error === 'not_found' || d.error === 'rate_limited') return {ok: false, error: d.error};
  if (d.error === 'captcha_required' || d.error === 'captcha_failed') return {ok: false, error: 'captcha'};
  return {ok: false, error: 'network'};
}
