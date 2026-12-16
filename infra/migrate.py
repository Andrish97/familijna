#!/usr/bin/env python3
"""Wersjonowane migracje bazy VerseOn.

Użycie: migrate.py <check|apply> [--dir KATALOG] -- POLECENIE_PSQL...
POLECENIE_PSQL czyta SQL ze stdin i wypisuje wynik bez nagłówków, np.
  psql -X -qAt -v ON_ERROR_STOP=1 -U supabase_admin -d postgres

Zasady:
- pliki NNNN_nazwa.sql, numeracja ciągła od 0001, bez BEGIN/COMMIT (silnik sam otacza transakcją);
- rejestr verseon.schema_migrations z sumą SHA-256; zmiana zastosowanego pliku zatrzymuje pracę;
- każda migracja w osobnej transakcji z blokadą doradczą i lock_timeout, więc błąd nie zostawia połowy zmian;
- check tylko czyta (bez tworzenia rejestru) i wypisuje oczekujące migracje.
"""
import hashlib
import pathlib
import re
import subprocess
import sys

NAME = re.compile(r"^(\d{4})_([a-z0-9_]+)\.sql$")
TX = re.compile(r"^\s*(begin|commit|rollback|start\s+transaction|end)\s*(transaction|work)?\s*;", re.I | re.M)
LOCK = 7_420_001  # klucz blokady doradczej migracji
LEDGER = """CREATE SCHEMA IF NOT EXISTS verseon;
CREATE TABLE IF NOT EXISTS verseon.schema_migrations (
  version integer PRIMARY KEY,
  name text NOT NULL,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  applied_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON verseon.schema_migrations FROM PUBLIC;
"""


class MigrationError(Exception):
    pass


def load(directory):
    """Lista (wersja, nazwa, sha256, sql) posortowana i sprawdzona."""
    out = []
    for path in sorted(pathlib.Path(directory).iterdir()):
        if path.suffix != ".sql":
            continue
        m = NAME.match(path.name)
        if not m:
            raise MigrationError(f"zła nazwa pliku {path.name}")
        raw = path.read_bytes()
        sql = raw.decode("utf-8")
        if TX.search(sql):
            raise MigrationError(f"{path.name}: bez BEGIN/COMMIT, transakcję otwiera silnik")
        if not sql.strip():
            raise MigrationError(f"{path.name}: pusty plik")
        out.append((int(m.group(1)), path.name, hashlib.sha256(raw).hexdigest(), sql))
    for i, (version, name, _, _) in enumerate(out, 1):
        if version != i:
            raise MigrationError(f"numeracja nieciągła przy {name}, oczekiwano {i:04d}")
    return out


def plan(files, applied):
    """applied: lista (wersja, nazwa, sha256). Zwraca oczekujące migracje albo zgłasza rozbieżność."""
    known = {v: (n, h) for v, n, h, _ in files}
    for i, (version, name, sha) in enumerate(sorted(applied), 1):
        if version != i:
            raise MigrationError(f"rejestr nieciągły przy wersji {version}")
        if version not in known:
            raise MigrationError(f"w bazie jest {name}, brak pliku (cofnięty kod?)")
        if known[version] != (name, sha):
            raise MigrationError(f"zastosowany plik {name} został zmieniony; dodaj nową migrację")
    return files[len(applied):]


def literal(text):
    return "'" + text.replace("'", "''") + "'"


class Db:
    def __init__(self, cmd):
        self.cmd = cmd

    def run(self, sql):
        res = subprocess.run(self.cmd, input=sql, capture_output=True, text=True)
        if res.returncode:
            lines = res.stderr.strip().splitlines()
            err = [line for line in lines if "ERROR" in line or "FATAL" in line] or lines[-1:]
            raise MigrationError("psql: " + (err[0] if err else f"kod {res.returncode}"))
        return res.stdout

    def applied(self):
        exists = self.run("SELECT to_regclass('verseon.schema_migrations') IS NOT NULL;").strip()
        if exists != "t":
            return []
        rows = self.run("SELECT version || '|' || name || '|' || sha256 FROM verseon.schema_migrations ORDER BY version;")
        out = []
        for line in rows.splitlines():
            v, n, h = line.split("|")
            out.append((int(v), n, h))
        return out


def migration_sql(version, name, sha, sql):
    return (
        "BEGIN;\n"
        f"SELECT pg_advisory_xact_lock({LOCK});\n"
        "SET LOCAL lock_timeout = '5s';\n"
        f"{sql.rstrip()}\n;\n"
        "RESET ROLE;\n"
        f"INSERT INTO verseon.schema_migrations (version, name, sha256) VALUES ({version}, {literal(name)}, {literal(sha)});\n"
        "COMMIT;\n"
    )


def main(argv):
    if "--" not in argv:
        raise SystemExit(__doc__)
    split = argv.index("--")
    args, cmd = argv[:split], argv[split + 1:]
    if not args or args[0] not in ("check", "apply") or not cmd:
        raise SystemExit(__doc__)
    directory = pathlib.Path(__file__).with_name("migrations")
    if len(args) == 3 and args[1] == "--dir":
        directory = pathlib.Path(args[2])
    elif len(args) != 1:
        raise SystemExit(__doc__)
    db = Db(cmd)
    try:
        files = load(directory)
        pending = plan(files, db.applied())
        print(f"VO MIGRATE pliki {len(files)}, oczekujące {len(pending)}")
        for _, name, _, _ in pending:
            print("VO MIGRATE oczekuje", name)
        if args[0] == "apply":
            if pending:
                db.run(LEDGER)
            for version, name, sha, sql in pending:
                db.run(migration_sql(version, name, sha, sql))
                print("VO OK migracja", name)
            if plan(files, db.applied()):
                raise MigrationError("po migracji nadal są oczekujące")
            print(f"VO OK schemat w wersji {len(files):04d}")
    except MigrationError as e:
        print("VO FAIL migracje:", e)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
