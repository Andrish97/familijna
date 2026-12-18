import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {MIGRATIONS} from './migrations';
import {DIRS, Workspace, WorkspaceError} from './workspace';

const roots: string[] = [];
const root = () => { const d = mkdtempSync(join(tmpdir(), 'verseon-ws-')); roots.push(d); return d; };
afterEach(() => { for (const d of roots.splice(0)) rmSync(d, {recursive: true, force: true}); });

describe('lokalne dane desktopu (§16.1)', () => {
  it('zakłada katalogi i bazę, migracje raz, projekt zostaje po ponownym otwarciu', () => {
    const dir = root();
    const ws = Workspace.open(dir);
    for (const d of DIRS) expect(existsSync(join(dir, d))).toBe(true);
    expect(ws.file).toBe(join(dir, 'database', 'workspace.sqlite'));
    expect(ws.schemaVersion()).toBe(MIGRATIONS.length);
    const p = ws.createProject('  Nabożeństwo niedzielne  ');
    expect(p.name).toBe('Nabożeństwo niedzielne');
    ws.close();
    const again = Workspace.open(dir);
    expect(again.schemaVersion()).toBe(MIGRATIONS.length);
    expect(again.listProjects().map(x => x.id)).toEqual([p.id]);
    expect(again.openProject(p.id).opened_at).toBeTruthy();
    again.close();
  });

  it('kolejna migracja w transakcji: błąd cofa całość, poprawna wchodzi', () => {
    const dir = root();
    Workspace.open(dir).close();
    const next = MIGRATIONS.length + 1;
    const bad = [...MIGRATIONS, {version: next, name: 'zla', sql: 'CREATE TABLE t2 (a INTEGER); SELECT * FROM brak_tabeli;'}];
    expect(() => Workspace.open(dir, bad)).toThrow(WorkspaceError);
    const ws = Workspace.open(dir);
    expect(ws.schemaVersion()).toBe(MIGRATIONS.length);
    expect(ws.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 't2'").get()).toEqual({n: 0});
    ws.close();
    const good = Workspace.open(dir, [...MIGRATIONS, {version: next, name: 'dobra', sql: 'CREATE TABLE t2 (a INTEGER) STRICT;'}]);
    expect(good.schemaVersion()).toBe(next);
    good.close();
  });

  it('starsza aplikacja nie otwiera nowszej bazy, zmieniona migracja zatrzymuje start', () => {
    const dir = root();
    Workspace.open(dir, [...MIGRATIONS, {version: MIGRATIONS.length + 1, name: 'nowa', sql: 'CREATE TABLE t2 (a INTEGER) STRICT;'}]).close();
    expect(() => Workspace.open(dir)).toThrow(/database_newer/);
    const dir2 = root();
    Workspace.open(dir2).close();
    expect(() => Workspace.open(dir2, [{...MIGRATIONS[0]!, sql: MIGRATIONS[0]!.sql + '\n-- zmiana'}, ...MIGRATIONS.slice(1)])).toThrow(/migration_changed/);
  });

  it('więzy: nazwa projektu, JSON ustawień, ścieżka assetu bez wyjścia z katalogu', () => {
    const ws = Workspace.open(root());
    expect(() => ws.createProject('   ')).toThrow(/invalid_name/);
    expect(() => ws.openProject('brak')).toThrow(/not_found/);
    expect(() => ws.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('a', 'nie-json')).toThrow();
    const ins = ws.db.prepare('INSERT INTO assets (id, kind, path, size, sha256) VALUES (?, ?, ?, ?, ?)');
    expect(() => ins.run(crypto.randomUUID(), 'media', '../poza.mp4', 1, 'a'.repeat(64))).toThrow();
    ins.run(crypto.randomUUID(), 'media', 'assets/media/film.mp4', 1, 'a'.repeat(64));
    expect(() => ws.transaction(() => { ws.createProject('W transakcji'); throw new Error('przerwij'); })).toThrow('przerwij');
    expect(ws.listProjects()).toHaveLength(0);
    ws.close();
  });
});
