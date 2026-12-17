# Etap A · audyty i prototypy

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Inwentaryzacja archiwum](01-inwentaryzacja.md) · [Silniki pracy](../silniki.md) · [Szablon próby](../szablony/proba.md)

Cel z §26 specyfikacji 1.6: przed etapem C wiedzieć, co z wspólnych komponentów i usług zostaje, jak edytor i konwerter pasują do widoków oraz jak zachowuje się silnik desktopowy z oknami wyjść i połączeniami. Ograniczenia zapisujemy przed wyborem.

| ID | Zakres | Stan |
|---|---|---|
| VO-023 | A1–A2 · inwentaryzacja komponentów i usług: zależności, licencja, test, decyzja | do sprawdzenia (2026-12-17) |
| VO-024 | A3 · model edytora Makietki i wtyczki VisioBible Remote API wobec widoków | planowane |
| VO-025 | A4 · konwerter i mapowania wersetów na legalnych próbkach | do sprawdzenia (2026-12-17): konwerter 23/23, mapy numeracji spójne |
| VO-026 | A5 · Electron, adaptery prezentacji, P2P i TURN według szablonu próby | planowane |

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
| `apps/desktop` (Electron 45.7, protokół `app://`, podpis aktualizacji, logowanie przez przeglądarkę) | electron-builder 26.18, esbuild 0.28 | MIT | smoke Electrona na 3 systemach, `protocol.test.ts`, `signature.test.ts`, `loopback.test.ts` | zostaw. Okna wyjść i media mierzy A5 |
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

Do odbioru etapu E zostaje: test na tekście przekładu w domenie publicznej (np. Biblia Gdańska z 1632 r.) i licencje tekstów wybranych przekładów, bo same mapy tekstu nie zawierają.
