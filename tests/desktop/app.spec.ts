import {test, expect, _electron as electron, type ElectronApplication} from '@playwright/test';
import {existsSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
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
  // Na macOS nazwa jest w systemowym pasku menu, a pasek aplikacji nie pokazuje znaku (ADR-014).
  await expect(win.getByTestId('app-topbar').locator('.brand')).toHaveCount(0);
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
  await win.screenshot({path: 'tests/test-results/desktop-okno.png'});
});

test('ustawienia, dokumenty i kontakt w natywnych oknach nad głównym (jedno okno na rodzaj)', async () => {
  const win = await app.firstWindow();
  const [settings] = await Promise.all([app.waitForEvent('window'), win.getByTestId('settings-open').click()]);
  await expect(settings.getByTestId('tool-window-settings')).toBeVisible();
  expect(settings.url()).toBe('app://verseon/index.html?lang=pl#/okno/settings');
  await win.getByTestId('settings-open').click();
  await win.waitForTimeout(300);
  const [manual] = await Promise.all([app.waitForEvent('window'), win.getByTestId('manual-open').click()]);
  await expect(manual.getByTestId('tool-window-manual')).toContainText('Pierwsze kroki');
  // Polityka w tym samym oknie dokumentów (przełącznik nad spisem).
  await manual.getByTestId('doc-switch').getByText('Prywatność').click();
  await manual.getByTestId('doc-ch-admin').click();
  await expect(manual.getByTestId('tool-window-manual')).toContainText('Administrator danych');
  // Kontakt też w natywnym oknie (systemowe przyciski i X), z przyciskami pod formularzem.
  const [contact] = await Promise.all([app.waitForEvent('window'), win.getByTestId('contact-link').click()]);
  await expect(contact.getByTestId('tool-window-contact').getByTestId('contact-send')).toBeVisible();
  await contact.screenshot({path: 'tests/test-results/desktop-kontakt.png'});
  const info = await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().map(w => ({parent: !!w.getParentWindow()})));
  expect(info.filter(w => w.parent)).toHaveLength(3);
  await contact.close();
  await settings.close();
  await manual.close();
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

test('lokalna baza: plan zostaje po ponownym uruchomieniu, bez sieci i konta (ADR-019)', async () => {
  const win = await app.firstWindow();
  expect(await win.evaluate(() => window.verseon!.data())).toEqual({schemaVersion: 7});
  const plan = {id: '00000000-0000-4000-8000-0000000000aa', name: 'Nabożeństwo próbne', categoryId: null, template: false,
    items: [{id: 'p1', ref: {kind: 'song' as const, songId: 's1'}, skipped: false, start: null, label: 'Pieśń 1'}]};
  await win.evaluate(p => window.verseon!.plans.save(p), plan);
  await expect(win.evaluate(p => window.verseon!.plans.save({...p, name: '   '}), plan)).rejects.toThrow(/invalid_name/);
  await expect(win.evaluate(() => window.verseon!.plans.save('nie plan' as never))).rejects.toThrow(/invalid_item/);
  await app.close();
  // Resztka przerwanego importu (VO-029) znika przy następnym starcie.
  const part = join(userData, 'temp', '00000000-0000-4000-8000-000000000000.part');
  writeFileSync(part, 'połowa pliku');
  const packaged = process.env.VERSEON_APP_PATH;
  app = await electron.launch({
    ...(packaged ? {executablePath: packaged, args: ['--lang=pl-PL']} : {args: [appDir, '--lang=pl-PL']}),
    env: {...process.env, VERSEON_USER_DATA: userData},
  });
  const again = await app.firstWindow();
  expect(await again.evaluate(() => window.verseon!.plans.list(false))).toEqual([plan]);
  expect(existsSync(join(userData, 'database', 'workspace.sqlite'))).toBe(true);
  await expect.poll(() => existsSync(part)).toBe(false);
  for (const d of ['assets/media', 'assets/view-assets', 'assets/protected', 'cache', 'temp', 'backups']) expect(existsSync(join(userData, d))).toBe(true);
});
