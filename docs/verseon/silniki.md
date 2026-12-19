# Silniki pracy VerseOn

[Stan](STAN.md) · [Baza pracy](etapy/01-baza.md) · [ADR-008](decyzje/008-desktop-electron.md)

Repozytorium to przestrzeń robocza npm (Node.js 22). `npm ci` w katalogu głównym instaluje wszystko. Electron pobiera swój plik wykonywalny przy instalacji. Bez desktopu można go pominąć przez `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.

## Układ

| Katalog | Zawartość |
|---|---|
| `packages/shared-styles` | Tokeny, baza, komponenty, układ i narzędzia CSS oraz ikony SVG z archiwum poprzedniego projektu. Opis: `packages/shared-styles/README.md` |
| `packages/shared-ui` | Komponenty React na klasach `shared-styles`: okna, listy wyboru, menu, komunikaty, zakładki, pola, kontrola okna, język. Galeria w aplikacji pod `#/ui` |
| `packages/shared-styles/brand` | Ikona aplikacji (SVG) i skrypt `app-icons.mjs`, który robi z niej PNG dla web i desktopu |
| `packages/i18n` | Języki pl, en, uk, wybór języka, parametry `{nazwa}` i kontrola brakujących kluczy |
| `packages/core` | Kanały (adresy API i strony), typy mostu desktopowego, mapa stron (`nav.ts`) |
| `apps/web` | Interfejs React + Vite, wspólny dla przeglądarki i desktopu. Ścisła polityka CSP. `apps/web/worker` to Worker strony (adresy, przekierowania, 404) |
| `apps/admin` | Panel admina (admin.verseon.app, admin-test) na `shared-ui`: skrzynka wsparcia, ustawienia maili, logi. API pod `/api/*` tego samego hosta |
| `apps/desktop` | Proces główny i preload Electron, protokół `app://verseon`, weryfikacja podpisu aktualizacji, konfiguracja instalatorów |
| `tests/` | Playwright: `e2e` (strona i interfejs), `screens` (zrzuty), `desktop` (smoke Electron). `staging` (node:test, bez zależności): konta i maile konta na prawdziwym stagingu |
| `infra/migrations` | Wersjonowane migracje bazy (`NNNN_nazwa.sql`) i silnik `infra/migrate.py` |
| `verseon/site` | Pusta strona produkcyjna do czasu pierwszego wydania |

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run lint` · `npm run typecheck` | ESLint i TypeScript w trybie ścisłym dla całej przestrzeni |
| `npm run test:unit` | Vitest: pliki `*.test.ts` obok kodu |
| `npm run build:web` | Build interfejsu do `apps/web/dist` |
| `npm run build:admin` | Build panelu admina do `apps/admin/dist` |
| `npm run test:e2e` | Playwright: pusta strona i interfejs na buildzie przez prawdziwy Worker strony (`tests/site-server.mjs`). Zewnętrzne adresy są blokowane |
| `npm run screens -- --changed` | Zrzuty scen, których źródła zmieniły się względem `origin/main` (także niezatwierdzone). `--all`, `--scenes=a,b`, `--lang=pl`, `--devices=desktop`. Galeria: `tests/screens/out/index.html` |
| `npm run build:desktop` | Build interfejsu i procesu Electron do `apps/desktop/dist`. Kanał z `VERSEON_CHANNEL` (`staging` domyślnie, `production`) |
| `npm run test:desktop` | Smoke Electron: okno, ustawienia izolacji, most, ekrany, blokada nawigacji i ścieżek, osobny katalog danych, serwer LAN. Na Linuksie bez ekranu: `xvfb-run -a` |
| `npm run package -w @verseon/desktop -- --dir` | Spakowana aplikacja bez instalatora. Ścieżkę pliku podaje `node apps/desktop/scripts/packaged-path.mjs`, a `VERSEON_APP_PATH` uruchamia na niej ten sam smoke |
| `npm run package:desktop` | Instalatory bieżącego systemu: NSIS (Windows x64, arm64), DMG i ZIP (macOS x64, arm64), AppImage i deb (Linux x64) |
| `npm run check` | Lint, typy, testy jednostkowe, build web i panelu, e2e |
| `node tests/budget.mjs` | Budżet rozmiaru paczki web po buildzie (gzip wejścia, CSS, największej leniwej części), [ADR-015](decyzje/015-wydajnosc.md) |
| `node tests/changes.mjs --base <ref>` | Silnik testów: które zestawy (`web`, `db`, `desktop`, `konta`, `panel`, `strona`) dotyczą zmian od `<ref>` ([ADR-013](decyzje/013-silnik-testow.md)) |
| `node tests/perf/a5-electron.mjs [n]` | Pomiar A5 po `build:desktop` (na Linuksie pod `xvfb-run`): start, pamięć, dwa okna wyjść, opóźnienie zmiany treści, luki klatek. Wynik JSON |

Sceny zrzutów opisuje `tests/screens/scenes.ts`: identyfikator, adres i pliki źródłowe. Nowy widok lub okno dostaje nową scenę. Dane w testach są wyłącznie syntetyczne.

## Kanały i wydania

| | Test | Stabilny |
|---|---|---|
| Nazwa i identyfikator | VerseOn Test · `app.verseon.desktop.staging` | VerseOn · `app.verseon.desktop` |
| API i strona | `api-test.verseon.app` · `test.verseon.app` | `api.verseon.app` · `verseon.app` |
| Gdzie powstaje | Prywatny workflow „VerseOn · instalatory testowe” w `verseon-server`, ręcznie z wybranego ref | `VerseOn · wydanie` z tagu `vX.Y.Z` na main |
| Wynik | Prywatne artefakty na 14 dni | Szkic GitHub Release. Publikuje właściciel |
| Klucz podpisu manifestu | `UPDATE_SIGNING_KEY_STAGING` (prywatne repo) | `UPDATE_SIGNING_KEY` w środowisku `production-release` |

Wydanie stabilne sprawdza, czy tag odpowiada wersji `apps/desktop/package.json` i leży na main. Następnie uruchamia pełną kontrolę oraz smoke spakowanej aplikacji na trzech systemach. Zadanie `release` czeka na zatwierdzenie w środowisku `production-release`. `sign-release.mjs` zapisuje `SHA256SUMS` i jego podpis Ed25519, a przy manifestach aktualizacji także ich podpisy. Bez klucza wydanie stabilne się zatrzymuje.

Klucze tworzy `node apps/desktop/scripts/update-keygen.mjs <katalog poza repo>`, osobno dla każdego kanału. Klucz prywatny trafia wyłącznie do sekretu CI. Klucz publiczny trafia do `apps/desktop/src/update/keys.ts`. Klucze obu kanałów są tam od 2026-12-16, a test sprawdza, że to dwa różne klucze Ed25519. Kanał aktualizacji (adres i automatyczne pobieranie) powstanie przy pierwszym wydaniu.

## Konta i poczta konta

Migracja `0002_konta_poczta_wsparcie.sql` zakłada konta i pocztę konta:
- profil zakładany razem z kontem, nazwa użytkownika (3–20 znaków, zastrzeżone przedrostki);
- logowanie i reset nazwą albo adresem;
- stan adresu i ponowne wysłanie potwierdzenia;
- anulowanie zmiany adresu;
- blokady użytkownika (`cooldown_*`) i adresu (`mail_cooldown_*`, 1 h na reset, potwierdzenie i zmianę adresu);
- usunięcie konta (`delete_user_everything`);
- dostawcy poczty z kolejnością i dziennym limitem oraz lekkie logi z 30-dniową retencją;
- zgłoszenia i skrzynka panelu.

Funkcje panelu i serwera wykonuje tylko `service_role`. Przeglądarka dostaje jawnie wymienione funkcje konta.

Migracja `0003_kontakt_przez_funkcje.sql` przenosi formularz kontaktu do funkcji serwera: przeglądarka nie wywołuje już `save_form_message`.

**Strony kont i motyw.** `apps/web/src/account`: logowanie nazwą albo adresem, rejestracja, przypomnienie hasła, strony linków z maili i zalążek ustawień konta (nazwa, język, adres z anulowaniem zmiany, hasło po podaniu obecnego, wylogowanie, usunięcie po podaniu hasła). Na stagingu przeglądarka wysyła ciasteczko Access do api-test (CORS z poświadczeniami tylko dla test.verseon.app). Język i motyw: domyślnie według przeglądarki; przed zalogowaniem w rogu strony, po zalogowaniu w sekcji „Wygląd i język” ustawień, bez stopki. Motyw: `ThemeProvider` i `ThemeSwitcher` z `shared-ui` (automatyczny, ciemny, jasny), klucz `verseon.theme`, pierwszą klatkę ustawia `public/theme-boot.js`. Widżet CAPTCHA dostaje język i motyw interfejsu. Test: `tests/e2e/account.spec.ts` z atrapą API i Turnstile.

**Jedna sesja.** Migracja `0004_jedna_sesja.sql` według [ADR-010](decyzje/010-jedna-sesja.md): `session_claim`, `session_heartbeat`, `session_release`, `session_is_holder()` w politykach zapisu i hak tokenu GoTrue `custom_access_token_hook`. Interfejs zajmuje konto po wejściu, pyta o przejęcie i co minutę daje znak życia.

**Kontakt.** Przycisk „Kontakt” otwiera okno zgłoszenia (`apps/web/src/support/ContactDialog.tsx`): temat, treść, adres (bez sesji) i CAPTCHA. Funkcja serwera zapisuje zgłoszenie i wysyła autorowi potwierdzenie z numerem (`authEmail.contactConfirm.*`). Odpowiedź na potwierdzenie trafia na contact@ i wraca do zgłoszenia przez Worker poczty (prywatne repozytorium). Test: e2e „okno kontaktu”, scena zrzutów `contact`.

**Logowanie w aplikacji desktopowej** ([ADR-018](decyzje/018-logowanie-desktop-okienko.md), zastępuje odrzuconą ADR-011). Aplikacja działa bez konta. W Ustawieniach (sekcja „Konto”) „Zaloguj się” otwiera małe natywne okno `#/okno/login` (420 × 460) z formularzem aplikacji (`apps/web/src/account/DesktopLogin.tsx`). Pod formularzem proces główny (`apps/desktop/src/auth/captcha.ts`) kładzie `WebContentsView` ze stroną kanału `/xx/desktop-captcha/?action=login&theme=…` (sam widżet Turnstile, przezroczysta, bez paska i stopki, `apps/web/src/account/DesktopCaptcha.tsx`): osobna sesja w pamięci (`verseon-captcha`), sandbox, bez preloadu i mostu, nawigacja i nowe okna zablokowane, uprawnienia odrzucane. Miejsce widoku podaje formularz (`placeCaptcha`). Strona oddaje token tylko we fragmencie adresu (`#token=…`), proces główny czyta go z `did-navigate-in-page` przez `captchaToken` z `@verseon/core` (źródło strony kanału i ścieżka) i nigdy nie przekazuje do interfejsu (ten dostaje tylko „gotowe”, `onCaptcha`). `login(login, hasło)` woła `/functions/v1/auth/login` kanału, token jest jednorazowy (widok wydaje nowy po każdej próbie). Sesja trafia do pamięci `app://verseon`, potem zajęcie konta (`desktop`, przejęcie jak w web) i okno się zamyka; główne okno i ustawienia widzą zmianę przez zdarzenie `storage`. Rejestracja i reset: linki do `/xx/login/` w przeglądarce systemowej. Testy podstawiają stronę i API zmiennymi `VERSEON_TEST_SITE` i `VERSEON_TEST_API` (tylko `http://127.0.0.1:port`). Testy: `captchaToken` w `packages/core/src/index.test.ts`, e2e strony widżetu w `tests/e2e/account.spec.ts`, smoke Electrona „logowanie w małym oknie” (widok bez mostu, token nie trafia do interfejsu, jednorazowość, zapis sesji).

