# Etap 0 · przygotowanie VerseOn

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Rejestr decyzji](../decyzje/README.md)

Kolejność chroni możliwość powrotu do dawnego produktu bez przenoszenia kont. Zadania poniżej są kryteriami pracy. Faktyczne wykonanie potwierdza wpis w dzienniku ze wskazaniem dowodu.

| ID | Odpowiedzialność i zakres | Warunek odbioru |
|---|---|---|
| VO-001 | Inżynier przygotowuje prywatną kopię źródeł i konfiguracji. Właściciel zapewnia przechowywanie poza środowiskiem roboczym | Zgodne sumy, historia obu repozytoriów, próba z pustą bazą na odrębnej maszynie. Bez eksportu danych klientów. [ADR-002](../decyzje/002-archiwum.md) |
| VO-002 | Operator zamyka dawne strony i dostęp aplikacji. Właściciel obsługuje konta zewnętrzne | Dla każdej starej domeny i www sprawdzić stronę główną i podstronę. Oczekiwany HTTP 410, robots.txt dostępny dla robotów. Osobno potwierdzić brak rejestracji, dostępu starych sesji, wysyłek i uruchomień okresowych. Sprawdzić usuwanie wyników Google i Bing |
| VO-003 | Inżynier porządkuje nazwy według [ADR-006](../decyzje/006-domena.md) | Dla każdej zmiany zapisać stary i nowy identyfikator, zależności, kolejność, test i powrót. Objąć repozytoria, środowisko pracy, automaty, serwer, DNS, usługi dostawców, kod, zasoby i teksty |
| VO-004 | Inżynier przygotowuje środowiska i pocztę. Właściciel potwierdza domenę u dostawcy | W testach poczta pozostaje lokalna. W produkcji rejestracja i wysyłka pozostają zamknięte do pozytywnej próby według [ADR-004](../decyzje/004-poczta.md). Brak odpowiedzi dostawcy nie blokuje porządkowania nazw |
| VO-005 | Osoba sprawdzająca wykonuje końcowy audyt | Brak starej marki na aktywnych ścieżkach. Dla każdego wyjątku w historii, archiwum albo komunikacie zamknięcia podać przyczynę, zakres i datę kolejnego przeglądu. Sprawdzić także wygenerowaną stronę, ikony, linki, e-maile i cache po aktualizacji |
| VO-006 | Po zmianie nazw właściciel kończy profil BuyCoffee, zespół podpina link | Potwierdzić nazwę, logo, opis, adres profilu, verseon.app, kwoty, stare linki i wpłaty cykliczne. Sprawdzić stopkę, FAQ i pomoc bez składania płatności. To zadanie po etapie 0 |

## Zasada przełączania

Przed modyfikacją odczytać bieżący stan. Sprawdzić współdzielone usługi i zachować działające klucze tam, gdzie pozwala zakres dostępu. Przy braku drogi powrotnej zatrzymać dany krok. Usuwanie danych wymaga odrębnej decyzji o zakresie i retencji. Zamknięcie publicznych stron nie potwierdza wyłączenia zaplecza.

Etap zamykamy po VO-001–005, kiedy dziennik zawiera wyniki i właściciel zna pozostałe ograniczenia. Potwierdzenie wysyłki produkcyjnej jest oddzielnym warunkiem uruchomienia rejestracji.

## Stan · 2026-12-17

VO-001–005 wykonane (dziennik z 15–16 grudnia). Decyzja właściciela 2026-12-17: dawny projekt jest odpięty i nie działa, sprawy dawnego projektu (próba VO-001, wyniki wyszukiwarek) nie są ograniczeniem VerseOn. Ograniczenia: poczta działa przez Brevo, a ZeptoMail z ADR-004 nie jest zweryfikowany; rejestracja w produkcji pozostaje zamknięta; VO-006 (BuyCoffee) czeka na właściciela. Wysyłka maili konta w produkcji włączona 17 grudnia za zgodą właściciela. Etap 0 zamknięty z tymi ograniczeniami.
