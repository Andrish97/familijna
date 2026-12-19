# Dziennik wyników

[Przekazanie](STAN.md) · [Zasady wpisów](PROCES.md)


## 2026-12-19 · poczta: ZeptoMail pierwszy

Klucze dostawców w jednym pliku `secrets/mail.env` na serwerze (repozytorium serwera), klucz ZeptoMail dodany przez właściciela i sprawdzony przez `check`. Migracja `0010_zeptomail_pierwszy.sql`: ZeptoMail pierwszy (1000 dziennie), Brevo zapasowy.
## 2026-12-18 · VO-022 · testy kont

Wydzielono ścieżkę testów funkcji za Access. Weryfikacja całego przepływu czeka na konfigurację stagingu.

## 2026-12-18 · produkcja `6df787a` i awaria API

Za zgodą właściciela: VPS `migrate` (kopia lokalna i R2, migracja 0009), `prepare`, panel stagingu na `6df787a`, powtórzone testy stagingu (pierwszy przebieg nie zostawił dowodu, bo panel stagingu był starszy), potem aplikacja web i panel na produkcji. Po `prepare` API produkcji odpowiadało 502: start stosu usuwał gniazdo bramki, a bez zmian w compose kontener bramki nie powstawał od nowa. Poprawka w repozytorium serwera (`vps.sh`: `functions` i `gateway` zawsze od nowa, sprawdzenie gniazda), ponowne `prepare`, logowanie na produkcji znów odpowiada. Numery przebiegów w prywatnym dzienniku operacyjnym.

## 2026-12-18 · VO-022 · krok 6.4: kod Global w funkcji serwera

Według ADR-017 i `connect-code.js` z poprzedniego projektu: funkcja `POST /functions/v1/connect/resolve` (repozytorium serwera) liczy tylko nieudane próby (10 na 10 minut z adresu, 200 na godzinę łącznie), po łącznym limicie wymaga CAPTCHA. Migracja `0009_kody_podlaczenia.sql`: kody z długim kluczem urządzenia, wydawanie, rozstrzyganie i odwołanie tylko dla `service_role`. Strona „Podłącz” pyta funkcję, a po `captcha_required` pokazuje widżet Turnstile pod polem; kody pokazowe zostały tylko poza produkcją, w funkcji. Testy: próba funkcji z migracją 0009 (18/18, nowy test kodu, odwołania, limitów i CAPTCHA), e2e strony z atrapą funkcji (5 testów, 8 powtórzeń), zrzuty `connect`, `connect-error`, `connect-captcha`, `connect-done` w trzech językach, komputer i telefon, obejrzane.

## 2026-12-18 · VO-031 · serwer LAN w desktopie (ADR-020)

Serwer HTTP i WebSocket w procesie głównym (`apps/desktop/src/lan`, zależność `ws` 8.23.3, MIT) na `PairingRegistry`: włączany jawnie przez `window.verseon.lan`, jeden prywatny adres IPv4, tylko trzy ścieżki API, własne `Origin` i dokładny `Host`, token w pierwszej wiadomości gniazda i sprawdzany przy każdym poleceniu, idempotencja, odwołanie zamyka gniazda od razu. Testy: Vitest (nowy `server.test.ts` przez prawdziwe gniazdo, 8 powtórzeń), smoke Electrona 8/8 (nowy: serwer wyłączony po starcie, kod z mostu, token przez sieć, odwołanie, zatrzymanie). Bez zmian wyglądu.

## 2026-12-18 · VO-022 · krok 7: logowanie w desktopie (ADR-018)

W Ustawieniach desktopu sekcja „Konto”: „Zaloguj się” otwiera małe natywne okno z formularzem, pod którym proces główny kładzie `WebContentsView` ze stroną `/xx/desktop-captcha/` (sam widżet Turnstile, osobna sesja w pamięci, bez mostu). Token idzie tylko fragmentem adresu do procesu głównego, który sprawdza źródło (`captchaToken` w core), woła funkcję logowania i zużywa token przy jednej próbie. Interfejs dostaje tylko stan „gotowe”. Po zalogowaniu zajęcie konta i zamknięcie okna. Pętla zwrotna z ADR-011 (`loopback.ts`, `?desktop=` na stronie logowania) usunięta. Testy: Vitest 127/127, e2e web i strona 42/42 (nowy test strony widżetu, 8 powtórzeń), smoke Electrona 7/7 (nowy: okno, widok bez mostu, jednorazowy token, zapis sesji z atrapą strony i funkcji), budżet. Zrzuty okna logowania i ustawień desktopu obejrzane. Otwarte: próba z prawdziwym widżetem (staging za Access).

## 2026-12-18 · VO-022 · krok 6.4: strona „Podłącz”

Zalążek strony `/xx/connect/` według ADR-017 i „Podłącz urządzenie” z poprzedniego projektu (rewizja eeb2337f): jedno pole na 6-cyfrowy kod, link `?k=`, potwierdzenie w oknie, kafelki „Ekran” i „Pilot”, na telefonie i tablecie „Skanuj QR” (BarcodeDetector, na iOS `jsqr` pobierany przy skanowaniu, bez aparatu zdjęcie). Strona działa na telefonie bez blokady, „Podłącz” na pasku stron, rozdział instrukcji 5. Kody testowe i limit prób w przeglądarce do czasu funkcji serwera. Worker i `_headers` z `camera=(self)`. Budżet: osobny próg 50 kB dla bibliotek pobieranych po czynności (jsQR 46,6 kB gzip). Zrzuty `connect`, `connect-error`, `connect-done` i `home` w trzech językach, komputer i telefon, obejrzane. Testy: e2e web i strona 42/42 (nowy `connect.spec.ts`, 8 powtórzeń), Vitest 127/127.

## 2026-12-18 · VO-022 · produkcja `33c8aa8`

Za zgodą właściciela (bez zalążka „Wyjść”, którego jeszcze nie oglądał): staging i panel chwilowo na `33c8aa8`, potem aplikacja web na verseon.app i www oraz panel admina na produkcji, bez migracji (bramka: testy stagingu tego commita). Staging i panel wróciły na `fce619f`; testy stagingu powtórzone po przywróceniu. Numery przebiegów w prywatnym dzienniku operacyjnym.