**CAPTCHA.** Logowanie hasłem, rejestracja, reset, ponowne wysłanie potwierdzenia i formularz kontaktu wymagają tokenu Cloudflare Turnstile (`captcha_token`). Funkcja sprawdza go po stronie serwera razem z nazwą hosta strony. Bezpośrednie logowanie hasłem, rejestracja i reset w GoTrue są zamknięte na bramce, a z GoTrue zostają odświeżenie sesji, weryfikacja linku, wylogowanie i konto zalogowanego. Na stagingu automaty podają testowy token Cloudflare `XXXX.DUMMY.TOKEN.XXXX`.

Teksty maili konta to klucze `authEmail.*` w `@verseon/i18n` (pl, en, uk). Funkcja wysyłki dostaje je przy wdrożeniu. Linki w mailach prowadzą na strony `/login/confirm/` i `/login/reset/` z `token_hash` i `lang`. Strona sama weryfikuje token przez `verifyOtp`. Funkcje serwera i ich próba są w prywatnym repozytorium.

## Serwer LAN desktopu (VO-031)

`apps/desktop/src/lan` ([ADR-020](decyzje/020-serwer-lan.md)): `server.ts` (`node:http` i `ws`, bez Electrona) i `host.ts` (rejestr `PairingRegistry` z `@verseon/core` na czas działania aplikacji). Serwer jest wyłączony, dopóki interfejs nie wywoła `window.verseon.lan.start()`; `stop()`, `status()`, `grant(nazwa, zakres, wyjście)` i `revoke(id)` przez kanały `lan:*`. Słucha na pierwszym prywatnym adresie IPv4 (`lanAddress`), nigdy na `0.0.0.0`. Ścieżki: `POST /api/v1/pairing/claim`, `GET /api/v1/session`, gniazdo `/api/v1/ws` (pierwsza wiadomość `{type: 'auth', token}`, potem `{command}` z `ack` albo `error`); reszta 404. Dozwolone tylko własne `Origin` albo brak i dokładny `Host`. Testy: `apps/desktop/src/lan/server.test.ts` (prawdziwe gniazdo) i smoke Electrona „serwer LAN tylko po włączeniu”, który podstawia adres `VERSEON_TEST_LAN_HOST=127.0.0.1` (inna wartość jest pomijana).

