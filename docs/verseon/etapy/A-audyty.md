# Etap A · audyty i prototypy

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Inwentaryzacja archiwum](01-inwentaryzacja.md) · [Silniki pracy](../silniki.md) · [Szablon próby](../szablony/proba.md)

**Etap A zamknięty 2026-12-17 z ograniczeniami:** A1–A4 do sprawdzenia przez właściciela, A5 zmierzone tylko w kontenerze, pomiary sprzętowe odłożone do etapów D i I.

Cel z §26 specyfikacji 1.6: przed etapem C wiedzieć, co z wspólnych komponentów i usług zostaje, jak edytor i konwerter pasują do widoków oraz jak zachowuje się silnik desktopowy z oknami wyjść i połączeniami. Ograniczenia zapisujemy przed wyborem.

| ID | Zakres | Stan |
|---|---|---|
| VO-023 | A1–A2 · inwentaryzacja komponentów i usług: zależności, licencja, test, decyzja | do sprawdzenia (2026-12-17) |
| VO-024 | A3 · model edytora Makietki i wtyczki VisioBible Remote API wobec widoków | do sprawdzenia (2026-12-17): wtyczka przejrzana, Makietka bez odczytu formatu |
| VO-025 | A4 · konwerter i mapowania wersetów na legalnych próbkach | do sprawdzenia (2026-12-17): konwerter 23/23, mapy numeracji spójne |
| VO-026 | A5 · Electron, adaptery prezentacji, P2P i TURN według szablonu próby | zamknięte z ograniczeniem: pomiar w kontenerze, sprzęt odłożony (decyzja właściciela 2026-12-17) |

## A1–A2 · komponenty i usługi (VO-023)

Decyzje: **zostaw** (używamy bez zmian), **dostosuj** (zostaje po zmianie) albo **usuń**. Elementy archiwum poprzedniego projektu opisuje [VO-009](01-inwentaryzacja.md). Ta tabela dotyczy tego, co działa dziś.

### Kod w repozytorium verseon

| Element | Zależności | Licencja | Test | Decyzja |
|---|---|---|---|---|
| `packages/shared-styles` (tokeny, komponenty CSS, 105 ikon) | brak | kod własny | zrzuty `tests/screens`, galeria `#/ui` | zostaw |
| `packages/shared-ui` (okna, listy, menu, komunikaty, motyw) | React 19.3, `shared-styles`, `i18n` | kod własny, React MIT | 12 e2e galerii, `device.test.ts` | zostaw. Dopasowanie tekstu i filtry list dojdą z ekranami (D) |
| `packages/i18n` (pl, en, uk) | brak | kod własny | `index.test.ts` (brakujące klucze) | zostaw |
| `packages/core` (kanały, most desktopu) | brak | kod własny | `index.test.ts` | zostaw |
| `packages/fonts` (55 krojów Makietki) | @fontsource przy odtwarzaniu | OFL 1.1, Roboto Slab Apache 2.0 | test licencji | zostaw. Kroje widoków (D) z tej listy |
| `apps/web` (strony kont, kontakt) | React, Vite 8.4 | MIT | e2e kont i kontaktu, zrzuty | zostaw |
| `apps/desktop` (Electron 45.7, protokół `app://`, podpis aktualizacji, logowanie w małym oknie z CAPTCHA strony, ADR-018) | electron-builder 26.18, esbuild 0.28 | MIT | smoke Electrona na 3 systemach, `protocol.test.ts`, `signature.test.ts` (dawny `loopback.test.ts` usunięty z ADR-018) | zostaw. Okna wyjść i media mierzy A5 |
| `infra/migrate.py` i migracje 0001–0004 | Python 3, psql | kod własny | `test_migrate.py` na czystym Postgresie w CI | zostaw |
| `tests/` (Vitest 5.1, Playwright 1.63, zrzuty, staging) | — | MIT, Apache 2.0 | sam jest testem | zostaw |

Zależności w paczce uruchomieniowej: tylko React i React DOM (MIT) oraz pakiety własne. `npm audit --omit=dev`: 0 podatności (2026-12-17). Ostrzeżenia narzędzi pakowania (łańcuch electron-builder) nie trafiają do aplikacji.

