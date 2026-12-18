# Zasady UI · elementy uniwersalne

Jedno miejsce z zasadami wyglądu i zachowania. Kod: style w `packages/shared-styles` (README z zasadami warstw), komponenty w `packages/shared-ui`, podgląd w galerii `#/ui` aplikacji web. Decyzje: [ADR-009](decyzje/009-wyglad.md) (wygląd), [ADR-014](decyzje/014-strony-i-aplikacja-web.md) (strony i aplikacja).

## Zasady ogólne

- Wygląd tylko ze standardowych klas i komponentów. Bez własnych wariantów i bez stylów w treści HTML (CSP `style-src 'self'`): wartość z danych pokazuje element standardowy (np. `<progress>`). Wyjątek to położenie liczone na żywo (menu, podpowiedzi) ustawiane przez CSSOM, które polityka dopuszcza. Arkusz aplikacji w `@layer page` układa elementy, ale ich nie przerysowuje.
- **Nic nie jest schowane, ucięte ani przesunięte bez zamiaru** (zasada właściciela 2026-12-18). Element nie może wchodzić pod inny, wychodzić poza okno, być przycięty ani zmieniać miejsca przez brak miejsca. Gdy tak się dzieje, układ przebudowujemy. Gdy dzieje się to tylko przy zbyt małym oknie, blokujemy widok (`WindowGuard`). Zrzuty sprawdzamy także pod tym kątem.
- **Rozdzielniki od krawędzi do krawędzi** (zasada właściciela 2026-12-18). Każda linia rozdzielająca (pod paskiem, nad stopką, pod nagłówkiem okna, nad przyciskami okna, między kolumnami, pod przełącznikiem dokumentów) sięga krawędzi okna albo kolumny, bez marginesów; pionowa dochodzi do linii poziomej.
- **Okno w przeglądarce a okno systemowe.** Okno w przeglądarce (`Modal`) ma trzy pasy: nagłówek z tytułem i X, treść, przyciski; pasy rozdziela linia. Natywne okno desktopu nie ma naszego nagłówka (górą jest pasek okna z tytułem), przyciski stoją w stopce przyklejonej do dołu za linią. Arkusz na telefonie: tytuł i przyciski w górnym pasku, pod nim linia.
- **Pasek nad kolumnami: po lewej kolumna, po prawej reszta** (zasada właściciela 2026-12-18). W każdej części paska po lewej stoją kontrolki tego, co pokazuje kolumna pod nią (Plan i Historia, cztery tryby, Widoki), po prawej pozostałe (zwijanie kolumny, Biblioteka, „Pobierz”, potem kontakt, dokumenty i ustawienia w samym rogu). Grupy oddziela odstęp. Bez znaku VerseOn i bez znaczka „Przeglądarka” (nazwa jest w tytule okna i karty; w desktopie zostaje znaczek kanału).
- **Animacje.** Zmiana ikony przycisku (np. na X) z krótkim obrotem, treść po przełączeniu trybu albo Plan/Historia wchodzi łagodnie, przejście kolumna ↔ zasłonka przez View Transitions (kolumny i części paska razem). Przy ograniczeniu ruchu w systemie bez animacji.
- **Każdy przycisk ma jedno miejsce.** Ta sama czynność nie powtarza się na jednym ekranie (np. „Zaloguj się” tylko na pasku górnym).
- **Strefa bez logowania używa stron, aplikacja tylko okien.** Strona główna, instrukcja, polityka, regulamin i 404 to strony z adresem. W aplikacji wszystko poza przestrzenią roboczą otwiera się w oknie (w desktopie w natywnym oknie).
- Teksty tylko z `@verseon/i18n` w trzech językach. Marka zawsze „VerseOn” (komponent `Brand`).
- Każdą zmianę wyglądu sprawdzamy na zrzutach (`npm run screens -- --scenes=… --lang=all`, komputer i telefon) przed commitem. Nowy widok albo okno to nowa scena w `tests/screens/scenes.ts`.

## Paski

