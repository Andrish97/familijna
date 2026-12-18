// Lokalne dane aplikacji desktopowej (§16.1): katalogi danych, baza SQLite (node:sqlite z Electrona, bez modułów natywnych),
// wersjonowane migracje z rejestrem sum, transakcje i ochrona przed starszą aplikacją na nowszej bazie.
import {createHash, randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {MIGRATIONS, type Migration} from './migrations';

/** Układ katalogu danych z §16.1 (ApplicationData). */
export const DIRS = ['database', 'assets/media', 'assets/view-assets', 'assets/protected', 'cache', 'temp', 'backups'];

export interface ProjectRow {id: string; name: string; created_at: string; updated_at: string; opened_at: string | null}

export class WorkspaceError extends Error {
  constructor(public code: 'database_newer' | 'migration_changed' | 'migration_failed' | 'invalid_name' | 'not_found' | 'asset_in_use' | 'invalid_file', detail = '') {
    super(code + (detail ? ': ' + detail : ''));
  }
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export class Workspace {
  readonly db: DatabaseSync;
  readonly file: string;

  private constructor(readonly root: string, migrations: Migration[]) {
    for (const d of DIRS) mkdirSync(join(root, d), {recursive: true});
    this.file = join(root, 'database', 'workspace.sqlite');
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
    this.migrate(migrations);
  }

  /** Otwiera (i zakłada przy pierwszym uruchomieniu) dane w katalogu root. */
  static open(root: string, migrations: Migration[] = MIGRATIONS): Workspace {
    return new Workspace(root, migrations);
  }

  /** Funkcja w jednej transakcji: błąd cofa wszystkie zmiany. */
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  private migrate(migrations: Migration[]): void {
    this.db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))) STRICT`);
    const applied = this.db.prepare('SELECT version, name, checksum FROM schema_migrations ORDER BY version').all() as
      {version: number; name: string; checksum: string}[];
    const known = new Map(migrations.map(m => [m.version, m]));
    const latest = Math.max(0, ...migrations.map(m => m.version));
    for (const row of applied) {
      if (row.version > latest) throw new WorkspaceError('database_newer', `baza w wersji ${row.version}, aplikacja zna ${latest}`);
      const m = known.get(row.version);
      if (!m || sha(m.sql) !== row.checksum) throw new WorkspaceError('migration_changed', String(row.version));
    }
    const done = new Set(applied.map(r => r.version));
    for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
      if (done.has(m.version)) continue;
      try {
        this.transaction(() => {
          this.db.exec(m.sql);
          this.db.prepare('INSERT INTO schema_migrations (version, name, checksum) VALUES (?, ?, ?)').run(m.version, m.name, sha(m.sql));
        });
      } catch (e) {
        throw new WorkspaceError('migration_failed', `${m.version} ${(e as Error).message}`);
      }
    }
  }

  schemaVersion(): number {
    return Number((this.db.prepare('SELECT coalesce(max(version), 0) AS v FROM schema_migrations').get() as {v: number}).v);
  }

  listProjects(): ProjectRow[] {
    return this.db.prepare('SELECT id, name, created_at, updated_at, opened_at FROM projects ORDER BY coalesce(opened_at, created_at) DESC, name')
      .all() as unknown as ProjectRow[];
  }

  createProject(name: string): ProjectRow {
    const clean = String(name ?? '').trim();
    if (!clean || clean.length > 200) throw new WorkspaceError('invalid_name');
    const id = randomUUID();
    this.db.prepare('INSERT INTO projects (id, name) VALUES (?, ?)').run(id, clean);
    return this.openProject(id);
  }

  /** Oznacza projekt jako ostatnio otwarty i zwraca go. */
  openProject(id: string): ProjectRow {
    const r = this.db.prepare("UPDATE projects SET opened_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(String(id));
    if (!r.changes) throw new WorkspaceError('not_found');
    return this.db.prepare('SELECT id, name, created_at, updated_at, opened_at FROM projects WHERE id = ?').get(String(id)) as unknown as ProjectRow;
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}