### Usługi serwera i dostawców

| Usługa | Wersja | Licencja | Test | Decyzja |
|---|---|---|---|---|
| PostgreSQL (obraz Supabase) | 17.6.1.136 | PostgreSQL | migracje w CI, nocna kopia z SHA-256 | zostaw |
| GoTrue (Auth) | v2.197.0 | MIT | próba funkcji kont 12/12, konta na stagingu | zostaw |
| PostgREST | v14.18 | MIT | próba funkcji (RPC, RLS) | zostaw |
| Storage API | v1.81.0 | Apache 2.0 | kontrola zdrowia | zostaw, nieużywane do etapu G |
| Realtime | v2.143.3 | Apache 2.0 | kontrola zdrowia | dostosuj w etapie I (pilot, LAN i Global). Wzorce odporności połączeń z archiwum |
| Edge Runtime (funkcje kont, kontakt, poczta) | v1.77.4 | MIT | próba funkcji 12/12 | zostaw |
| Caddy (bramki API, panele) | 2.11.7 | Apache 2.0 | `caddy validate`, próba z zewnątrz 2026-12-17 | zostaw |
| Studio, postgres-meta | 2026.10.12, v0.100.0 | Apache 2.0 | za Access, kontrola zdrowia | zostaw |
| Portainer CE, Cockpit | 2.45.3, systemowy | zlib, LGPL | za Access, 401 bez tokenu | zostaw |
| Mailpit (skrzynka stagingu) | v1.22.3 | MIT | testy stagingu | zostaw, tylko staging |
| Cloudflare: Access, Workers, Turnstile, R2, Email Routing, DNS | usługa | umowa dostawcy | audyt nazw, próby Access, kopie R2 | zostaw |
| Brevo (wysyłka) | API v3 | umowa dostawcy | wysyłka w produkcji od 2026-12-17 | dostosuj: uwierzytelnić domenę (DKIM, SPF) |
| ZeptoMail | API v1.1 | umowa dostawcy | symulacja w CI (VO-004) | zostaw jako zapas, nieaktywny do weryfikacji domeny |

### Wnioski

- Nie ma zależności z licencją wymagającą otwarcia kodu w paczce aplikacji. Licencje krojów są w pakiecie razem z plikami.
- Do usunięcia nic nie zostało: elementy dawnego produktu usunięto w VO-005, a archiwum jest w historii Git.
- Ryzyka na dalsze etapy: Realtime i połączenia (I), wydajność okien wyjść i mediów w Electron (A5), wysyłka maili bez uwierzytelnionej domeny (Brevo).

Powtórzenie: wersje z `package-lock.json` i `verseon/stack/compose.yaml` (repozytorium serwera), `npm audit --omit=dev`, testy z [silników pracy](../silniki.md).

## A4 · konwerter i mapowania wersetów (VO-025)

**Źródło:** publiczne repozytorium `Andrish97/os-to-vb`, rewizja `6b8185a` z 11 grudnia 2026. Konwerter przenosi śpiewniki z OpenSong do modułów pieśni VisioBible (`.vbm`). Strona działa w przeglądarce, Worker Cloudflare zapisuje pracę i woła AI (zasób poza VerseOn, nie zmieniamy go).

**Próba:** `npm ci && npm test` (Node 22, `@xmldom/xmldom` 0.9): **23/23 testy zielone** na danych syntetycznych z testów. Przypadki obejmują:
- znaczniki części (`[V1]`, `[C]`, `[V1/2]`, błędne `[CCCV1]`), kolejność z pola `presentation` z poprawką literówek i części pominiętych w kolejności;
- numer z tytułu bez psucia „Psalm 23”, akordy, komentarze, etykiety „Ref.:”, `|` jako nowy wers i `||` jako nowy slajd, podział długich linii;
- pieśni dwujęzyczne, wykrywanie języka, ujednolicenie powtórzeń, duplikaty w śpiewniku, BOM i puste pieśni;
- zapis `.vbm`: według opisu w `site/js/vbm.js` odczyt i ponowny zapis plików programu dają identyczne bajty.