| Element | Kiedy | Jak |
|---|---|---|
| Pasek strony (`.topbar`) | Strony bez logowania | Znak (link do strony głównej), „Wstecz” obok znaku, gdy strona ma powrót (`?ret=`), po prawej „Podłącz” (ikona `qr-code`, poza samą stroną „Podłącz”), instrukcja, motyw i język jako ikony, a „Zaloguj się” najdalej po prawej. Na telefonie napisy przycisków (`.btn-label`) chowają się do ikon, pasek ma jeden wiersz |
| Rogi stron kont (`.auth-corner`) | Logowanie, reset, potwierdzenie, konto | Lewy róg: „Strona główna” albo powrót do aplikacji. Prawy róg: „?”, motyw, język |
| Pasek aplikacji (`.app-topbar`, `.ws-bar`) | Przestrzeń robocza | Podzielony jak kolumny pod nim (uwaga właściciela 2026-12-18): części paska mają szerokości kolumn, rozdzielniki kolumn przechodzą przez pasek do górnej krawędzi i da się je chwycić także w pasku. Każda część osobno przechodzi na same ikony z podpowiedziami (`data-compact` na części), gdy pełne napisy się nie mieszczą; kolumna nie zwęzi się poniżej szerokości swojej części paska w wersji z ikonami. Każda kontrolka paska ma ikonę i `title`. Trzy części: Plan/Historia | zwijanie kolumny; cztery tryby | Biblioteka; Widoki | „Pobierz” (tylko web), „Kontakt” (koperta), „?” (dokumenty), ustawienia w rogu. W desktopie to pasek tytułu okna (miejsce na przyciski okna w części skrajnej) |
| Pasek panelu admina (`.admin-bar`) | Panel admina | Jak pasek aplikacji: znak, „Panel admina” i środowisko; zakładki jako przyciski (`ToggleGroup` z ikonami) na środku; motyw i „Wyloguj” po prawej. Treść na całą szerokość okna, bez karty |

## Przyciski i kontrolki

| Element | Kiedy | Jak |
|---|---|---|
| `Button` / `.btn` | Każda czynność | Ikona i napis: `<Icon/><span>napis</span>` (odstęp daje styl). Warianty: `gold` (główna czynność ekranu, jedna), `danger` (usuwanie), `plain` (w tekście). Rozmiary `sm`, `xs`. `busy` w trakcie zapisu |
| `.btn.icon` | Przycisk z samą ikoną | Zawsze `aria-label` i `title` |
| `Menu` | Kilka czynności pod jednym przyciskiem | Np. „Pobierz”: aplikacja web, wersja dla systemu, inne systemy |
| `Select` | Wybór jednej wartości z listy | `iconOnly` na pasku górnym (motyw, język) |
| `ToggleGroup` | 2–5 wzajemnie wykluczających się opcji widocznych naraz | Np. Plan/Historia, status zgłoszeń. Ta sama wysokość i czcionka co pojedynczy przycisk (`--ctl-h`) |
| `Tabs`, `TabsCard`, `tabFromUrl` | Przełączanie sekcji jednego ekranu | Zakładka w adresie (`param`), np. panel admina |
| `Field`, `.inp` | Pole formularza | Etykieta, podpowiedź i błąd powiązane przez `aria` |
| `.inp.code` | Krótki kod do wpisania (strona „Podłącz”) | Duże cyfry o stałej szerokości, wyśrodkowane; `inputMode="numeric"` |
| `SearchField` | Filtrowanie listy | X czyści, Escape czyści |
| `Checkbox` | Włącz/wyłącz z opisem | |
| `EmptyState` | Pusta lista albo widok w przygotowaniu | |
| `OutputCard` (`.output-list`) | Karta wyjścia w kolumnie „Wyjścia” (ADR-016), web i desktop | Nazwa, transporty (ikony `cable`, `lan`, `globe`), stan jako `.tag` (sprzężone, zamrożone, niezależne, wyczernione, rozłączone), podglądy „Teraz” i „Następnie” 16:9. W kolumnie cztery karty dzielą wysokość (`--output-card-h`), dalsze przewijaniem listy; za niska karta pokazuje sam „Teraz”. Galeria: zakładka „Wyjścia” |

## Okna i warstwy

