# Etap C · fundament

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Silniki pracy](../silniki.md) · [ADR-008](../decyzje/008-desktop-electron.md) · [ADR-009](../decyzje/009-wyglad.md)

Cel z §§16–17 i 20–23 specyfikacji 1.6. Modele, lokalna baza SQLite z migracjami, adaptery plików, wspólny interfejs, lokalne API i silnik testów. Próba odbiorowa: czysta instalacja desktopowa bez internetu i konta otwiera projekt po restarcie, a web działa niezależnie.

| ID | Zakres | Stan |
|---|---|---|
| VO-027 | §16.1 · lokalna baza SQLite w procesie głównym desktopu: katalogi danych, migracje z rejestrem sum, transakcje, projekty | w toku (2026-12-17): baza, migracja 1, most `projects` i test restartu zielone lokalnie |
| VO-028 | Ekran projektów w interfejsie: lista, nowy projekt, ostatnio otwarty po starcie | wstrzymane: [ADR-019](../decyzje/019-bez-ekranu-projektow.md) proponuje jedną przestrzeń bez ekranu projektów (specyfikacja nie zna projektów), czeka na właściciela |
| VO-029 | Magazyn plików (§16.1): import do `assets/`, suma SHA-256, sprzątanie częściowych zapisów, ostrzeżenie przy usuwaniu używanego pliku | w toku (2026-12-18): magazyn w procesie głównym, migracja 2, testy zielone; zostaje interfejs w module Multimedia (most `assets` razem z nim) |
| VO-030 | Modele domeny i kontrakty repozytoriów wspólne dla SQLite i PostgreSQL (§§17, 20) | w toku (2026-12-18): pieśni i śpiewniki (model, payload części, kontrakt, adapter SQLite), Biblia: zestaw sprzężony i mapy (algorytm), plany (typowana pozycja, ostrzeżenia o brakach); dalej ogłoszenia, multimedia, repozytoria Biblii i planów |
| VO-031 | Lokalne API i WebSocket dla LAN (§20), czysta instalacja offline na trzech systemach w CI | planowane |

## VO-027 · lokalna baza

- **Silnik:** wbudowany `node:sqlite` z Electrona (Node 22), bez modułów natywnych. Nie trzeba budować pod trzy systemy, a CI desktopu sprawdza go na Ubuntu, Windows i macOS.
- **Układ danych** w katalogu danych kanału (`userData`), według §16.1: `database/workspace.sqlite`, `assets/media`, `assets/view-assets`, `assets/protected`, `cache`, `temp`, `backups`.
- **Migracje** (`apps/desktop/src/data/migrations.ts`): każda wersja w transakcji, rejestr `schema_migrations` z sumą SHA-256. Zmieniona zastosowana migracja zatrzymuje start (`migration_changed`). Starsza aplikacja na nowszej bazie też (`database_newer`), żeby nie zniszczyć danych po powrocie do poprzedniego wydania. Błąd migracji cofa całość.
- **Schemat 1:** `settings` (JSON), `projects`, `assets` (metadane pliku, ścieżka względna bez wyjścia z katalogu, suma). Tabele `STRICT`, WAL, klucze obce.
- **Most:** `window.verseon.data()` (wersja schematu) i `projects.list/create/open`. Wejście sprawdza proces główny.
- **Testy:** `workspace.test.ts` (Vitest: katalogi, ponowne otwarcie, cofnięcie złej migracji, ochrona przed starszą aplikacją, więzy) i smoke Electron „lokalna baza: projekt zostaje po ponownym uruchomieniu, bez sieci i konta”.

## VO-029 · magazyn plików

- **Import** (`apps/desktop/src/data/assets.ts`): kopia strumieniem do `temp/<id>.part` z liczeniem SHA-256 i rozmiaru, potem jedna zmiana nazwy do `assets/media`, `assets/view-assets` albo `assets/protected` (nazwa `<uuid>` z rozszerzeniem źródła) i dopiero wtedy wiersz w `assets` z nazwą pliku, typem, rozmiarem i sumą. Błąd po drodze usuwa kopię. Źródło (pendrive, Pobrane) nie jest potem potrzebne.
- **Deduplikacja:** ten sam plik (suma i rozmiar) tego samego rodzaju nie jest kopiowany drugi raz, import zwraca istniejący wpis. Między rodzajami pliki są osobne (inne zasady ochrony i synchronizacji).
- **Powiązania** (migracja 2, `asset_links`): plany, widoki, ogłoszenia, pieśni i multimedia wskazują plik. Usunięcie używanego pliku odmawia (`asset_in_use` z liczbą powiązań), interfejs ostrzega i dopiero potwierdzenie (`force`) usuwa plik, wiersz i powiązania.
- **Sprzątanie** przy każdym starcie, w tle: resztki `temp/*.part` i pliki magazynu bez wiersza (przerwa między zmianą nazwy a zapisem). Usuwa tylko nazwy nadawane przez magazyn. Wiersze bez pliku są zgłaszane (`missing`), nie kasowane.
- **Testy:** `assets.test.ts` (import, suma, deduplikacja, powiązania i potwierdzenie, sprzątanie, złe źródło) i smoke Electrona (resztka importu znika po ponownym uruchomieniu).

