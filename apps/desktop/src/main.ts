import {app, BrowserWindow, ipcMain, net, protocol, screen, session, shell} from 'electron';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {channelConfig, type DisplayInfo} from '@verseon/core';
import {contentType, resolveAppPath} from './protocol';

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

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#050914',
    title: config.productName,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  void win.loadURL(`${APP_ORIGIN}/index.html`);
  return win;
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
  ipcMain.handle('app:info', () => ({channel: config.channel, version: app.getVersion(), platform: process.platform}));
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