**Ocena wobec §6 (pieśni) i kryterium etapu F:**

| Operacja | Wynik | Decyzja |
|---|---|---|
| Import (OpenSong → części z nazwami i kolejnością) | spełnia: kolejność zwrotek, powtórzenia i wersje zachowane, każda wątpliwość to ostrzeżenie do akceptacji | **dostosuj**: parser `convert.js` przenieść jako moduł importu pieśni w etapie F, bez Workera i AI |
| Eksport (`.vbm` dla VisioBible) | spełnia dla jednego formatu docelowego | dostosuj: eksport jako osobny adapter, format VerseOn zdefiniuje etap C |
| Podział (wersy, slajdy, długie linie) | spełnia, reguły opisane testami | zostaw logikę, progi do ustawień operatora |
| Scalanie (duplikaty, wiele zwrotek w części) | wykrywa duplikaty, scalania pieśni nie ma | do zaprojektowania w etapie F |
| Brak tłumaczenia nie przesuwa części | pieśni dwujęzyczne rozpoznane, przypadek brakującego tłumaczenia nie ma osobnego testu | dopisać test przy przeniesieniu |

**Licencja:** repozytorium nie ma pliku licencji. Kod jest właściciela, więc przeniesienie do VerseOn wymaga tylko jego decyzji. Próbki śpiewników do odbioru etapu F muszą mieć prawo do użycia (teksty własne albo w domenie publicznej). Do etapu D wystarczają dane syntetyczne z testów.

**Mapowania wersetów.** Źródło: publiczne repozytorium `Andrish97/bible-plans`, rewizja `109105b` z 19 listopada 2026. Mamy jeden wzorzec numeracji (`data/versification/org.json`: Biblia Hebrajska dla ST, wydania greckie dla NT) i po jednej stałej mapie dla każdego przekładu: `bw`, `snp`, `snpd`, `ubg`, `nbg`, `tnp`. Mapa zawiera tylko odstępstwa od wzorca:
- `links`: przesunięcia między rozdziałami, połączone i podzielone wersety, wersety w innym miejscu;
- `missing`: wersety wzorca, których przekład nie ma;
- `extra`: wersety przekładu bez odpowiednika we wzorcu.

Wszystko spoza mapy ma ten sam numer we wzorcu i w przekładzie. Pliki zawierają same odnośniki i liczby, bez tekstu przekładów, więc nie dotyczą ich prawa do tekstu. Źródła numeracji angielskiej i wzorca (`eng.vrs`, `org.vrs`) pochodzą z SIL libpalaso na licencji MIT.

**Próba:** `node tools/check.mjs` sprawdza, że żaden werset nie występuje w mapie dwa razy, że każdy istnieje i że plan zawiera każdy werset przekładu dokładnie raz. Wynik: „Wszystko kompletne”, 14 200/14 200 dla trzech rodzajów planu.

| Wymóg §5 | Wynik | Decyzja |
|---|---|---|
| Sterowanie dowolnym członkiem zestawu przekładów | jedna mapa na wzorzec pozwala przejść z dowolnego przekładu do każdego innego przez wzorzec | **dostosuj**: `data/versification` i logika mapy z `js/bible.js` jako moduł numeracji w etapie E |
| Brak wersetu w jednym przekładzie kompaktuje układ | `missing` i `extra` mówią wprost, gdzie przekład nie ma odpowiednika | zostaw dane, układ zaprojektuje etap E |
| Piąty samodzielny przekład | przekład bez mapy można traktować jako zgodny z wzorcem albo osobny | do rozstrzygnięcia w etapie E |

Ustalenie właściciela (2026-12-17, [ADR-012](../decyzje/012-wzorzec-numeracji.md)): mapy służą wyświetlaniu kilku przekładów naraz. Jeden wzorzec, każdy importowany przekład mapowany na niego, przekład niepełny mapuje tylko dostępne księgi. Wygląd widoków bierzemy z całej aplikacji (`shared-styles`, `shared-ui`), z wtyczki tylko model i mechanizmy, bez kopiowania jej wyglądu.