## 2026-12-18 · VO-031 · parowanie i polecenia

Pierwszy wycinek lokalnego API: `PairingRegistry` w `@verseon/core` (kod 6 cyfr ważny 10 minut, token 256 bitów z zakresem, limit prób z adresu, rotacja, natychmiastowe odwołanie, lista połączeń bez tokenów) i walidacja poleceń (`v: 1`, idempotencja, zakres sprawdzany po stronie serwera). Testy: Vitest 125/125. Serwer HTTP i WebSocket w desktopie w następnym kroku.

## 2026-12-18 · VO-030 · Biblia: repozytorium i SQLite

Ostatni wycinek repozytoriów VO-030: wydania, tekst wersetów (klucz OSIS, rozdział w kolejności liczbowej, import całość albo nic) i mapy na wzorzec `org` z kontrolą przy imporcie. Kontrakt `BibleRepository` ze wspólnym zestawem testów dla pamięci i SQLite (migracja 7); test adaptera składa zestaw sprzężony z danych bazy. Testy: Vitest 120/120, desktop 6/6. Staging `fce619f` (krok 6.3): web i panel wdrożone, testy stagingu zielone; to nowy kandydat do produkcji.

## 2026-12-18 · VO-022 · krok 6.3: kolumna „Wyjścia”

Według przyjętej ADR-016: karta wyjścia `OutputCard` w `shared-ui` (nazwa, transporty, stan, podglądy „Teraz” i „Następnie”), model kolumny w `@verseon/core` (tylko włączone zwykłe wyjścia, OBS poza kolumną, bez odbiornika „rozłączone”, kolejność i schowane z Widoków). Cztery karty dzielą wysokość kolumny, dalsze przewijaniem. Dane testowe w kolumnie tylko na stagingu i lokalnie, produkcja pokazuje pusty stan. W desktopie liczba ekranów i wersja w jednej linii pod kartami. Nowe ikony `cable` i `lan`, zakładka „Wyjścia” w galerii. Zrzuty 1366×768 (pl), 1280×600 (uk), 1024×640 (en) i galeria w ciemnym motywie obejrzane. Testy: e2e 38/38 (nowy test kolumny, 8 powtórzeń), Vitest 113/113, desktop 6/6, budżet.

## 2026-12-18 · VO-030 · plany: kontrakt i SQLite

Repozytorium planów w tym samym wzorcu: walidacja planu i referencji pozycji, plany i szablony, kategorie, zapis całego planu w jednej transakcji. Pozycja multimediów wskazuje teraz korzeń i ID wpisu albo folderu (§8.1), nie plik magazynu. Kontrakt `PlanRepository` ze wspólnym zestawem testów dla pamięci i SQLite (migracja 6). Według przyjętej ADR-019 migracja 6 usuwa tabelę `projects`, most `projects.*` zastąpiły `plans.list/get/save` (kształt planu z interfejsu sprawdza adapter), a smoke Electrona sprawdza plan po restarcie. Testy: Vitest 110/110, desktop 6/6.
## 2026-12-18 · decyzje: ADR-016–019 przyjęte

Właściciel przyjął ADR-016 (kolumna „Wyjścia”) z uwagą: cztery karty widoczne, dalsze przewijaniem, kolejność i wybór kart w module Widoki; ADR-017 (strona „Podłącz”, telefon i PWA), ADR-018 (logowanie w desktopie w małym oknie, zastępuje ADR-011) i ADR-019 (bez ekranu projektów, VO-028 zamknięte) bez zmian. Kroki 6.3, 6.4 i 7 odblokowane.

## 2026-12-18 · VO-030 · multimedia: drzewo i kontrakt

Model multimediów w `@verseon/core` (§8.1) nad magazynem VO-029: korzenie lokalny i chmura, jeden poziom folderów wymuszony budową modelu i bazy, sortowanie, rodzaj materiału, brak przenoszenia między korzeniami bez jawnej kopii. Rozstrzygnięta reguła z §8.1: folder w planie rozwija aktualną zawartość w sortowaniu folderu. Kontrakt `MediaRepository` ze wspólnym zestawem testów dla pamięci i SQLite (migracja 5, powiązania `media` w magazynie). Testy: Vitest 100/100, desktop 6/6.

## 2026-12-18 · VO-030 · ogłoszenia: model i kontrakt

Kolejny wycinek w tym samym wzorcu co pieśni: model ogłoszeń w `@verseon/core` (§7): dokument JSON zwalidowany bez HTML (linki tylko http(s) i mailto jako tekst), proporcje rozmiarów 1–10 z dopasowaniem całego dokumentu do pola i ostrzeżeniem o zbyt małym tekście, kategorie, status i `revision` z wykrywaniem konfliktu. Kontrakt `AnnouncementRepository` ze wspólnym zestawem testów dla pamięci i SQLite, migracja 4 lokalnej bazy. Testy: Vitest 90/90, desktop 6/6.

## 2026-12-18 · VO-022 · krok 6.5: bez mignięcia przed aplikacją

Przyczyna krótkiego ekranu z przyciskiem „Aplikacja”: na czas sprawdzania jednej sesji (ADR-010) `AppPage` pokazywał powłokę stron konta z napisem oczekiwania. Teraz przestrzeń robocza pokazuje się od razu, a pytanie o przejęcie zastępuje ją tylko wtedy, gdy konto jest otwarte gdzie indziej (zapisy w chmurze i tak chroni baza). Próba z serwerem odpowiadającym po 0,8 s: klatki co 50 ms pokazują tylko pustą stronę, a potem przestrzeń. Testy: e2e 37/37, Vitest 75/75.

## 2026-12-18 · VO-022 · krok 6.5: przycisk kolumny planu

Według uwag właściciela: ikona panelu bocznego zamiast szuflady. Jeden przycisk trybu w stałym miejscu (kolumna przypięta albo zasłonka), w trybie zasłonki dodatkowo wysuń/schowaj (X), Plan/Historia w środku zasłonki tylko w tym trybie. Animacje zmiany ikon, treści i przejścia kolumna ↔ zasłonka. Nowe ikony: Biblia (książka z krzyżem), Pieśni (nuta). Zasłonka planu wysuwa się z lewej pod paskiem (wcześniej z prawej i zasłaniała przycisk). Test e2e (8 powtórzeń), zrzuty 1024 i 1400 px po ukraińsku.