## Lokalna baza desktopu (VO-027)

`apps/desktop/src/data`: wbudowany `node:sqlite` z Electrona (bez modułów natywnych) w katalogu danych kanału, układ z §16.1. Migracje w `migrations.ts`: kolejne wersje w transakcji z rejestrem sum SHA-256. Zastosowanej migracji nie wolno zmieniać, poprawka to kolejna wersja. Starsza aplikacja nie otworzy nowszej bazy. Interfejs dostaje `window.verseon.data()` i `plans.list/get/save` (bez projektów, ADR-019). Magazyn plików (`assets.ts`, migracja 2): import do `assets/*` z sumą SHA-256 przez `temp/*.part`, deduplikacja w obrębie rodzaju, powiązania `asset_links` z potwierdzeniem przy usuwaniu używanego pliku, sprzątanie resztek przy starcie; most do interfejsu powstanie razem z modułem Multimedia. Pieśni i śpiewniki (migracja 3, `songs.ts`) spełniają kontrakt `SongRepository` z `@verseon/core`; ten sam zestaw testów (`@verseon/core/songs.contract`) uruchamia każdy adapter. Ogłoszenia (migracja 4, `announcements.ts`) tak samo z kontraktem `AnnouncementRepository` i zestawem `@verseon/core/announcements.contract`. Multimedia (migracja 5, `media.ts`) z kontraktem `MediaRepository` i zestawem `@verseon/core/media.contract`; wpis rejestruje powiązanie w magazynie plików. Plany (migracja 6, `plans.ts`; ta sama migracja usuwa tabelę `projects`, ADR-019) z kontraktem `PlanRepository` i zestawem `@verseon/core/plans.contract`. Biblia (migracja 7, `bible.ts`: wydania, wersety, mapy na `org`) z kontraktem `BibleRepository` i zestawem `@verseon/core/bible.contract`. Testy: `npm run test:unit` (`workspace.test.ts`) i `npm run test:desktop` (plan po restarcie aplikacji). Opis w [karcie etapu C](etapy/C-fundament.md).