Do odbioru etapu E zostaje: test na tekście przekładu w domenie publicznej (np. Biblia Gdańska z 1632 r.) i licencje tekstów wybranych przekładów, bo same mapy tekstu nie zawierają.

## A3 · model widoków: wtyczka VisioBible Remote API i edytor Makietki (VO-024)

**Źródło:** prywatne repozytorium `Andrish97/remoteapi`, rewizja `ee9ed6d` z 16 grudnia 2026. Wtyczka to zestaw stron serwowanych przez VisioBible: edytor ujęć (`Edytor.html`, fabric.js), napisy dla OBS (`Napisy.html`, `Obs.html`), slajd na wyjście (`VBWebSlide*.html`), ogłoszenia z obrazów i strumienia HLS (`Ogloszenia.html`) oraz plik ujęć `ujecia.json`.

**Model ujęcia** (`ujecia.json`, wersja 1, 4 ujęcia, 37 warstw):
- warstwy `rect` (tło: wypełnienie, przezroczystość, zaokrąglenie) i `field` (pole danych) z pozycją i rozmiarem w pikselach ekranu 1920×1080;
- pole ma: krój, rozmiar `sz` i minimum `min` (dopasowanie: największy rozmiar między nimi, przy którym tekst mieści się w ramce), grubość, kursywę, kolor, wyrównanie poziome i pionowe, odstęp liter, wersaliki, cień, tło pola i zawijanie;
- typy pól odpowiadają szablonom VisioBible (`main`, `main2`, `ref1`, `ref2`, `refc`, `short1`, `name1`, `title`…), a dwa dodatkowe (`lang1`, `lang2`) dzielą tekst dwujęzyczny na pustej linii;
- „foldery widoków” `show`: Pieśń jeden lub dwa języki, Biblia jeden lub dwa przekłady, Ogłoszenie. Warstwa w kilku folderach jest sprzężona;
- dane przychodzą przez WebSocket z serwera VisioBible z ponawianiem, a układ można spakować do adresu strony.

**Zasada (polecenie właściciela 2026-12-17):** wygląd edytora i widoków jak w całej aplikacji (`shared-styles`, `shared-ui`). Z wtyczki bierzemy tylko model danych i mechanizmy (dopasowanie tekstu, pola, tryby), nie kopiujemy jej wyglądu ani stron.

**Ocena wobec §§10–13 (widoki i prezentacja, etap D):**

| Wymaganie | Model wtyczki | Decyzja |
|---|---|---|
| Warstwy i warstwa wspólna | płaska lista warstw na ujęcie, sprzężenie przez kilka folderów | **dostosuj**: 10 warstw plus warstwa wspólna wymaga hierarchii i kolejności z-index w modelu VerseOn |
| Dopasowanie tekstu i fonty | dopasowanie między `min` a `sz`, kroje z pakietu Makietki (te same co `packages/fonts`) | **zostaw** algorytm i nazwy krojów |
| Różne ekrany | stałe 1920×1080 w pikselach | dostosuj: współrzędne względne albo skala do rozdzielczości wyjścia |
| Tryby treści (Biblia, pieśń, ogłoszenie) | pola i warianty trybów jak w VisioBible | zostaw mapowanie pól jako adapter importu ujęć |
| Serializacja | JSON z wersją `v` i znacznikiem czasu `t` | zostaw format jako wzorzec, schemat VerseOn z migracją wersji |
| Podgląd a emisja | edytor i wyjście to osobne strony z jednym plikiem ujęć | wzorzec dla rozdzielenia podglądu i emisji w etapie D |

**Uwagi:** wtyczka nie ma testów automatycznych w repozytorium (komentarz w kodzie wspomina testy w Node, plików nie ma). Katalog `strumien/` zawiera segmenty HLS próbki ogłoszeń. Licencja krojów jest w `i/czcionki/LICENCJA.txt`.

