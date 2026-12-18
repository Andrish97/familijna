// Logowanie w małym oknie (ADR-018). Pod formularzem okna `login` stoi widok WebContentsView ze stroną kanału
// `/xx/desktop-captcha/` (sam widżet Turnstile). Widok ma osobną sesję w pamięci, sandbox, brak preloadu i mostu,
// nawigację tylko w tej stronie i zablokowane nowe okna. Jedyny kanał do aplikacji to fragment adresu `#token=…`
// (did-navigate-in-page), sprawdzany przez captchaToken. Token zna tylko proces główny i zużywa go przy jednej próbie.
import {BrowserWindow, WebContentsView, net, session} from 'electron';
import {captchaToken, type DesktopLoginResult} from '@verseon/core';

const PARTITION = 'verseon-captcha';
type State = {win: BrowserWindow; view: WebContentsView; token: string | null; reload: () => void};
let current: State | null = null;

/** Widok CAPTCHA w oknie logowania; znika razem z oknem. */
export function attachCaptcha(win: BrowserWindow, site: string, lang: string, theme: string) {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionRequestHandler((_wc, _p, callback) => callback(false));
  const view = new WebContentsView({webPreferences: {partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, spellcheck: false}});
  view.setBackgroundColor('#00000000');
  view.setBounds({x: 0, y: 0, width: 0, height: 0});
  win.contentView.addChildView(view);
  const wc = view.webContents;
  const url = `${site}/${lang}/desktop-captcha/?action=login&theme=${theme === 'light' ? 'light' : 'dark'}`;
  const state: State = {win, view, token: null, reload: () => void wc.loadURL(url)};
  current = state;
  wc.on('will-navigate', e => e.preventDefault());
  wc.setWindowOpenHandler(() => ({action: 'deny'}));
  wc.on('did-navigate-in-page', (_e, u) => {
    state.token = captchaToken(u, site);
    if (!win.isDestroyed()) win.webContents.send('login:captcha', Boolean(state.token));
  });
  win.on('closed', () => { if (current === state) current = null; wc.close(); });
  state.reload();
}

const fromLoginWindow = (sender: Electron.WebContents) => (current && !current.win.isDestroyed() && current.win.webContents === sender ? current : null);

/** Czy okno logowania ma teraz token (bez ujawniania go). */
export const captchaReady = (sender: Electron.WebContents) => Boolean(fromLoginWindow(sender)?.token);

/** Miejsce widoku pod formularzem (piksele CSS okna). */
export function placeCaptcha(sender: Electron.WebContents, rect: unknown) {
  const s = fromLoginWindow(sender);
  const r = rect as {x?: unknown; y?: unknown; width?: unknown; height?: unknown} | null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(4000, Math.round(v))) : 0);
  if (s && r) s.view.setBounds({x: n(r.x), y: n(r.y), width: n(r.width), height: n(r.height)});
}

/** Logowanie hasłem z tokenem widoku: funkcja kont kanału (ta sama co na stronie), token jednorazowy. */
export async function passwordLogin(sender: Electron.WebContents, api: string, login: unknown, password: unknown): Promise<DesktopLoginResult> {
  const s = fromLoginWindow(sender);
  if (!s) return {ok: false, error: 'request_failed'};
  const token = s.token;
  if (!token) return {ok: false, error: 'captcha_required'};
  s.token = null;
  s.win.webContents.send('login:captcha', false);
  s.reload();
  try {
    const res = await net.fetch(`${api}/functions/v1/auth/login`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({login: String(login ?? '').slice(0, 320), password: String(password ?? '').slice(0, 1024), captcha_token: token})});
    const data = await res.json().catch(() => ({})) as {error?: string; session?: {access_token?: string; refresh_token?: string; expires_in?: number; expires_at?: number}};
    const sess = data.session;
    if (res.ok && sess?.access_token && sess.refresh_token) {
      return {ok: true, session: {access_token: sess.access_token, refresh_token: sess.refresh_token, expires_in: sess.expires_in, expires_at: sess.expires_at}};
    }
    return {ok: false, error: data.error || (res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'auth_unavailable' : 'request_failed')};
  } catch {
    return {ok: false, error: 'network'};
  }
}