## Panel admina (VO-022)

`apps/admin` to panel jak w poprzednim projekcie, na wspólnych stylach i komponentach:

- **Skrzynka:** odebrane, nieprzeczytane, wysłane, zgłoszenia (numer, stan, filtr), kosz z opróżnianiem i automatycznym usuwaniem po 30 dniach, rozmowa zgłoszenia, przypisanie do zgłoszenia, szukanie.
- **Odpowiedź:** wychodzi od razu przez funkcję serwera i tych samych dostawców co maile konta, bez kolejki. Numer zgłoszenia trafia do tematu, nadawca i `Reply-To` to skrzynka wsparcia, stopka w języku zgłoszenia (`authEmail.adminReply.*`). W zgłoszeniu tylko na adres autora. Zapis w wysłanych przez `save_outbound_message`.
- **Załączniki:** prywatny zasobnik Storage `message-attachments`, do 10 MB na plik. Poczta przychodząca zapisuje załączniki razem z wiadomością. Podgląd i pobranie linkiem ważnym 5 minut. HTML maila wyświetla ramka bez skryptów.
- **Ustawienia maili:** kolejność i aktywność dostawców, limit dzienny i licznik użycia, blokady czasowe maili. Bez kolejki i crona.
- **Logi:** `mail_function_logs` z filtrem poziomu i doczytywaniem starszych wpisów.