## 2026-12-18 · VO-022 · produkcja `2809670`

Za zgodą właściciela: migracje 0006–0008 na produkcji z kopią przed zmianą (schemat 0008), `prepare` (funkcje serwera, klucz VAPID produkcji), aplikacja web na verseon.app i www, panel admina na admin.verseon.app, operacja `panel` (Caddy paneli z `no-transform`). Bramki wdrożenia: zielone CI i testy stagingu tego commita. Szczegóły i numery przebiegów w prywatnym dzienniku operacyjnym. Próbę powiadomień na telefonie zrobi właściciel.

## 2026-12-18 · VO-022 · krok 6.5: pasek podzielony jak kolumny

Poprawka po uwadze właściciela: pasek aplikacji też jest podzielony, a w każdej części po lewej stoją kontrolki kolumny, po prawej reszta (ustawienia w rogu); bez znaku VerseOn i znaczka „Przeglądarka” (nowa zasada w ui.md). Części paska mają szerokości kolumn pod nimi, rozdzielniki przechodzą przez pasek do górnej krawędzi (chwytane także w pasku), każda część osobno przechodzi na ikony, a kolumna nie zwęża się poniżej swojej części paska z ikonami (w desktopie z miejscem na przyciski okna). Ustawienia maili wracają do dwóch kart sekcji (właściciel: przy dwóch sekcjach karty są w porządku), zbędne karty dostawców w środku zostały wierszami. Testy: e2e 36/36 (nowe testy 8 powtórzeń), desktop 6/6 ze zrzutem okna, zrzuty paska 1024–1920 px po ukraińsku i po polsku. Staging `2809670` i testy stagingu zielone.

## 2026-12-18 · VO-022 · krok 6.5: rozdzielniki, pasek, okna

Według trzeciego przeglądu właściciela. Kolumny aplikacji i skrzynki panelu są płaskie i rozdzielone liniami od paska do dołu okna (`Splitter`): przeciąganie, klawiatura i dwuklik, granice szerokości (środek aplikacji co najmniej 420 px), szerokość zapamiętana. Pomiar paska przeniesiony do `useFitBar`: panel admina też przechodzi na same ikony, gdy napisy się nie mieszczą. Zakładki panelu bez kart, linie sekcji i wierszy do krawędzi okna. Okno w przeglądarce ma nagłówek, treść i przyciski oddzielone liniami; natywne okno desktopu ma przyciski w stopce na dole okna. Linie stopki strony, przełącznika dokumentów i arkusza na telefonie sięgają krawędzi. Nowe zasady w [ui.md](ui.md). Testy: e2e 36/36 (nowy test rozdzielników, 8 powtórzeń), Vitest 75/75, desktop 6/6, zrzuty aplikacji, okien, dokumentów (desktop i telefon, ukraiński) i panelu (1366 i 1000 px) obejrzane.

## 2026-12-18 · VO-030 · Biblia: zestaw sprzężony

Algorytm §5.2 według ADR-012 w `@verseon/core` (`coupledPayload`, `checkMapping`): sterowanie dowolnym członkiem zestawu, rozszerzenie zaznaczenia do pełnej grupy (Pwt 5,17 → 5,17–20 przy wersecie scalonym), jeden do wielu, brak odpowiednika i brak częściowy, kompaktowanie slotów, przekład spoza zestawu i tryb jednego przekładu. Vitest: 7 nowych testów na danych syntetycznych, całość zielona. Plany (§9): typowana pozycja, ostrzeżenia o brakach źródła, nawigacja z pominięciem, przeciąganie, kopia i szablon (3 testy).

## 2026-12-18 · VO-030 · pieśni i śpiewniki: model i kontrakt

Pierwszy wycinek modeli: pieśni i śpiewniki w `@verseon/core` (§6), payload części z kompaktowaniem, kontekstem jednej poprzedniej i jednej następnej części i trybem jednego tłumaczenia, kontrakt `SongRepository` ze wspólnym zestawem testów, adapter SQLite desktopu (migracja 3 lokalnej bazy). Testy: Vitest 65/65 (kontrakt dla pamięci i SQLite, przykład ze specyfikacji §6.3), desktop 6/6.

## 2026-12-18 · VO-028 · ADR-019: bez ekranu projektów

[ADR-019](decyzje/019-bez-ekranu-projektow.md) (proponowana): specyfikacja opisuje jedną przestrzeń roboczą i plany (§9, §17.1), a nie projekty, więc zamiast ekranu projektów aplikacja startuje prosto w „Wyświetlanie”, a tabela `projects` zniknie razem z pierwszymi tabelami planów. VO-028 wstrzymane do decyzji właściciela.

## 2026-12-18 · VO-029 · magazyn plików desktopu

Import plików do zarządzanego folderu (§16.1) w procesie głównym: kopia przez `temp/*.part` z sumą SHA-256, zmiana nazwy na miejsce, potem wiersz; deduplikacja w obrębie rodzaju; powiązania `asset_links` (migracja 2 lokalnej bazy) i odmowa usunięcia używanego pliku bez potwierdzenia; sprzątanie resztek przy starcie. Testy: Vitest 50/50 (nowe `assets.test.ts`), desktop 6/6 (resztka importu znika po restarcie). Interfejs magazynu powstanie z modułem Multimedia. Szczegóły w [karcie etapu C](etapy/C-fundament.md).

## 2026-12-18 · VO-022 · krok 7: ADR logowania w desktopie

[ADR-018](decyzje/018-logowanie-desktop-okienko.md) (proponowana) według wskazań właściciela z odrzucenia ADR-011: małe natywne okno z formularzem aplikacji, pod nim widok samej strony `desktop-captcha` kanału z widżetem Turnstile (osobna sesja, bez mostu i Node), token przez fragment adresu do procesu głównego, logowanie przez funkcje kont, rejestracja i reset na stronie. Czeka na akceptację właściciela.

## 2026-12-18 · VO-022 · krok 6a na stagingu

