import {test, expect, _electron as electron, type ElectronApplication} from '@playwright/test';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const appDir = resolve(__dirname, '../../apps/desktop');
let app: ElectronApplication;
let userData: string;

test.beforeAll(async () => {
  userData = mkdtempSync(join(tmpdir(), 'verseon-e2e-'));
  // VERSEON_APP_PATH: rozpakowana paczka z electron-builder --dir; domyślnie dist z buildu.
  const packaged = process.env.VERSEON_APP_PATH;
  // --lang ustala język interfejsu niezależnie od systemu maszyny testowej.
  app = await electron.launch({
    ...(packaged ? {executablePath: packaged, args: ['--lang=pl-PL']} : {args: [appDir, '--lang=pl-PL']}),
    env: {...process.env, VERSEON_USER_DATA: userData},
  });
});

test.afterAll(async () => {
  await app?.close();
  rmSync(userData, {recursive: true, force: true});
});

test('okno startuje z interfejsem i bezpiecznymi ustawieniami', async () => {
  const win = await app.firstWindow();
  await expect(win.locator('.brand')).toHaveText('VerseOn');
  await expect(win.getByTestId('channel')).toHaveText(/Wersja testowa|Wersja stabilna/);
  expect(win.url()).toBe('app://verseon/index.html');
  const prefs = await app.evaluate(({BrowserWindow}) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    const wc = w.webContents as unknown as {getLastWebPreferences(): Record<string, unknown>};
    const p = wc.getLastWebPreferences();
    return {contextIsolation: p.contextIsolation, sandbox: p.sandbox, nodeIntegration: p.nodeIntegration};
  });
  expect(prefs).toEqual({contextIsolation: true, sandbox: true, nodeIntegration: false});
  expect(await win.evaluate(() => typeof (globalThis as {require?: unknown}).require)).toBe('undefined');
});

test('preload udostępnia ekrany i wersję', async () => {
  const win = await app.firstWindow();
  await expect(win.getByTestId('displays')).toContainText(/ekr\./);
  await expect(win.getByTestId('version')).toContainText('v0.');
  const displays = await win.evaluate(() => window.verseon!.displays());
  expect(displays.length).toBeGreaterThan(0);
  expect(displays.filter(d => d.primary)).toHaveLength(1);
  expect(await win.evaluate(() => [typeof window.verseon!.login, typeof window.verseon!.cancelLogin])).toEqual(['function', 'function']);
});

test('blokuje nawigację poza aplikację i ścieżki spoza paczki', async () => {
  const win = await app.firstWindow();
  await win.evaluate(() => { window.location.href = 'https://example.com/'; });
  await win.waitForTimeout(500);
  expect(win.url()).toBe('app://verseon/index.html');
  const status = await win.evaluate(() => fetch('app://verseon/..%2f..%2fpackage.json').then(r => r.status));
  expect(status).toBe(404);
});

test('dane w katalogu testowym, nie w profilu użytkownika', async () => {
  expect(await app.evaluate(({app}) => app.getPath('userData'))).toBe(userData);
});

test('lokalna baza: projekt zostaje po ponownym uruchomieniu, bez sieci i konta', async () => {
  const win = await app.firstWindow();
  expect(await win.evaluate(() => window.verseon!.data())).toEqual({schemaVersion: 1});
  const created = await win.evaluate(() => window.verseon!.projects.create('Nabożeństwo próbne'));
  expect(created.name).toBe('Nabożeństwo próbne');
  await expect(win.evaluate(() => window.verseon!.projects.create('   '))).rejects.toThrow(/invalid_name/);
  await app.close();
  const packaged = process.env.VERSEON_APP_PATH;
  app = await electron.launch({
    ...(packaged ? {executablePath: packaged, args: ['--lang=pl-PL']} : {args: [appDir, '--lang=pl-PL']}),
    env: {...process.env, VERSEON_USER_DATA: userData},
  });
  const again = await app.firstWindow();
  const list = await again.evaluate(() => window.verseon!.projects.list());
  expect(list.map(p => [p.id, p.name])).toEqual([[created.id, 'Nabożeństwo próbne']]);
  expect(existsSync(join(userData, 'database', 'workspace.sqlite'))).toBe(true);
  for (const d of ['assets/media', 'assets/view-assets', 'assets/protected', 'cache', 'temp', 'backups']) expect(existsSync(join(userData, d))).toBe(true);
});