Migracja `0005_panel_admina.sql` dodaje funkcje kosza z plikami (`get_trash_attachments`, `cleanup_trash`), zgłoszenia z załącznikami (`get_report`, `get_report_attachments`, `get_attachment`) i stronicowane logi (`mail_logs_page`), wyłącznie dla `service_role`. Test w CI `db`. API panelu, dostęp przez Access i wdrożenie opisuje prywatne repozytorium serwera.

Migracja `0006_wykluczenia_panelu.sql` dodaje wykluczenia panelu: tabela wzorców adresów `admin_exclusions` (`*` jako dowolny ciąg, wzorce automatyczne `ci+*@test.verseon.app` i `panel-*@test.verseon.app`), `is_excluded_email`, listy skrzynki i zgłoszeń z parametrem `p_show_excluded` („Pokaż wykluczone”), liczniki bez wykluczonych i funkcje zakładki (`admin_exclusions_list`, `admin_exclusion_add`, `admin_exclusion_remove`), wyłącznie dla `service_role`. Test w CI `db`. Migracja `0007_wykluczenia_kont.sql` dodaje wzorce nazw kont (bez „@”): wiadomości z adresu konta o pasującej nazwie są wykluczone, `is_excluded_user(uuid)` dla przyszłych statystyk, lista wzorców z rodzajem i liczbą kont. Migracja `0008_powiadomienia_panelu.sql` dodaje powiadomienia panelu (Web Push, krok 6a, jak w poprzednim projekcie): urządzenia `admin_push_subscriptions` z rodzajami `mail` i `ticket` oraz funkcje `push_admin_subscribe`, `push_admin_unsubscribe`, `push_admin_get`, `push_admin_targets` (nadawca wykluczony adresem albo kontem nie ma adresatów) i `push_admin_result` (wygasłe 404/410 albo po 10 błędach usuwane), wyłącznie dla `service_role`. Wysyła funkcja serwera od razu po zapisie maila albo zgłoszenia, bez kolejki. Panel ma `sw.js` (tylko `push` i kliknięcie, bez pamięci podręcznej), manifest PWA i okno „Powiadomienia” (dzwonek na pasku; na telefonie przycisk na ekranie blokady). Klucz VAPID jest osobny dla środowiska i nie trafia do repozytorium. Test w CI `db`, wysyłkę z odszyfrowaniem sprawdza próba funkcji w CI serwera. Migracja `0009_kody_podlaczenia.sql` dodaje kody strony „Podłącz” (ADR-017): `connect_codes` (kod 6 cyfr ważny krótko i zwalniany po wygaśnięciu, długi losowy klucz urządzenia ważny do odwołania, typ `output` albo `remote`, nazwa, operator) i funkcje `create_connect_code`, `resolve_connect_code`, `revoke_connect_code`, wyłącznie dla `service_role`. Limity nieudanych prób trzyma `auth_rate_limits` z migracji 2. Migracja `0010_zeptomail_pierwszy.sql` ustawia ZeptoMail jako pierwszego dostawcę maili (limit 1000 dziennie, Brevo drugi jako zapas); dalsze zmiany w panelu admina.

**Testy:** na prawdziwym stagingu, nie na atrapie. `tests/staging/admin.spec.mjs` (Playwright, konfiguracja `tests/staging/playwright.config.mjs`) otwiera admin-test z tokenem Access przebiegu. Test wysyła zgłoszenie z formularza, odpowiada z panelu z załącznikiem, sprawdza mail w skrzynce stagingu i pobranie pliku. Potem usuwa wiadomości przez kosz, zapisuje i przywraca ustawienia oraz filtruje logi. Zrzuty trafiają do `tests/staging/out`, a w workflow do artefaktu. Adres testu to `panel-<przebieg>@test.verseon.app`, bo panel ukrywa adresy `ci+…`. Uruchamia go prywatny workflow „VerseOn · testy stagingu” (zestaw `panel`) na wersji panelu wdrożonej na admin-test. Ścieżkę poczty przychodzącej z załącznikami sprawdza próba funkcji w CI serwera.