**Makietka:** łączniki Makietki w tej sesji często się rozłączały, a odczyt specyfikacji formatu (`get_format_spec`) nie został wykonany. Model Makietki (strony, tabele danych, serie stron) porównać przy projekcie edytora widoków w etapie D. Do tego czasu wzorcem jest model ujęć wtyczki, który korzysta z tych samych krojów.

## A5 · Electron i okna wyjść (VO-026)

Próba według [szablonu](../szablony/proba.md).

**Pytanie:** czy Electron ([ADR-008](../decyzje/008-desktop-electron.md)) utrzyma okno sterowania i dwa okna wyjść 1920×1080 z różną treścią w budżecie pamięci i opóźnienia, bez gubienia klatek animacji?

**Progi** (ustalone w tej sesji przed uruchomieniem, zapisane razem z wynikiem): start ciepły ≤ 2000 ms; pamięć wszystkich procesów przy trzech oknach ≤ 1000 MB; zmiana treści widoczna w klatce p95 ≤ 50 ms; luki klatek ponad 33,4 ms ≤ 1 %; oba wyjścia pokazują różne treści. Przerwanie: awaria procesu albo brak klatek.

**Powtarzalność:** commit z tej zmiany, Electron 45.7.0, kontener Linux bez GPU (renderowanie programowe), wirtualny ekran Xvfb 4000×2400, 4 rdzenie. Skrypt `tests/perf/a5-electron.mjs`: `npm run build:desktop`, potem `xvfb-run -a -s "-screen 0 4000x2400x24" node tests/perf/a5-electron.mjs 5`. Dane syntetyczne. 5 powtórzeń, w każdym 100 zmian treści na każde z dwóch wyjść i animacja kwadratu przez cały pomiar.

### Wyniki

| Wariant | Warunki | Pomiar i jednostka | Odchylenia | Dowód |
|---|---|---|---|---|
| Start do pierwszego okna | 5 uruchomień | 250–322 ms (ciepły), 10 140 ms (pierwszy, zimna pamięć dysku) | pierwsze uruchomienie po buildzie | wynik skryptu |
| Pamięć | okno sterowania + 2 wyjścia 1920×1080, 6 procesów | 708–719 MB | stabilna między powtórzeniami | `app.getAppMetrics()` |
| Zmiana treści do klatki | 200 zmian na powtórzenie | p50 33 ms, p95 34–35 ms (czas do drugiej klatki po zmianie, razem z wywołaniem z Playwright) | brak | wynik skryptu |
| Luki klatek | ok. 800 klatek na powtórzenie | 0 % luk ponad 33,4 ms | brak | wynik skryptu |
| Różne treści na wyjściach | każde powtórzenie | tak | brak | wynik skryptu |
| CPU | jedna próbka `getAppMetrics` | niewiarygodne (0 %, pierwsza próbka po starcie) | metoda do poprawy | — |

### Wniosek

Wszystkie progi są spełnione w kontenerze. Wynik nie przenosi się na prawdziwy sprzęt, bo brakuje:
- GPU i kilku fizycznych monitorów (przypisanie okna do ekranu, pełny ekran, odpięcie ekranu);
- mediów (wideo z dźwiękiem, §8);
- poprawnego pomiaru CPU (próbki w odstępach);
- porównania z Tauri na tych samych plikach i sprzęcie, którego wymaga plan;
- adapterów prezentacji i OBS;
- połączeń P2P i TURN, do których potrzebne są dwa urządzenia i serwer TURN.

**Decyzja właściciela (2026-12-17):** pomiaru na sprzęcie z kilkoma monitorami nie da się teraz wykonać, bo nie ma na czym. Odkładamy go do etapu D (okna wyjść i monitory, ten sam skrypt `tests/perf/a5-electron.mjs`) oraz etapu I (P2P i TURN na dwóch urządzeniach i serwerze TURN). Porównania z Tauri nie robimy: właściciel wybrał Electron, bo ma wszędzie ten sam Chromium, a Tauri korzysta z różnych silników WebView systemu ([ADR-008](../decyzje/008-desktop-electron.md), potwierdzone 2026-12-17). Do tego czasu ADR-008 (Electron) obowiązuje bez zmian.
