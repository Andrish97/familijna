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
  {
    // VO-030: śpiewniki i pieśni (§6, §21.2). Najwyżej cztery wersje językowe wymusza pozycja 0–3 unikalna w pieśni.
    version: 3,
    name: 'piesni',
    sql: `
CREATE TABLE songbooks (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  title TEXT NOT NULL CHECK (length(title) <= 300),
  description TEXT NOT NULL DEFAULT '',
  authors TEXT NOT NULL DEFAULT '',
  edition TEXT NOT NULL DEFAULT '',
  languages TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(languages)),
  license TEXT NOT NULL DEFAULT '',
  read_only INTEGER NOT NULL DEFAULT 0 CHECK (read_only IN (0, 1))
) STRICT;
CREATE TABLE songs (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  songbook_id TEXT NOT NULL REFERENCES songbooks (id) ON DELETE CASCADE,
  number TEXT NOT NULL DEFAULT '' CHECK (length(number) <= 20),
  authors TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE UNIQUE INDEX songs_number_idx ON songs (songbook_id, number) WHERE number <> '';
CREATE TABLE song_versions (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  song_id TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 3),
  language TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(language)) BETWEEN 1 AND 20),
  title TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  translator TEXT NOT NULL DEFAULT '',
  UNIQUE (song_id, position),
  UNIQUE (song_id, language)
) STRICT;
CREATE TABLE song_sections (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  song_id TEXT NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  type TEXT NOT NULL CHECK (type IN ('verse', 'chorus', 'prechorus', 'bridge', 'intro', 'outro', 'other')),
  number INTEGER CHECK (number IS NULL OR number >= 1),
  name TEXT NOT NULL DEFAULT '',
  UNIQUE (song_id, position)
) STRICT;
CREATE TABLE song_section_texts (
  section_id TEXT NOT NULL REFERENCES song_sections (id) ON DELETE CASCADE,
  version_id TEXT NOT NULL REFERENCES song_versions (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  PRIMARY KEY (section_id, version_id)
) STRICT;
`,
  },
  {
    // VO-030: ogłoszenia (§7, §21.2). Treść to dokument JSON zwalidowany w @verseon/core; baza pilnuje JSON, statusu i numeru wersji.
    version: 4,
    name: 'ogloszenia',
    sql: `
CREATE TABLE announcement_categories (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100)
) STRICT;
CREATE TABLE announcements (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 300),
  category_id TEXT REFERENCES announcement_categories (id) ON DELETE SET NULL,
  doc TEXT NOT NULL CHECK (json_valid(doc) AND json_extract(doc, '$.type') = 'doc'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX announcements_recent_idx ON announcements (updated_at DESC);
CREATE INDEX announcements_category_idx ON announcements (category_id);
`,
  },
  {
    // VO-030: multimedia (§8.1). Folder nie ma rodzica, więc drzewo ma najwyżej jeden poziom; wpis wskazuje plik magazynu (VO-029).
    version: 5,
    name: 'multimedia',
    sql: `
CREATE TABLE media_folders (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  root TEXT NOT NULL CHECK (root IN ('local', 'cloud')),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 255),
  sort_by TEXT NOT NULL DEFAULT 'name' CHECK (sort_by IN ('name', 'date', 'type', 'size')),
  sort_dir TEXT NOT NULL DEFAULT 'asc' CHECK (sort_dir IN ('asc', 'desc')),
  UNIQUE (id, root)
) STRICT;
CREATE UNIQUE INDEX media_folders_name_idx ON media_folders (root, lower(trim(name)));
CREATE TABLE media_items (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  root TEXT NOT NULL CHECK (root IN ('local', 'cloud')),
  folder_id TEXT,
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 255),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video', 'audio', 'pdf', 'slides', 'other')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (folder_id, root) REFERENCES media_folders (id, root) ON DELETE RESTRICT
) STRICT;
CREATE INDEX media_items_folder_idx ON media_items (root, folder_id);
`,
  },
  {
    // VO-030: plany (§9). Pozycja to referencja JSON do trwałego ID źródła; baza pilnuje znanych rodzajów i kolejności.
    // ADR-019: bez ekranu projektów, więc tabela projects znika razem z pierwszymi tabelami planów.
    version: 6,
    name: 'plany',
    sql: `
DROP INDEX projects_opened_idx;
DROP TABLE projects;
CREATE TABLE plan_categories (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100)
) STRICT;
CREATE TABLE plans (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  category_id TEXT REFERENCES plan_categories (id) ON DELETE SET NULL,
  template INTEGER NOT NULL DEFAULT 0 CHECK (template IN (0, 1))
) STRICT;
CREATE INDEX plans_category_idx ON plans (category_id);
CREATE TABLE plan_items (
  plan_id TEXT NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 100),
  ref TEXT NOT NULL CHECK (json_valid(ref) AND json_extract(ref, '$.kind') IN ('bible', 'song', 'announcement', 'media', 'media-folder')),
  skipped INTEGER NOT NULL DEFAULT 0 CHECK (skipped IN (0, 1)),
  start INTEGER CHECK (start IS NULL OR start >= 0),
  label TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (plan_id, position),
  UNIQUE (plan_id, id)
) STRICT;
`,
  },
  {
    // VO-030: Biblia (§5, ADR-012). Wydania, tekst wersetów (klucz OSIS) i mapa na wzorzec `org` jako grupy w kolejności wydania.
    version: 7,
    name: 'biblia',
    sql: `
CREATE TABLE bible_editions (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 100),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  abbreviation TEXT NOT NULL CHECK (length(trim(abbreviation)) BETWEEN 1 AND 20),
  language TEXT NOT NULL CHECK (length(trim(language)) BETWEEN 1 AND 20),
  license TEXT NOT NULL DEFAULT '',
  read_only INTEGER NOT NULL DEFAULT 0 CHECK (read_only IN (0, 1))
) STRICT;
CREATE TABLE bible_verses (
  edition_id TEXT NOT NULL REFERENCES bible_editions (id) ON DELETE CASCADE,
  book TEXT NOT NULL CHECK (length(book) BETWEEN 2 AND 8),
  chapter INTEGER NOT NULL CHECK (chapter >= 1),
  verse INTEGER NOT NULL CHECK (verse >= 1),
  text TEXT NOT NULL,
  PRIMARY KEY (edition_id, book, chapter, verse)
) STRICT, WITHOUT ROWID;
CREATE TABLE bible_mapping_groups (
  edition_id TEXT NOT NULL REFERENCES bible_editions (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  local TEXT NOT NULL CHECK (json_valid(local) AND json_array_length(local) >= 1),
  org TEXT NOT NULL CHECK (json_valid(org)),
  status TEXT NOT NULL CHECK (status IN ('exact', 'split', 'merged', 'approximate', 'unresolved', 'manually_verified')),
  PRIMARY KEY (edition_id, position)
) STRICT;
`,
  },
];