## Migracje bazy

Każda zmiana schematu to nowy plik `infra/migrations/NNNN_nazwa.sql`: numeracja ciągła, bez `BEGIN`/`COMMIT`. Silnik otacza każdy plik transakcją z blokadą doradczą i `lock_timeout` i zapisuje go w `verseon.schema_migrations` z sumą SHA-256. Zastosowanego pliku nie wolno zmieniać, bo silnik zatrzyma pracę. Poprawka to kolejna migracja. Migracja destrukcyjna wymaga planu naprawy i zgody właściciela.

- `python3 infra/migrate.py check -- psql …` pokazuje oczekujące migracje i niczego nie zmienia.
- `python3 infra/migrate.py apply -- psql …` stosuje oczekujące migracje po kolei. Błąd wycofuje całą migrację.
- `python3 -m unittest infra/test_migrate.py` sprawdza zasady plików. Z `VERSEON_TEST_PSQL` sprawdza też silnik na pustej bazie.

Staging dostaje migracje z main przy każdym starcie. Produkcja dostaje je tylko przez osobną operację po akceptacji właściciela. Procedura jest w prywatnym repozytorium serwera.

## Adresy strony, 404 i aplikacja web (ADR-014)

Jedna mapa stron w `packages/core/src/nav.ts`, jak `nav-map` poprzedniego projektu: adres każdej strony, rodzic dla „Wstecz”, lista `from` dla powrotów `?ret=` (łańcuch do 4 poziomów, bez tagu języka) i mapa dawnych adresów `REDIRECTS`. Strony mają tag języka: `/pl/`, `/en/login/`, `/uk/privacy/`.

- **Worker strony** (`apps/web/worker/index.ts`, wdraża go prywatny `web.mjs`): strona bez tagu albo dawny adres daje 302 na adres z tagiem z `?lang=` (linki z maili) albo `Accept-Language`, z pozostałymi parametrami. Brak końcowego „/” przy tagu daje 301. Nieznany adres dostaje `index.html` z kodem 404, a adres zostaje w pasku. Nagłówki bezpieczeństwa i CSP (zmienna `CSP`) dokłada Worker.
- **Interfejs:** widok z adresu (`apps/web/src/App.tsx`), przejścia bez przeładowania przez History API (`site/router.ts`). Język z tagu, potem zapamiętany wybór i przeglądarka. Zmiana języka podmienia tag w adresie.
- **Strony:** strona główna tylko bez logowania (zalogowany trafia do `/xx/app/`), instrukcja, polityka prywatności, regulamin, 404, ze stopką. Aplikacja (`apps/web/src/workspace/Workspace.tsx`) ma pasek z §3.1 w trzech częściach: plan/historia i zwijanie lewej kolumny (zasłonka poniżej 1200 px), cztery tryby z biblioteką w Biblii i Pieśniach, widoki, ustawienia (okno) i instrukcja (okno z przejściem do polityki i regulaminu). Biblioteka i widoki zastępują przestrzeń i mają powrót. W web także „Pobierz”. W desktopie pasek jest paskiem tytułu okna, a ustawienia i instrukcja otwierają się jako natywne okna (`window.verseon.openWindow`, kanał `window:open`, okno nad głównym, jedno na rodzaj, widok `#/okno/<rodzaj>` tej samej paczki). Treść okien (`SettingsBody`, `DocWindowBody`) jest wspólna z oknami `Modal` w web. Zmiana języka i motywu w oknie ustawień przechodzi do głównego okna zdarzeniem `storage`. Test: smoke Electrona „ustawienia i instrukcja w natywnych oknach”. Wejście do aplikacji web zajmuje konto (jedna sesja, przejęcie jak w ustawieniach konta). Logowanie ze strzałką na stronę główną. Logowanie, konto i aplikacja tylko na komputerze albo dużym tablecie (`WindowGuard`). W aplikacji instrukcja i polityka otwierają się w oknie, a „Pobierz” daje aplikację web (manifest) albo instalator systemu. Adresy instalatorów (`DOWNLOADS` w `site/Site.tsx`) pojawią się przy pierwszym wydaniu.
- **Podłącz urządzenie** (ADR-017, `apps/web/src/connect/`): strona `/xx/connect/` bez konta i bez blokady telefonu, „Podłącz” na pasku stron. Pole na 6-cyfrowy kod (`parseConnectCode` w `@verseon/core`), link `?k=` sprawdza kod od razu i znika z adresu, potwierdzenie w oknie, potem stan „Połączono”. Na telefonie i tablecie „Skanuj QR” jak w poprzednim projekcie: aparat na całym ekranie, `BarcodeDetector`, a bez niego (iOS) `jsqr` (Apache-2.0) pobierany dopiero przy skanowaniu; bez aparatu zdjęcie z pola pliku. Kod QR prowadzi tylko na stronę „Podłącz” na verseon.app, test.verseon.app albo w sieci lokalnej (`connectUrl`). Worker wysyła `Permissions-Policy: camera=(self)`. Kod rozstrzyga funkcja serwera kanału `POST /functions/v1/connect/resolve` (`connect/resolve.ts`): liczy tylko nieudane próby, 10 na 10 minut z adresu i 200 na godzinę łącznie; po łącznym limicie odpowiada `captcha_required`, a strona pokazuje pod polem widżet Turnstile (akcja `connect`) i ponawia z tokenem. Odpowiedź: typ, nazwa, operator i klucz urządzenia. Poza produkcją funkcja zna kody pokazowe `111111` (ekran) i `222222` (pilot).
- **Teksty:** klucze `home.*`, `manual.*`, `privacy.*`, `terms.*`, `help.*`, `notFound.*`, `download.*`, `connect.*`, `nav.page.*` w `@verseon/i18n`.
- **Testy:** `packages/core/src/nav.test.ts` (mapa) i e2e `tests/e2e/routes.spec.ts` (przekierowania, 404, powroty, aplikacja bez przeładowań). Strona „Podłącz”: e2e `tests/e2e/connect.spec.ts` z atrapą funkcji (zły kod, link `?k=`, limit prób, CAPTCHA po łącznym limicie, telefon bez blokady), próba funkcji w CI serwera, test jednostkowy w `packages/core/src/pairing.test.ts`. Sceny zrzutów `home`, `manual`, `privacy`, `terms`, `not-found`, `connect`, `connect-error`, `connect-captcha`, `connect-done` (atrapa funkcji w polu `before` sceny).