## VO-030 · modele i kontrakty

Domeny dzielimy na małe wycinki (§27.5): model w `@verseon/core` bez zależności od bazy, kontrakt repozytorium (asynchroniczny, bo chmura jest zdalna), wspólny zestaw testów kontraktu uruchamiany przez każdy adapter.

- **Pieśni i śpiewniki** (`packages/core/src/songs.ts`, §6, §21.2): śpiewnik z flagą tylko do odczytu (autor), pieśń z numerem w śpiewniku, najwyżej czterema wersjami językowymi w trwałej kolejności i jedną listą części w kolejności prezentacji. `sectionPayload` składa payload części: puste wersje wypadają z zachowaniem kolejności (wariant zależy od części), jedna poprzednia i jedna następna część dla tych samych wersji (brak tekstu to puste pole), tryb jednego tłumaczenia (uzupełnienie właściciela). `validateSong` blokuje zapis przy błędach modelu, `incompleteSections` wskazuje braki tłumaczeń. Numer zajęty w śpiewniku jest odrzucany, a nie nadpisywany.
- **Kontrakt** `SongRepository` i zestaw `songRepositoryContract` (`@verseon/core/songs.contract`): pamięć w core, SQLite w desktopie (`apps/desktop/src/data/songs.ts`, migracja 3; limit czterech wersji i unikalny język wymusza też baza). Adapter PostgreSQL powstanie z synchronizacją (etap J) i przejdzie ten sam zestaw.
- **Biblia: zestaw sprzężony i mapy** (`packages/core/src/bible.ts`, §5.2, §5.3, ADR-012): mapa wydania na wzorzec `org` jako grupy wersetów (1:1, 1:wiele, wiele:1, wiele:wiele) ze statusem, kontrola mapy przy imporcie (`checkMapping`), `coupledPayload`: zaznaczenie w dowolnym członku zestawu rozszerza się do najmniejszej grupy z pełnymi odpowiednikami, przekład bez odpowiednika wypada (`none`), brak w części zakresu nie jest pokazywany jako kompletny (`partial`), sloty zwarte w kolejności zestawu, wariant z liczby dostępnych przekładów, przekład spoza zestawu i szybki tryb jednego przekładu dają jeden slot. Testy na danych syntetycznych z przypadkami ADR-012; testy na prawdziwych przekładach w etapie E.
- **Ogłoszenia** (`packages/core/src/announcements.ts`, §7, §21.2): treść to zwalidowany dokument JSON (podzbiór schematu ProseMirror/TipTap: nagłówek, akapit, listy, pogrubienie, kursywa, podkreślenie, link jako sam tekst http(s) albo mailto), bez HTML i bez fontów czy kolorów w ogłoszeniu. Rozmiary są proporcjami 1–10 (nagłówek 4, treść 2 domyślnie); `fitDocument` skaluje cały dokument do pola z zachowaniem proporcji i zgłasza zbyt mały najmniejszy tekst (ostrzeżenie przed wyświetleniem). Ogłoszenie ma nazwę na liście, kategorię, status (szkic, zatwierdzone) i `revision`: zapis z nieaktualnym numerem to konflikt, nie nadpisanie. Kontrakt `AnnouncementRepository` z zestawem `announcementRepositoryContract` (`@verseon/core/announcements.contract`): pamięć i SQLite (`apps/desktop/src/data/announcements.ts`, migracja 4; JSON dokumentu i status pilnuje też baza). Edytor (TipTap po audycie) powstanie w etapie G.
- **Plany** (`packages/core/src/plans.ts`, §9): pozycja to typowana referencja do trwałego ID (Biblia z przekładami i zaznaczeniem, pieśń lub jej część, ogłoszenie, plik, folder multimediów) z pominięciem, początkową stroną i zapisanym podpisem. `checkPlan` zgłasza braki (`missing`, `local_only`, `incomplete`) według stanu źródła podanego przez adapter urządzenia, `stepPlan` przechodzi z pominięciem pozycji pominiętych, `moveItem` i `copyPlan` (kopia i plan z szablonu bez kopiowania treści).