Commit `b08d3f0` na test.verseon.app i admin-test, migracja 0008 i klucz VAPID stagingu weszły przy starcie, testy stagingu zielone (nowy test: klucz, `sw.js`, manifest, okno ze stanem). Dwie poprawki po drodze: paczka panelu na serwerze przyjmuje tylko znane typy plików, więc manifest to `manifest.json`; stos kopiował tylko `*.ts` funkcji, więc `web-push.js` nie trafiał na serwer i funkcje nie startowały (poprawione w `vps.sh`). Nowy kandydat do produkcji (krok 8).

## 2026-12-18 · VO-022 · krok 6a: powiadomienia panelu admina

Web Push z VAPID jak w poprzednim projekcie, bez kolejki: funkcja serwera wysyła od razu po zapisie maila (rodzaj `mail`, odpowiedź w zgłoszeniu: `ticket`) i zgłoszenia z formularza (`ticket`), nadawcy wykluczeni są pomijani. Migracja 0008 (dawna gałąź WIP z numerem 0006), w panelu `sw.js`, manifest PWA i okno „Powiadomienia” z wyborem zdarzeń i testem. Na telefonie panel zostaje zablokowany, ale blokada ma przycisk „Powiadomienia” (PWA na iPhonie po dodaniu do ekranu początkowego). Przy okazji: tytuł „Panel admina” znika poniżej 1240 px, bo przy 1024 px zakładki nachodziły na znacznik środowiska. Testy: migracje na obrazie bazy, próba funkcji 17/17 (odszyfrowanie treści jak w przeglądarce, wykluczeni, wygasłe urządzenie), RFC 8291 i VAPID, e2e 35/35, zrzuty panelu 980–1366 px i telefon obejrzane.

## 2026-12-18 · VO-022 · krok 6.4: ADR strony „Podłącz”

[ADR-017](decyzje/017-strona-podlaczania.md) (proponowana): jedna strona `/xx/connect/` jak „Podłącz urządzenie” w poprzednim projekcie, 6-cyfrowy kod albo link, ten sam frontend dla Global i LAN, limity nieudanych prób i krótko ważny token, OBS z długimi unieważnialnymi linkami lokalnymi albo globalnymi, telefon i PWA jak w poprzednim projekcie. Czeka na akceptację właściciela.

## 2026-12-18 · VO-022 · krok 6.3: ADR kolumny „Wyjścia”

[ADR-016](decyzje/016-kolumna-wyjscia.md) (proponowana): kolumna „Wyjścia” w web i desktopie z kartami aktywnych zwykłych wyjść według §3.1 i §3.3 specyfikacji (podglądy „Teraz” i „Następnie”, stan sprzężenia), najwyżej cztery karty w kolejności z modułu Widoki, w web tylko transport Global. Czeka na akceptację właściciela.

## 2026-12-18 · VO-022 · krok 6.2 na stagingu

Commit `6b76b32` na test.verseon.app i admin-test, migracja 0007 weszła przy starcie stagingu, testy stagingu zielone (wynik `testy-<sha>`). To nowy kandydat do produkcji (STAN, krok 8).

## 2026-12-18 · VO-022 · krok 6.2: ikony i pasek bez nakładania się

Tryby (Biblia, Pieśni, Ogłoszenia, Multimedia) oraz Plan i Historia mają ikony. Przy 1024 px po ukraińsku części paska aplikacji nachodziły na siebie: teraz pasek mierzy naturalną szerokość i przy braku miejsca pokazuje same ikony z podpowiedziami (test e2e pilnuje braku nakładania). Tematy „Wyjścia” i telefon z PWA i stroną podłączania przeniesione do kroków 6.3 i 6.4.

## 2026-12-18 · VO-022 · krok 6.2: panel w stylu aplikacji, wykluczenia kont

Panel admina ma pasek jak aplikacja: zakładki jako przyciski na środku, treść na całą szerokość okna bez karty, skrzynka na całą wysokość, „Brak wiadomości” jako sam tekst. Wykluczenia działają także po nazwie konta (migracja 0007, `is_excluded_user` pod statystyki). Testy: migracje na obrazie bazy, funkcje serwera 16/16, e2e, zrzuty panelu obejrzane. Staging `b10d904` i testy stagingu zielone. Kontakt w desktopie otwiera się w natywnym oknie jak ustawienia i dokumenty (desktop 6/6, zrzut okna obejrzany).

## 2026-12-18 · VO-022 · krok 6.2: dokumenty, stopka, kontakt, kawa, przyciski

Według drugiego przeglądu właściciela. Polityka i regulamin wyszły ze stopki i z Ustawień do przełącznika „Instrukcja · Prywatność · Regulamin” nad spisem dokumentów (strony i okno „?” w aplikacji, w desktopie jedno natywne okno). Stopka ma tylko „Kontakt”, w aplikacji „Kontakt” to ikona na pasku. Linia spisu sięga końca strony. „Zaloguj się” stoi najdalej po prawej, „Pobierz” jest na stronie głównej raz. „Postaw kawę”: karta na stronie głównej i sekcja w Ustawieniach (nieaktywne do VO-006). Grupa przycisków ma wysokość i czcionkę pojedynczego przycisku (28 px w trybie myszy). CI serwera bierze migracje z tej samej gałęzi repo verseon. Zrzuty obejrzane, e2e 34/34, desktop 6/6.

## 2026-12-18 · VO-022 · krok 6 na stagingu

Commit `43e0249` na test.verseon.app i admin-test. Migracja 0006 weszła na staging przy starcie. „Testy stagingu” (`api`, `panel`, `strona`) zielone, wynik `testy-43e0249…` zapisany. Zrzuty panelu ze stagingu obejrzane: skrzynka z „Pokaż wykluczone”, zakładka „Wykluczenia”, odpowiedź z HTML w ramce. Kandydat do produkcji czeka na zgodę właściciela (STAN, krok 8).

## 2026-12-17 · VO-022 · krok 6a: panel admina (CSP, 502, wykluczenia)

