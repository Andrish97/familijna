# Etap C · fundament

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Silniki pracy](../silniki.md) · [ADR-008](../decyzje/008-desktop-electron.md) · [ADR-009](../decyzje/009-wyglad.md)

Cel z §§16–17 i 20–23 specyfikacji 1.6. Modele, lokalna baza SQLite z migracjami, adaptery plików, wspólny interfejs, lokalne API i silnik testów. Próba odbiorowa: czysta instalacja desktopowa bez internetu i konta otwiera projekt po restarcie, a web działa niezależnie.

| ID | Zakres | Stan |
|---|---|---|
| VO-027 | §16.1 · lokalna baza SQLite w procesie głównym desktopu: katalogi danych, migracje z rejestrem sum, transakcje, projekty | w toku (2026-12-17): baza, migracja 1, most `projects` i test restartu zielone lokalnie |
| VO-028 | Ekran projektów w interfejsie: lista, nowy projekt, ostatnio otwarty po starcie | planowane |
| VO-029 | Magazyn plików (§16.1): import do `assets/`, suma SHA-256, sprzątanie częściowych zapisów, ostrzeżenie przy usuwaniu używanego pliku | planowane |
| VO-030 | Modele domeny i kontrakty repozytoriów wspólne dla SQLite i PostgreSQL (§§17, 20) | planowane |
| VO-031 | Lokalne API i WebSocket dla LAN (§20), czysta instalacja offline na trzech systemach w CI | planowane |

## VO-027 · lokalna baza

- **Silnik:** wbudowany `node:sqlite` z Electrona (Node 22), bez modułów natywnych. Nie trzeba budować pod trzy systemy, a CI desktopu sprawdza go na Ubuntu, Windows i macOS.
- **Układ danych** w katalogu danych kanału (`userData`), według §16.1: `database/workspace.sqlite`, `assets/media`, `assets/view-assets`, `assets/protected`, `cache`, `temp`, `backups`.
- **Migracje** (`apps/desktop/src/data/migrations.ts`): każda wersja w transakcji, rejestr `schema_migrations` z sumą SHA-256. Zmieniona zastosowana migracja zatrzymuje start (`migration_changed`). Starsza aplikacja na nowszej bazie też (`database_newer`), żeby nie zniszczyć danych po powrocie do poprzedniego wydania. Błąd migracji cofa całość.
- **Schemat 1:** `settings` (JSON), `projects`, `assets` (metadane pliku, ścieżka względna bez wyjścia z katalogu, suma). Tabele `STRICT`, WAL, klucze obce.
- **Most:** `window.verseon.data()` (wersja schematu) i `projects.list/create/open`. Wejście sprawdza proces główny.
- **Testy:** `workspace.test.ts` (Vitest: katalogi, ponowne otwarcie, cofnięcie złej migracji, ochrona przed starszą aplikacją, więzy) i smoke Electron „lokalna baza: projekt zostaje po ponownym uruchomieniu, bez sieci i konta”.
