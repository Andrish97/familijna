# ADR-014 · Strony publiczne, aplikacja web i przycisk „Pobierz”

Data 2026-12-17 · Status: **Przyjęta** (polecenie właściciela z 2026-12-17) · Decyduje: właściciel · VO-022 · powiązane: [ADR-009](009-wyglad.md), [ADR-013](013-silnik-testow.md)

## Problem i ograniczenia
Strona verseon.app ma strony dla wszystkich (strona główna, instrukcja, polityka prywatności) i aplikację po zalogowaniu. Trzeba ustalić, kto widzi którą stronę, gdzie są język i motyw, na jakich urządzeniach działa logowanie i aplikacja oraz jak pobrać aplikację.

## Opcje i podstawa wyboru
Rozstrzygnięcie właściciela. Wzorce z poprzedniego projektu: mapa stron z powrotami, stopka stron publicznych, kontrola urządzeń i obsługa klawiatury ekranowej.

## Decyzja i skutki
- **Strona główna tylko bez logowania.** Zalogowany użytkownik wchodzący na stronę główną trafia od razu do aplikacji.
- **Paski.** Strony (strona główna, 404, instrukcja, polityka, regulamin) mają pasek strony, a logowanie, reset i potwierdzenie przyciski w rogach. Aplikacja ma własny pasek z §3.1 specyfikacji (nawigacja, ustawienia, później cztery tryby), ten sam w web, PWA i desktopie, gdzie jest paskiem tytułu okna z systemowymi przyciskami ([ADR-009](009-wyglad.md)). Na Windows i Linuksie znak „VerseOn” po lewej, a przyciski okna po prawej. Na macOS po lewej przyciski okna, a nazwa jest w obowiązkowym pasku menu systemu, więc pasek nie pokazuje znaku. Na nim „Pobierz” (tylko web), „Pomoc” (instrukcja, polityka, regulamin, kontakt) i „Ustawienia”. Aplikacja web i desktopowa różnią się jak najmniej (§2.1 specyfikacji).
- **Regulamin** świadczenia usług drogą elektroniczną (`/xx/terms/`) obok instrukcji i polityki: strony dostępne ze strony głównej (stopka), w aplikacjach okna.
- **Instrukcja, polityka i regulamin w jednym układzie** (polecenia właściciela 2026-12-17 i 2026-12-18): układ instrukcji z poprzedniego projektu, komponent `DocLayout` z `shared-ui` i style `.doc-*`. Nad spisem przełącznik „Instrukcja · Prywatność · Regulamin”, który jest jedynym miejscem dokumentów. Spis rozdziałów z boku z linią do końca strony, jeden rozdział naraz, karty „Poprzedni / Następny”, na wąskim ekranie szuflada. Na stronach dokumenty otwiera „Instrukcja” na pasku (rozdział w `?ch=`, „Wstecz” obok znaku). W aplikacji otwiera je „?” na pasku, w desktopie w natywnym oknie. Stopka ma tylko „Kontakt”. W aplikacji „Kontakt” to ikona koperty na pasku.
- **„Postaw kawę”** (polecenie właściciela 2026-12-18): na stronach karta „Wesprzyj VerseOn” na końcu strony głównej, w aplikacji sekcja „Wesprzyj” w oknie Ustawień. Przycisk jest nieaktywny, dopóki nie powstanie profil wsparcia (VO-006).
- **Pasek strony:** instrukcja, motyw, język i „Zaloguj się” najdalej po prawej.
- **Jedna sesja** ([ADR-010](010-jedna-sesja.md)) obowiązuje także w aplikacji web: wejście zajmuje konto, konto otwarte gdzie indziej daje pytanie o przejęcie. Bez połączenia aplikacja działa dalej, a zapisy w chmurze i tak chroni baza.
- **„Pobierz” w aplikacji.** Na pasku aplikacji web przycisk „Pobierz” z dwiema opcjami: zainstaluj aplikację web albo pobierz wersję dla swojego systemu. Trzecia pozycja otwiera okno z wersjami dla innych systemów. W aplikacji desktopowej przycisku nie ma.
- **Język i motyw.** Domyślnie język systemu albo przeglądarki i motyw automatyczny według systemu. Na stronach dla niezalogowanych przełączniki to same ikony. Po zalogowaniu, także w aplikacji web, są tylko w ustawieniach.
- **Logowanie** ma strzałkę powrotu na stronę główną.
- **Urządzenia.** Strona główna, instrukcja i polityka działają na każdym urządzeniu. Logowanie, konto i aplikacja tylko na komputerze albo dużym tablecie (`WindowGuard`). Panel admina tak samo.
- **Stopka** jak w poprzednim projekcie na stronach, które nie są aplikacją: strona główna, logowanie, instrukcja, polityka, 404.
- **Aplikacja na jednej stronie, bez przeładowań.** Przejścia w obrębie strony nie przeładowują dokumentu. W aplikacji instrukcja, polityka prywatności i regulamin otwierają się w oknie. Poza aplikacją są osobnymi stronami.
- **Okna.** W przeglądarce okna `Modal` z X, jak w całej aplikacji. W aplikacji desktopowej te same okna (instrukcja, polityka, „Pobierz”, ustawienia) otwierają się jako osobne okna Electrona (`BrowserWindow` z `parent` i `modal`) z natywnym paskiem systemu, jak główne okno ([ADR-009](009-wyglad.md)): na macOS przyciski w rogu, na Windows i Linuksie systemowe przyciski w kolorach aplikacji. Treść jest ta sama.

## Zasady UI: klawiatura ekranowa (jak w poprzednim projekcie)
Klawiatura zasłania stronę i nie zmienia układu: `<meta name="viewport" content="…, interactive-widget=resizes-visual">`. Gdzie jest VirtualKeyboard API (Chrome na Androidzie), aplikacja przejmuje ustawienie widoku (`navigator.virtualKeyboard.overlaysContent = true`) i jednym płynnym ruchem stawia aktywne pole 12 px nad klawiaturą, tylko gdy klawiatura by je zasłoniła. Bez API (Safari) przesuwa przeglądarka. Wysokość klawiatury trafia do `--keyboard-h`, a `<html data-keyboard>` oznacza otwartą klawiaturę. Klawiatura nie jest powodem blokady „za małe okno”. Kod: `packages/shared-ui/src/keyboard.ts`.

## Weryfikacja i powrót do tematu
Testy e2e `tests/e2e/routes.spec.ts` (przekierowanie zalogowanego do aplikacji, strzałka w logowaniu, okna instrukcji i polityki w aplikacji bez przeładowania) i zrzuty scen. Do tematu wracamy przy pierwszym wydaniu (adresy instalatorów) i przy PWA offline.