Błąd CSP „Applying inline style”: ramka `srcdoc` z HTML maila dziedziczy politykę panelu (`style-src 'self'`), więc każdy `<style>` i `style=` w mailu był blokowany. HTML podaje teraz funkcja serwera jako osobny dokument z własną, wąską polityką (jak załączniki). Pasek użycia dostawcy to `<progress>` zamiast stylu inline. Przy zatrzymanym stagingu (502) panel pokazuje jeden stan „Środowisko jest zatrzymane” z „Spróbuj ponownie”. Zakładka „Wykluczenia” według poprzedniego projektu: migracja 0006 z wzorcami adresów, wzorce testów automatyczne, „Pokaż wykluczone” w skrzynce. Testy: migracje na obrazie bazy serwera (lokalnie, 6/6), funkcje serwera na odizolowanym stosie 16/16, zrzuty panelu obejrzane. Na stagingu ramka pokazuje HTML odpowiedzi bez błędów stylu (test sprawdza treść ramki). Test wykrył drugi błąd konsoli: Cloudflare wstrzykuje do panelu skrypt Web Analytics (`beacon.min.js`), który łamie `script-src 'self'`. Strona (Worker) i panel (Caddy) wysyłają teraz HTML z `Cache-Control: no-store, no-transform`. Panel dostanie to po operacji „panel”, która zmienia też produkcję, więc czeka na zgodę właściciela.

## 2026-12-17 · VO-022 · krok 6d: zasady UI w jednym dokumencie

[`ui.md`](ui.md) opisuje każdy element uniwersalny (paski, przyciski i kontrolki, okna, dokumenty, stopka, blokady urządzeń, strefy bezpieczne, klawiatura ekranowa, motyw i język): jak i kiedy używać. README stylów odsyła do niego.

## 2026-12-17 · VO-022 · krok 6c: telefon

Na telefonie działają strona główna, 404, instrukcja, polityka i regulamin (zrzuty obejrzane). Logowanie, konto i aplikacja miały już blokadę `WindowGuard`. Panel admina jej nie miał, choć wymaga tego ADR-014: dodana. Strona podłączania pilotów jeszcze nie istnieje.

## 2026-12-17 · VO-022 · krok 6b: logowanie, jedno „Zaloguj się”

Logowanie było krzywe, bo siatka `.auth-body` z poprzedniego projektu środkowała korzeń React zamiast karty. Teraz `#root` nie tworzy osobnej komórki, karta stoi na środku, a stopka na dole. „Zaloguj się” zostało tylko na pasku górnym strony głównej (wcześniej było trzy razy). Ikony w przyciskach mają odstęp od napisu. Nowa scena zrzutów `login`. „?” otwiera rozdział instrukcji dla bieżącego miejsca (pole `manual` w mapie stron, jak `manualHref` w poprzednim projekcie): na logowaniu i stronach kont rozdział „Konto”, z „Wstecz” z powrotem. Strefy bezpieczne jak w poprzednim projekcie: `viewport-fit=cover` i meta paska stanu w stronie i panelu, bo bez tego odstępy `env(safe-area-inset-*)` we wspólnych stylach były zerowe. Zrzuty obejrzane, e2e 33/33.

## 2026-12-17 · VO-022 · regulamin i polityka w układzie instrukcji

Polecenie właściciela: regulamin i polityka mają wyglądać jak instrukcja, a strefa bez logowania używa stron, aplikacja tylko okien. Układ instrukcji z poprzedniego projektu trafił do `shared-ui` (`DocLayout`) i `shared-styles` (`.doc-*`): spis rozdziałów, jeden rozdział naraz, poprzedni i następny, szuflada na telefonie. Na stronach polityka i regulamin są tylko w stopce, a instrukcja na pasku. W aplikacji polityka i regulamin są w oknie Ustawień („Informacje”), a w desktopie mają natywne okna. Przy okazji z kroku 6b: stopka stoi na dole każdej krótkiej strony (`#root` jako kolumna), a pasek strony na telefonie mieści się w jednym wierszu (napisy przycisków chowają się do ikon). Zrzuty obejrzane (desktop i telefon, trzy języki), e2e 32/32, desktop 6/6. Zapis w [ADR-014](decyzje/014-strony-i-aplikacja-web.md).

## 2026-12-17 · przegląd właściciela i przekazanie

Właściciel znalazł błędy na stagingu: panel admina zwraca 502 i łamie CSP, logowanie jest krzywe, stopka nie trzyma się dołu, przyciski się powtarzają, okno kontaktu się przewija, brak stref bezpiecznych i blokady telefonu. Zapisane jako krok 6 w STAN.md. Do specyfikacji (prywatne repo) dopisano tryb jednego przekładu w Biblii i tryb jednego tłumaczenia pieśni. Powiadomienia panelu odłożone na gałęzie WIP. Nauka: każdą zmianę wyglądu oglądać na zrzutach (desktop i telefon) przed commitem.

## 2026-12-17 · VO-022 · desktop i wydajność

Desktop: ustawienia i instrukcja jako natywne okna nad głównym, pasek aplikacji jako pasek tytułu (macOS bez znaku, Windows i Linux ze znakiem). Wydajność według poprzedniego projektu ([ADR-015](decyzje/015-wydajnosc.md)): wejście paczki 454 → 333 kB (127 → 98 kB gzip), słowniki osobno, service worker, budżet w CI. Staging `f2a46fb`; testy stagingu w trybie `auto` same wybrały zestawy według 25 zmian od poprzedniego wyniku, zielone.

## 2026-12-17 · VO-022 · staging i pierwszy przebieg silnika testów

Commit `f3fa8e1` (strony, Worker strony, przestrzeń robocza aplikacji) na test.verseon.app i admin-test. Wdrożenia sprawdziły tylko CI commita i wersję. „Testy stagingu” w trybie `auto` (bez wcześniejszego wyniku, więc wszystkie zestawy): API, konta i maile, panel w przeglądarce na prawdziwym API, strona z przekierowaniami i 404, zielone. Wynik `testy-<sha>` zapisany. Usunięto przebiegi czterech nieużywanych workflow. Kolejka operacji serwera działa od synchronizacji wrappera.

## 2026-12-17 · VO-022 · adresy z tagiem języka, 404, strona główna i aplikacja web

