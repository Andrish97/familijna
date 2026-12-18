import {app, BrowserWindow, dialog, ipcMain, net, protocol, screen, session, shell} from 'electron';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {channelConfig, TOOL_WINDOWS, type DesktopLoginResult, type DisplayInfo, type Plan, type ToolWindow} from '@verseon/core';
import {startLoopbackLogin, type LoopbackLogin} from './auth/loopback';
import {contentType, resolveAppPath} from './protocol';
import {Workspace} from './data/workspace';
import {cleanupAssets} from './data/assets';
import {SqlitePlanRepository} from './data/plans';

const config = channelConfig(__VERSEON_CHANNEL__);
const APP_ORIGIN = 'app://verseon';

// Osobne dane dla kanału testowego i stabilnego. Testy automatyczne podają własny katalog.
app.setName(config.productName);
app.setPath('userData', process.env.VERSEON_USER_DATA || join(app.getPath('appData'), config.productName));

protocol.registerSchemesAsPrivileged([
  {scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true, corsEnabled: false}},
]);

if (!app.requestSingleInstanceLock()) app.quit();

function listDisplays(): DisplayInfo[] {
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map(d => ({
    id: d.id,
    label: d.label,
    primary: d.id === primary,
    bounds: d.bounds,
    scaleFactor: d.scaleFactor,
  }));
}

let pending: LoopbackLogin | null = null;
/** Logowanie w przeglądarce systemowej: strona kanału, powrót na 127.0.0.1, wymiana refresh tokenu na nową sesję. */
async function browserLogin(lang: string): Promise<DesktopLoginResult> {
  if (pending) return {ok: false, error: 'login_busy'};
  const login = await startLoopbackLogin(config.siteUrl, ['pl', 'en', 'uk'].includes(lang) ? lang : 'pl');
  pending = login;
  try {
    await shell.openExternal(login.url);
    const refresh = await login.result;
    const res = await net.fetch(`${config.apiUrl}/auth/v1/token?grant_type=refresh_token`, {method: 'POST',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({refresh_token: refresh})});
    if (!res.ok) return {ok: false, error: res.status >= 500 || res.status === 0 ? 'network' : 'invalid_session'};
    const s = await res.json() as {access_token?: string; refresh_token?: string; expires_in?: number; expires_at?: number};
    if (!s.access_token || !s.refresh_token) return {ok: false, error: 'invalid_session'};
    const [win] = BrowserWindow.getAllWindows();
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    return {ok: true, session: {access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at}};
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return {ok: false, error: m === 'login_timeout' || m === 'login_cancelled' ? m : 'network'};
  } finally {
    pending = null;
  }
}

/** Pasek aplikacji jest paskiem tytułu okna (ADR-009, ADR-014): macOS przyciski w lewym rogu, Windows i Linux nakładka systemowa. */
const titleBar = () => (process.platform === 'darwin'
  ? {titleBarStyle: 'hiddenInset' as const}
  : {titleBarStyle: 'hidden' as const, titleBarOverlay: {color: '#050914', symbolColor: '#e8edf7', height: 40}});
const webPreferences = () => ({
  preload: join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  spellcheck: false,
});

let mainWindow: BrowserWindow | null = null;
function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 580,
    backgroundColor: '#050914',
    title: config.productName,
    ...titleBar(),
    show: false,
    webPreferences: webPreferences(),
  });
  mainWindow = win;
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  win.once('ready-to-show', () => win.show());
  void win.loadURL(`${APP_ORIGIN}/index.html`);
  return win;
}

/** Ustawienia, dokumenty (instrukcja z polityką i regulaminem) i kontakt jako natywne okna nad głównym (jedno okno na rodzaj). Ta sama paczka, widok #/okno/<rodzaj>. */
const toolWindows = new Map<ToolWindow, BrowserWindow>();
function openToolWindow(kind: ToolWindow, lang: string) {
  const open = toolWindows.get(kind);
  if (open && !open.isDestroyed()) { open.focus(); return; }
  const win = new BrowserWindow({
    parent: mainWindow ?? undefined,
    width: kind === 'manual' ? 1040 : 640,
    height: kind === 'manual' ? 720 : kind === 'contact' ? 540 : 560,
    minWidth: 480,
    minHeight: 400,
    backgroundColor: '#050914',
    title: config.productName,
    ...titleBar(),
    show: false,
    webPreferences: webPreferences(),
  });
  toolWindows.set(kind, win);
  win.on('closed', () => toolWindows.delete(kind));
  win.once('ready-to-show', () => win.show());
  void win.loadURL(`${APP_ORIGIN}/index.html?lang=${['pl', 'en', 'uk'].includes(lang) ? lang : 'pl'}#/okno/${kind}`);
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN + '/')) event.preventDefault();
  });
  contents.setWindowOpenHandler(({url}) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return {action: 'deny'};
  });
});

app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

void app.whenReady().then(() => {
  // Lokalne dane (§16.1) w katalogu danych kanału: bez internetu i bez konta. Błąd bazy zatrzymuje start z komunikatem.
  let workspace: Workspace;
  try {
    workspace = Workspace.open(app.getPath('userData'));
  } catch (e) {
    dialog.showErrorBox('VerseOn', `Nie można otworzyć danych aplikacji (${(e as Error).message}).`);
    app.exit(1);
    return;
  }
  // Magazyn plików (VO-029): resztki przerwanych importów znikają w tle, nie opóźniając startu.
  void cleanupAssets(workspace).catch(() => null);
  app.on('will-quit', () => workspace.close());
  ipcMain.handle('data:info', () => ({schemaVersion: workspace.schemaVersion()}));
  // Plany (ADR-019): dane z interfejsu są niezaufane, więc kształt sprawdza adapter (validatePlan) i więzy bazy.
  const plans = new SqlitePlanRepository(workspace);
  ipcMain.handle('plans:list', (_e, template: unknown) => plans.listPlans({template: template === true}));
  ipcMain.handle('plans:get', (_e, id: unknown) => plans.getPlan(String(id ?? '')));
  ipcMain.handle('plans:save', (_e, plan: unknown) => plans.savePlan(plan as Plan));
  const webRoot = join(__dirname, 'web');
  protocol.handle('app', async request => {
    const file = resolveAppPath(webRoot, request.url);
    if (!file) return new Response(null, {status: 404});
    const response = await net.fetch(pathToFileURL(file).href);
    if (!response.ok) return new Response(null, {status: 404});
    return new Response(response.body, {headers: {'Content-Type': contentType(file), 'X-Content-Type-Options': 'nosniff'}});
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ipcMain.handle('displays:list', () => listDisplays());
  ipcMain.handle('window:open', (_e, kind: unknown, lang: unknown) => {
    if (!(TOOL_WINDOWS as readonly string[]).includes(String(kind))) throw new Error('Nieznane okno');
    openToolWindow(kind as ToolWindow, String(lang || 'pl'));
  });
  ipcMain.handle('auth:browser-login', (_e, lang: unknown) => browserLogin(String(lang || 'pl')));
  ipcMain.handle('auth:browser-cancel', () => { pending?.cancel(); });
  ipcMain.handle('app:info', () => ({channel: config.channel, version: app.getVersion(), platform: process.platform}));
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