## Wydajność (ADR-015)

Podział kodu na części z pobieraniem w tle następnego kroku (`apps/web/src/App.tsx`), słowniki en i uk osobno (`loadLang` w `@verseon/i18n`, start w `main.tsx`), service worker z plikami wydania (`apps/web/sw-plugin.ts`, rejestracja tylko na https) i budżet rozmiaru w CI (`tests/budget.mjs`: wejście JS 110 kB, CSS 30 kB, największa część widoku 40 kB, biblioteka pobierana dopiero po czynności użytkownika, dziś `jsqr`, 50 kB, wszystko gzip).

## Wdrażanie aplikacji web

Aplikację web wdraża prywatny workflow „VerseOn · aplikacja web” z wybranego ref tego repozytorium:

1. **staging**: wymaga zielonego CI commita, build `apps/web`, wdrożenie na test.verseon.app (za Access) i sprawdzenie, że działa nowa wersja;
2. **produkcja**: verseon.app, tylko ten sam commit, który działa na stagingu, z udanymi testami stagingu tego commita i tylko po zgodzie właściciela;
3. **powrót**: poprzednia wersja jednym uruchomieniem.

Wdrożenie nie uruchamia testów ([ADR-013](decyzje/013-silnik-testow.md)). Nagłówki, ścieżki i odmowę bez Access sprawdza zestaw `strona` silnika testów.

Plik `version.json` dodaje wdrożenie, a nagłówki Worker strony. Paczka używa ścieżek od korzenia (`base: '/'`): strony mają adresy z tagiem języka według mapy stron, a Electron serwuje paczkę pod `app://verseon/` (korzeń to od razu aplikacja). CSP dopuszcza Turnstile (`challenges.cloudflare.com`) i API obu środowisk.

## Silnik testów

Testy działają osobno od wdrożeń ([ADR-013](decyzje/013-silnik-testow.md)), punktowo, dla tego, co się zmieniło:

