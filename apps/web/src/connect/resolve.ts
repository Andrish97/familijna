// Rozstrzyganie kodu ze strony „Podłącz” (ADR-017). Zalążek z danymi testowymi: dwa stałe kody pokazują oba typy
// urządzeń. Następny krok ADR-017 zastąpi go funkcją serwera (Global) z limitami prób; LAN rozstrzygnie desktop.
// Do tego czasu limit nieudanych prób liczymy tu tak samo jak serwer: 10 na 10 minut.

export type DeviceType = 'output' | 'remote';
export type Resolved =
  | {ok: true; type: DeviceType; label: string; owner: string}
  | {ok: false; error: 'not_found' | 'rate_limited' | 'network'};

/** Kody testowe zalążka (bez znaczenia poza nim). */
export const DEMO_CODES: Record<string, {type: DeviceType; label: string; owner: string}> = {
  '111111': {type: 'output', label: 'Demo · Wyjście 1', owner: 'demo'},
  '222222': {type: 'remote', label: 'Demo · Pilot', owner: 'demo'},
};

const MAX_FAILS = 10;
const WINDOW_MS = 10 * 60_000;
let fails: number[] = [];

export async function resolveCode(code: string, now = Date.now()): Promise<Resolved> {
  fails = fails.filter(t => now - t < WINDOW_MS);
  if (fails.length >= MAX_FAILS) return {ok: false, error: 'rate_limited'};
  const hit = DEMO_CODES[code];
  if (hit) return {ok: true, ...hit};
  fails.push(now);
  return {ok: false, error: 'not_found'};
}