Jak w poprzednim projekcie: jedna mapa stron z powrotami `?ret=` i mapą dawnych adresów, Worker strony z przekierowaniami na `/pl/`, `/en/`, `/uk/` i stroną 404 z kodem 404. Strona główna (tylko bez logowania), instrukcja i polityka prywatności w trzech językach, stopka stron publicznych. Aplikacja web po zalogowaniu działa bez przeładowań, z „Pobierz” i oknami instrukcji i polityki. Zasady właściciela w [ADR-014](decyzje/014-strony-i-aplikacja-web.md), w tym klawiatura ekranowa w zasadach UI. E2e 30/30 lokalnie.

## 2026-12-17 · VO-022 · silnik testów osobno od wdrażania

Według wzorca poprzedniego projektu ([ADR-013](decyzje/013-silnik-testow.md)): publiczne CI uruchamia zestawy `web`, `db` i `desktop` tylko dla zmian, które ich dotyczą (`tests/changes.mjs`), i pomija commit sprawdzony już na gałęzi. Prywatny workflow „VerseOn · testy stagingu” zastąpił „API stagingu”: wybiera zestawy `api`, `konta`, `panel`, `strona` według zmian, nie wdraża i zostawia wynik `testy-<sha>`. Wdrożenie web i panelu sprawdza CI commita, a produkcja także wynik testów stagingu, potem tylko wersję.

## 2026-12-17 · VO-008 · próba odtworzenia kopii

Właściciel nie miał klucza prywatnego do kopii, więc powstała nowa para kluczy. Klucz prywatny zostaje na serwerze (decyzja właściciela). Nowa kopia odszyfrowana i zaimportowana do jednorazowej bazy bez sieci: 53 tabele i wersja schematu 4, tak samo jak w produkcji. Kopie zaszyfrowane dawnym kluczem są nie do odczytu. Szczegóły w prywatnym dzienniku.

## 2026-12-17 · etap A · audyty i prototypy (VO-023–026)

- **A1–A2:** inwentaryzacja komponentów i usług. W paczce aplikacji tylko React (MIT) i kod własny, `npm audit` bez podatności.
- **A3:** model ujęć wtyczki VisioBible Remote API wobec widoków. Bierzemy model i mechanizmy, wygląd jak w całej aplikacji.
- **A4:** konwerter pieśni 23/23 testów, mapy numeracji 6 polskich przekładów spójne ([ADR-012](decyzje/012-wzorzec-numeracji.md), wybór wzorca czeka na właściciela).
- **A5:** Electron z dwoma oknami wyjść w kontenerze spełnia progi (start 250–322 ms, 708–719 MB, p95 zmiany treści 35 ms, 0 % luk klatek). Pomiar na sprzęcie, Tauri, P2P i TURN odłożone do etapów D i I, bo nie ma sprzętu.
- **Brevo:** po przeładowaniu produkcji klucz przyjęty, domena verseon.app uwierzytelniona.

Etap A zamknięty z ograniczeniami opisanymi w [karcie](etapy/A-audyty.md).

## 2026-12-17 · VO-022 · kontakt, poczta wsparcia, logowanie w aplikacji, produkcja