| Gdzie | Zestawy | Kiedy |
|---|---|---|
| CI publiczne | `web`, `db`, `desktop` (dokumentacja zawsze) | każdy push, zestawy według `tests/changes.mjs`; commit z udanym CI na innej gałęzi nie jest testowany drugi raz |
| „VerseOn · testy stagingu” (prywatne) | `api`, `konta`, `panel`, `strona` | ręcznie z `ref` i `suites` (`auto`, `all` albo lista) oraz co noc z main (`auto`) |

W trybie `auto` zestawy stagingu wynikają ze zmian od ostatniego udanego przebiegu w obu repozytoriach. Stos stagingu startuje tylko dla `api`, `konta` i `panel`. Testy nie wdrażają: `panel` i `strona` sprawdzają commit, który działa na admin-test i test.verseon.app. W trybie `auto` inna wersja na stagingu oznacza przebieg bez wyniku, a przy jawnym wyborze błąd. Udany przebieg zostawia artefakt `testy-<sha>` (30 dni). Wdrożenie produkcji go wymaga i nie powtarza testów.

## Testy na stagingu

`tests/staging` uruchamia prywatny workflow „VerseOn · testy stagingu” (zestawy `konta` i `panel`) z testowanego commita tego repozytorium. Migracje i teksty staging dostaje zawsze z main. Workflow tworzy token Access ważny przez czas przebiegu i po przebiegu go usuwa. Lokalnie, bez tokenu, testy są pomijane.
Testy funkcji kont używają chronionej ścieżki `/_ci/functions/v1/`. Tylko tam automat może użyć testowej CAPTCHA. Klient desktopowy korzysta ze zwykłej ścieżki i rzeczywistego wyzwania.

- **Konta:** wyłącznie `ci+<przebieg>-<znacznik>@test.verseon.app`, zakładane przez testy. Serwer usuwa je przy zatrzymaniu stagingu, a przy starcie usuwa konta starsze niż godzina. Inne konta stagingu zostają.
- **Poczta:** Auth stagingu wysyła do lokalnej skrzynki na serwerze, więc nic nie wychodzi na zewnątrz i nie są potrzebne reguły poczty w Cloudflare. Testy czytają skrzynkę przez `api-test.verseon.app/_inbox/api/v1/…`: tylko odczyt i usuwanie, za Access. Po teście usuwają swoje wiadomości.
- **Zakres:** rejestracja z nazwą i logowanie nazwą przez funkcje kont z testowym tokenem CAPTCHA, odmowa bez tokenu i zamknięte bezpośrednie logowanie w GoTrue, reset hasła linkiem `/login/reset/` (działa raz, po zmianie przychodzi powiadomienie), zmiana adresu (link tylko na nowy adres, stary dostaje powiadomienie), usunięcie konta po ponownym potwierdzeniu hasłem. Maile wysyła funkcja kont przez hak GoTrue do skrzynki stagingu. Potwierdzenie rejestracji mailem sprawdza próba funkcji w CI prywatnego repozytorium (staging ma rejestrację bez potwierdzenia, VO-015). Maile produkcyjne wychodzą dopiero po zgodzie właściciela.

## Przepływ zmiany

1. Gałąź robocza, `npm run check`, testy migracji, gdy zmienia się schemat.
2. CI zielone, scalenie do main.
3. Staging: migracje przy najbliższym starcie, wdrożenie web i panelu, „testy stagingu” dla tego commita.
4. Zgoda właściciela, potem produkcja: migracja, wdrożenie web i panelu (bez ponownych testów), wydanie desktopu z tagu.

Instrukcja operacji serwera i Cloudflare leży w prywatnym repozytorium serwera.

## CI

`VerseOn · CI` działa przy każdym pushu na main i gałęzie `claude/**` oraz przy pull requestach. Zadanie **plan** sprawdza dokumentację i wybiera zestawy (`tests/changes.mjs`, baza: poprzedni commit main, rozgałęzienie od main albo baza pull requestu):

- **web** — lint, typy, testy jednostkowe, build, e2e i zrzuty zmienionych scen jako artefakt;
- **db** — migracje na czystej bazie tego samego obrazu Postgres co serwer: zastosowanie, ponowienie, wycofanie błędnej migracji, wykrycie zmiany pliku;
- **desktop** — Ubuntu, Windows i macOS: build, smoke z buildu, `--dir` i smoke spakowanej aplikacji.

Publiczne CI nie publikuje instalatorów.
