// Migracje lokalnej bazy desktopu (§16.1). Każda wersja raz, w transakcji, z sumą SHA-256 w rejestrze.
// Zastosowanej migracji nie wolno zmieniać: poprawka to kolejna wersja (jak w infra/migrations serwera).
export interface Migration {version: number; name: string; sql: string}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'podstawa',
    sql: `
CREATE TABLE settings (
  key TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 100),
  value TEXT NOT NULL CHECK (json_valid(value)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE TABLE projects (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  opened_at TEXT
) STRICT;
CREATE INDEX projects_opened_idx ON projects (opened_at DESC);
-- Pliki w zarządzanym magazynie (assets/...), nie w bazie: ścieżka względna, rozmiar i suma.
CREATE TABLE assets (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  kind TEXT NOT NULL CHECK (kind IN ('media', 'view-asset', 'protected')),
  path TEXT NOT NULL UNIQUE CHECK (path NOT LIKE '/%' AND path NOT LIKE '%..%'),
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size INTEGER NOT NULL CHECK (size >= 0),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX assets_sha_idx ON assets (sha256);
`,
  },
  {
    // VO-029: magazyn plików. Nazwa pliku przy imporcie i powiązania (plan, widok, ogłoszenie…) do ostrzeżenia przy usuwaniu.
    version: 2,
    name: 'magazyn-plikow',
    sql: `
ALTER TABLE assets ADD COLUMN name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 255);
CREATE TABLE asset_links (
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'plan', 'view', 'announcement', 'song', 'media')),
  owner_id TEXT NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 100),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (asset_id, owner_kind, owner_id)
) STRICT;
CREATE INDEX asset_links_owner_idx ON asset_links (owner_kind, owner_id);
`,
  },
];