- **Okno kontaktu** w aplikacji web: zgłoszenie z CAPTCHA, numer i potwierdzenie mailem (`authEmail.contactConfirm.*`). Odpowiedź na potwierdzenie trafia na contact@.
- **Poczta wsparcia** jak w poprzednim projekcie: Worker Email Routing parsuje MIME i od razu wysyła wiadomość do funkcji `/inbound`, która dopina odpowiedź do zgłoszenia tylko od jego autora. Kod i próba w prywatnym repozytorium (functions 12/12). Wdrożenie Workera czeka na publiczny `api.verseon.app`.
- **Logowanie w aplikacji desktopowej** przez przeglądarkę systemową i powrót na 127.0.0.1 ([ADR-011](decyzje/011-logowanie-desktop.md), proponowana). Testy jednostkowe, e2e i smoke Electrona zielone.
- **CI:** zadanie `db` było czerwone od 0004 (brak `auth.jwt()` w czystym obrazie). Dodano zaślepkę, [CI](https://github.com/Andrish97/verseon/actions/runs/49997012214) zielone.
- **Produkcja (zgoda właściciela):** migracje 0002–0004 nałożone po świeżej kopii. Poczta konta i jedna sesja włączone. Rejestracja w produkcji nadal zamknięta. Szczegóły w prywatnym dzienniku.
- **Publiczne `api.verseon.app`:** ta sama bramka co na stagingu (tylko dozwolone ścieżki, CORS dla verseon.app, www i app://verseon). Z zewnątrz: zdrowie 200, ścieżki administracyjne 404, `inbound` bez sekretu 403. Worker poczty wdrożony, Email Routing dla contact@ włączony.

## 2026-12-17 · VO-022 · panel admina na produkcji

Za zgodą właściciela na produkcji są migracja 0005, przeładowanie funkcji i panel na admin.verseon.app (ten sam commit co na stagingu). Publiczne API nie ma tras panelu. Szczegóły w prywatnym dzienniku.

## 2026-12-17 · VO-027 · etap C: lokalna baza desktopu

Start etapu C ([karta](etapy/C-fundament.md)). Desktop zakłada katalog danych według §16.1 i bazę `database/workspace.sqlite` na wbudowanym `node:sqlite` z Electrona, bez modułów natywnych. Migracje mają rejestr sum, transakcje i ochronę przed starszą aplikacją. Pierwszy schemat to ustawienia, projekty i metadane plików, dostępne przez most `projects`. Vitest 4/4 i smoke Electron (projekt po restarcie, bez sieci i konta) zielone lokalnie. Panel admina działa na stagingu z zielonymi testami na prawdziwym API, produkcja czeka na migrację 0005.

## 2026-12-17 · VO-022 · panel admina: skrzynka, załączniki, ustawienia maili, logi

Powstał panel admina `apps/admin` (admin.verseon.app, admin-test) na wspólnych stylach, wzorowany na dawnym panelu. Ma skrzynkę z odebranymi, nieprzeczytanymi, wysłanymi, zgłoszeniami i koszem, rozmowę zgłoszenia i odpowiedź wysyłaną od razu przez funkcję serwera, bez kolejki. Załączniki trafiają do prywatnego zasobnika Storage, a podgląd i pobranie działają przez link ważny 5 minut. Są też ustawienia dostawców z kolejnością, limitem i licznikiem, blokady czasowe maili oraz logi z poziomem i doczytywaniem. Migracja 0005 dodaje funkcje kosza z plikami, zgłoszeń z załącznikami i stronicowanych logów (test w CI `db`). Na polecenie właściciela panel testuje system testów na prawdziwym stagingu, nie na atrapie. Test `tests/staging/admin.spec.mjs` w workflow „API stagingu” wysyła prawdziwe maile do skrzynki stagingu. Poprawiono też odstęp ikony od napisu w przyciskach, zakładkach i listach wyboru (`shared-styles`). Za zgodą właściciela strona web z commitu `7dbc503` jest na produkcji (staging i produkcja, próby zielone). Szczegóły wdrożenia panelu w prywatnym dzienniku.

## 2026-12-17 · VO-022 · CAPTCHA, strony kont, jedna sesja; zamknięcie etapów 0 i B

Logowanie, rejestracja, reset i formularz kontaktu wymagają tokenu Turnstile. Bezpośrednie logowanie hasłem w GoTrue jest zamknięte na bramce. Na stagingu działa prawdziwy widżet „VerseOn”. Strony `/login/`, `/login/confirm/`, `/login/reset/` i `/account/` są wdrożone na test.verseon.app. Migracje 0003 (kontakt przez funkcję) i 0004 (jedna sesja, [ADR-010](decyzje/010-jedna-sesja.md)) są nałożone na stagingu. Próba funkcji w CI (11 testów), e2e stron kont z atrapą API (24 testy razem z galerią) i próba kont na stagingu są zielone. Panel boczny galerii wysuwa się teraz nad treścią na każdej szerokości. Etap 0 zamknięty z ograniczeniami w karcie, baza pracy wykonana poza VO-008.

## 2026-12-16 · VO-022 · konta, poczta konta i wsparcie w bazie

Migracja 0002 zakłada profile z nazwą użytkownika, logowanie nazwą, blokady maili (1 h na reset, potwierdzenie i zmianę adresu), stan adresu, anulowanie zmiany adresu, usuwanie konta, dostawców poczty z limitami, lekkie logi oraz zgłoszenia i skrzynkę. Teksty maili konta są w `@verseon/i18n` (pl, en, uk). Wysyłkę wykonuje funkcja kont na serwerze, wywoływana przez hak GoTrue. Na stagingu migracja jest nałożona, a próba `tests/staging` przechodzi: rejestracja, logowanie nazwą, reset, zmiana adresu, usunięcie konta. Produkcja nie wysyła maili konta do czasu zgody właściciela. Szczegóły w prywatnym dzienniku.

## 2026-12-16 · VO-021 · konta i maile testów na stagingu, nazwa zespołu Access

Testy z `tests/staging` zakładają konta `ci+…@test.verseon.app` na prawdziwym stagingu i sprawdzają rejestrację, reset hasła i zmianę adresu z odczytem lokalnej skrzynki stagingu przez Access. Serwer usuwa te konta przy zatrzymaniu stagingu. Przebieg jest zielony, po nim usunięto 3 konta. Workflow uruchamia testy co noc. Zespół Access nazywa się teraz `verseon.cloudflareaccess.com`. Audyt nazw w Cloudflare nie znalazł dawnej marki poza zatwierdzonymi domenami zakończenia (VO-005). Szczegóły w prywatnym dzienniku.

## 2026-12-16 · VO-020 · wspólne komponenty i wygląd

Powstał pakiet `@verseon/shared-ui`: komponenty React na klasach wspólnych stylów (okna, arkusze, potwierdzenia, listy wyboru, menu, podpowiedzi, komunikaty, szuflada, zakładki, pola, wyszukiwarka, kontrola rozmiaru okna, wybór języka). Galeria jest pod `#/ui`, a 12 testów e2e ją sprawdza. Właściciel wybrał ikonę (książka z ekranem), znak „VerseOn” i mniejszą gęstość interfejsu. Powłoka bez górnego paska czeka na akceptację. Opis: [ADR-009](decyzje/009-wyglad.md).

## 2026-12-16 · VO-019 · wdrażanie aplikacji web

test.verseon.app pokazuje teraz aplikację z `apps/web`, wdrażaną z main przez prywatny workflow. Sprawdzono wdrożenie, powrót do poprzedniej wersji i ponowne wdrożenie. Za zgodą właściciela verseon.app i www dostały ten sam commit co staging, a produkcja dostała pierwszą migrację (przed nią zrobiła się kopia). Opis: [silniki pracy](silniki.md).

## 2026-12-16 · VO-018 · migracje bazy

Powstał silnik wersjonowanych migracji (`infra/migrate.py`) z rejestrem sum kontrolnych i próbą w CI na tym samym obrazie Postgres co serwer. Próba obejmuje zastosowanie, ponowienie, wycofanie błędnej migracji i wykrycie zmiany pliku. Staging stosuje migracje z main przy każdym starcie. Pierwsza migracja weszła na staging. Produkcja dostaje migracje osobną operacją po akceptacji właściciela. Opis: [silniki pracy](silniki.md).

## 2026-12-16 · VO-017 · API stagingu za Access dla testów

api-test.verseon.app prowadzi do bramki stagingu na serwerze, za Access z logowaniem GitHub i kontrolą tokenu na serwerze. Studio (supabase.verseon.app) działa tak samo. Automat testów tworzy na czas przebiegu token serwisowy Access ważny tylko dla api-test i po przebiegu go usuwa. Próba przeszła: bez tokenu odmowa, z tokenem Auth stagingu odpowiada, inne ścieżki zamknięte. Szczegóły w prywatnym dzienniku VO-017.

## 2026-12-16 · VO-016 · panele serwera za Access

Na wzór poprzedniego projektu panel administracyjny, Cockpit i Portainer działają pod osobnymi adresami. Wszystkie stoją za Cloudflare Access z logowaniem kontem GitHub właściciela. Serwer dodatkowo sprawdza token Access, więc wejście z pominięciem Cloudflare kończy się odmową. Wszystkie trzy adresy przekierowują do logowania. Polityka właściciela jest ustawiona. Szczegóły w prywatnym dzienniku VO-016.

## 2026-12-16 · VO-009–015 · fundament, silniki testów i wydań

Przyjęto [ADR-008](decyzje/008-desktop-electron.md) (Electron). Powstała przestrzeń robocza npm z przeniesionymi stylami, 105 ikonami i 30 krojami z licencjami, interfejsem React i aplikacją Electron. [Inwentaryzacja](etapy/01-inwentaryzacja.md) rozdziela elementy archiwum na przeniesione, wzorce na później i pominięte.

Lokalnie przeszły:
- lint, typy i 12 testów jednostkowych;
- 4 testy e2e;
- 12 zrzutów (3 języki, 2 urządzenia) w trybie `--all` i `--changed`;
- 4 testy smoke Electrona na buildzie i na spakowanej aplikacji Linux pod xvfb;
- podpis i weryfikacja Ed25519 na kluczu jednorazowym, także odrzucenie zmienionego pliku.

Pełne [CI](https://github.com/Andrish97/verseon/actions/runs/49861649246) jest zielone: web oraz desktop na Ubuntu, Windows i macOS, z buildu i ze spakowanej aplikacji. Prywatny przebieg złożył instalatory testowe na trzech systemach ze smoke 4/4. Próba stagingu potwierdziła rejestrację bez potwierdzenia maila, a produkcja pozostaje zamknięta. Serwer ma codzienne utrzymanie z kontrolami. Dowody w prywatnym dzienniku. Opis: [silniki pracy](silniki.md).

## 2026-12-16 · VO-005 · strona zakończenia na dawnych domenach

Na decyzję właściciela przywrócono na dwóch dawnych domenach stronę informującą o zakończeniu działania usługi (HTTP 410, bez indeksowania). Inne pozostałości poprzedniego produktu nie wracają. Szczegóły w prywatnym dzienniku VO-005.

## 2026-12-16 · VO-005 · usunięcie pozostałości poprzedniego produktu

Na polecenie właściciela usunięto z serwera, Cloudflare i repozytoriów wszystkie pozostałości poprzedniego produktu, łącznie z archiwum dawnej bazy. Operacja nieodwracalna. Końcowa inwentaryzacja serwera bez znalezisk, produkcja zdrowa. Próba z VO-001 nie będzie wykonana. Historia Git zachowana. Szczegóły w prywatnym dzienniku VO-005.

## 2026-12-16 · VO-007 · kopie w osobnym zasobniku

Codzienna kopia produkcji trafia do osobnego zasobnika VerseOn. Przełączenie i kontrolę stanu potwierdziły prywatne przebiegi zapisane w dzienniku VO-007. Do potwierdzenia pozostają nocna kopia z harmonogramu i próba odtworzenia VO-008.

## 2026-12-16 · VO-007 · plan bazy i zasobnik kopii

Spisano [plan przygotowania środowiska](etapy/01-baza.md) z zadaniami VO-007–015. Przygotowano automat przełączenia kopii produkcji do osobnego zasobnika z trybem sprawdzenia, powrotem przy błędzie i trybem cofnięcia. Logikę sprawdzono lokalnie na atrapach magazynu. Na serwerze nie wykonano jeszcze przełączenia, bo zasobnik i klucz tworzy właściciel. Szczegóły w prywatnym dzienniku VO-007.

## 2026-12-16 · VO-002–005 · czysty start

Przyjęto [ADR-007](decyzje/007-czysty-start.md). Sprawdzono [pustą stronę](https://github.com/Andrish97/verseon/actions/runs/49783582867), pakowanie obu indeksów i rozdzielenie środowisk w próbie prywatnej. Usunięto dawne reguły scalania wersji i service workera. Szczegóły prób i procedury powrotu zapisano w prywatnym dzienniku migracji. [Przekazanie](STAN.md) zawiera dalsze zadania.

## 2026-12-16 · VO-003–004 · repozytoria VerseOn

Potwierdzono nazwy obu repozytoriów. Stare katalogi aplikacji i testów porównano z archiwalnym źródłem przed wycofaniem. Zachowano Playwright z lokalnym testem strony. Wydanie i stałe środowiska pozostają osobnym zadaniem.

## 2026-12-16 · VO-003 · porządkowanie repozytoriów

Wycofano stare definicje Actions. Ich źródła zachowano w historii Git oraz w prywatnym archiwum. Zmiana nazwy repozytorium pozostaje do weryfikacji.

## 2026-12-16 · VO-003 · potwierdzenie domeny

Właściciel potwierdził zakup verseon.app. [ADR-006](decyzje/006-domena.md) koryguje pisownię domeny i nazw technicznych. Zmiana nazw repozytoriów pozostaje osobną operacją.

## 2026-12-16 · VO-001–004 · wznowienie

Potwierdzono ponowne pobranie archiwum obu historii. Przygotowano oddzielne puste indeksy strony i panelu. W jednorazowym środowisku testowym potwierdzono rejestrację, logowanie i reset na syntetycznych kontach z lokalnym odbiornikiem poczty. Nie potwierdzono pełnego zamknięcia poprzednich usług ani gotowości stałych środowisk. Dowody i procedury w prywatnym rejestrze VO-004.

## 2026-12-15 · VO-001 · archiwum

Dwa archiwa Git zapisano w prywatnym repozytorium. Sprawdzono zgodność zdalnych identyfikatorów 73 plików z lokalnymi, sumy SHA-256 oraz odtworzenie obu historii z lokalnych pakietów. Zakres kontroli obejmuje Git. Nie potwierdzono uruchomienia całej usługi na czystej instalacji. Dowód i instrukcja znajdują się w prywatnej karcie VO-001.

## 2026-12-15 · VO-002 · odbiór poczty

Przejrzano obsługę poczty przychodzącej i rozdzielono ją od wysyłek z formularza, uwierzytelniania i kolejki. Przygotowano procedurę zamknięcia. Brak potwierdzenia zmian u dostawcy. Nie traktować gotowego polecenia jako dowodu wdrożenia.

## 2026-12-15 · VO-003–006 · ustalenia startowe

Utworzono [rejestr decyzji](decyzje/README.md) oraz [kryteria etapu 0](etapy/00-przejscie.md) na podstawie specyfikacji 1.6 i rozstrzygnięć właściciela. Wyróżniono zadanie profilu wsparcia po zmianach nazw. Nie wybrano technologii desktopowej.