| Element | Kiedy | Jak |
|---|---|---|
| `Modal` | Każde okno w aplikacji i na stronie | X i Escape zamykają, fokus w oknie. Szerokości: domyślna, `.modal--medium`, `.modal--narrow`, `size="doc"` dla dokumentów. `sheet`: na telefonie arkusz od dołu z przyciskami u góry |
| `DialogProvider`, `useDialogs` | Potwierdzenie albo informacja wywołana z kodu | `await confirm({...})` |
| `ToastProvider`, `useToast` | Krótki wynik czynności | Znika po 3 s, błąd zostaje do kliknięcia |
| `Drawer` | Panel z boku nad treścią | Kolumna planu w trybie zasłonki: wysuwa się z lewej pod paskiem (`side="left" below`), pasek zostaje klikalny, Plan/Historia są w środku zasłonki tylko w tym trybie. Pasek: na szerokim oknie jeden przycisk trybu w stałym miejscu (wciśnięty: kolumna przypięta; inaczej zasłonka); w trybie zasłonki dodatkowo przycisk wysuń/schowaj (X przy wysuniętej). Wąskie okno to zawsze zasłonka, bez przycisku trybu |
| `Splitter`, `useStoredWidth` | Rozdzielnik kolumn | Między kolumnami aplikacji i skrzynki panelu: linia 1 px od paska do dołu okna, chwyt szerszy od linii, przeciąganie i klawiatura (strzałki, Home, End) w granicach kolumny, dwuklik przywraca szerokość domyślną; szerokość zapamiętana w przeglądarce. Kolumny płaskie, bez ramek i odstępów między nimi |
| `useFitBar` | Pasek górny bez kolumn | Pasek w trzech częściach zawsze się mieści: gdy pełne napisy nie wchodzą, same ikony z podpowiedziami (`data-compact`). Panel admina; aplikacja mierzy każdą część osobno |
| `.drawer` (szuflada układu) | Spis lub panel, który na wąskim ekranie się chowa | Na komputerze stoi w układzie, ≤ 980 px wysuwa się z lewej |
| `TooltipLayer` | Podpowiedzi z `title` | Raz na aplikację |
| `.qr-scan` | Skaner kodu QR na telefonie i tablecie (strona „Podłącz”) | Obraz z aparatu na całym ekranie, X w rogu (`.qr-scan-close`) w strefie bezpiecznej |
| Okna natywne (desktop) | Ustawienia, dokumenty (instrukcja, polityka, regulamin), kontakt, logowanie (małe okno z widokiem CAPTCHA pod formularzem, ADR-018) | `bridge.openWindow(rodzaj)`: osobne okno systemu z jego przyciskami i X, nasz tytuł na pasku; ta sama treść co `Modal` w web. Krótkie potwierdzenia (`useDialogs`) zostają oknami w oknie, jak systemowe arkusze potwierdzeń |

## Dokumenty

`DocLayout` (style `.doc-*`) dla instrukcji, polityki i regulaminu, na stronie i w oknie (`Modal size="doc"`, w desktopie natywne okno). Nad spisem przełącznik „Instrukcja · Prywatność · Regulamin” (`ToggleGroup` z ikonami): jedyne miejsce polityki i regulaminu. Spis rozdziałów z boku z linią do końca strony, jeden rozdział naraz, karty „Poprzedni / Następny”. Na wąskim ekranie spis jest szufladą z paskiem „Spis treści”, a przełącznik zostaje widoczny nad nim. Na stronie rozdział jest w adresie (`?ch=`). „?” otwiera rozdział dla bieżącego miejsca (pole `manual` w mapie stron `packages/core/src/nav.ts`). Miejsca: „Instrukcja” na pasku strony, „?” na pasku aplikacji i w rogu stron kont.

## Stopka

`SiteFooter` (`.footer`) na stronach bez logowania i na stronach kont przed zalogowaniem: tekst i tylko „Kontakt”. Stoi na dole każdej krótkiej strony (korzeń `#root` przedłuża kolumnę `body`). Aplikacja nie ma stopki.

## Urządzenia

- **Blokady (`WindowGuard`, `BlockingScreen`).** Logowanie, konto, aplikacja i panel admina działają tylko na komputerze albo dużym tablecie. Na telefonie, przy za małym oknie albo po obrocie pojawia się pełnoekranowa blokada z „Wróć”. Blokada może mieć dodatkowe przyciski (`WindowGuard actions`) tylko dla czynności przydatnych na telefonie: panel admina ma tam „Powiadomienia”, które zastępują blokadę oknem od dołu do zamknięcia. Na telefonie działają strona główna, 404, instrukcja, polityka, regulamin i strona „Podłącz urządzenie” (`/xx/connect/`, ADR-017: ekrany i piloty kodem, linkiem albo QR).
- **Strefy bezpieczne.** Strony mają `viewport-fit=cover`. Pasek, stopka, okna i szuflady biorą odstępy z `env(safe-area-inset-*)` przez `--page-pad-left`, `--page-pad-right` i `--safe-bottom`. Nowy element przy krawędzi ekranu używa tych zmiennych.
- **Klawiatura ekranowa.** Zasłania stronę, nie zmienia układu (`interactive-widget=resizes-visual`). Aktywne pole przesuwa się 12 px nad klawiaturę tylko wtedy, gdy byłoby zasłonięte (`installKeyboard`, `--keyboard-h`, `data-keyboard`).
- Atrybuty `<html>` dla stylów: `data-device`, `data-input`, `data-compact`, `data-sheet`, `data-keyboard` (`useDeviceAttributes`).

## Wsparcie

`SupportButton` („Postaw kawę”, ikona `coffee`): karta „Wesprzyj VerseOn” na końcu strony głównej i sekcja „Wesprzyj” w Ustawieniach aplikacji. Nieaktywny do czasu profilu wsparcia.

## Motyw, język, znak

- `ThemeSwitcher`, `LangSwitcher`: dla niezalogowanych same ikony na pasku, po zalogowaniu w ustawieniach.
- `Brand`: znak słowny „VerseOn”. `Icon`: ikony z `packages/shared-styles/icons` (spis w `icons.json`), `animated` dla ikon z ruchomymi częściami.
