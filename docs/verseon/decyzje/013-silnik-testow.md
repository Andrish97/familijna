# ADR-013 · Silnik testów osobno od silnika wdrażania

Data 2026-12-17 · Status: **Przyjęta** (polecenie właściciela z 2026-12-17) · Decyduje: właściciel · VO-022 · powiązane: [ADR-003](003-srodowiska.md), [ADR-005](005-wydanie.md)

## Problem i ograniczenia
Wdrożenie aplikacji web i panelu admina robiło po drodze próby, a workflow „API stagingu” przy każdym przebiegu wgrywał panel z main i uruchamiał wszystkie testy. Testy i wdrożenia były splecione: każde wdrożenie testowało, a każdy test wdrażał. Publiczne CI uruchamiało cały zestaw, także dla samej dokumentacji, i powtarzało go po przewinięciu main na commit sprawdzony już na gałęzi.

## Opcje i podstawa wyboru
Wzorzec z poprzedniego projektu: osobny, ręcznie uruchamiany workflow testów z wyborem pojedynczych plików oraz osobny workflow wdrożenia, który tylko buduje, wdraża i sprawdza wersję. Zrzuty zmienionych scen wybierał graf zależności plików. Przyjmujemy tę zasadę bez rozbudowy: wybór zestawów według ścieżek zamiast grafu, a wynik testów zapisany przy commicie.

## Decyzja i skutki
- **Publiczne CI** zawsze sprawdza dokumentację. Zestawy `web`, `db` i `desktop` uruchamia tylko wtedy, gdy zmiana ich dotyczy (`tests/changes.mjs`). Commit z udanym CI na innej gałęzi nie jest testowany ponownie.
- **Testy stagingu** to osobny prywatny workflow „VerseOn · testy stagingu”. Zestawy `api`, `konta`, `panel` i `strona` wybiera automatycznie według zmian od ostatniego udanego przebiegu w obu repozytoriach albo ręcznie. Testy nie wdrażają. Panel i strona testują wersję, która działa na stagingu. Udany przebieg zostawia wynik `testy-<sha>` na 30 dni.
- **Wdrożenie** nie testuje. Staging wymaga zielonego CI commita. Produkcja wymaga też wyniku testów stagingu dla tego commita i nie powtarza tych testów. Po wdrożeniu sprawdzana jest tylko wersja.
- **Koszt:** produkcja wymaga przebiegu testów po wdrożeniu stagingu, także gdy nic istotnego się nie zmieniło. Taki przebieg trwa kilkadziesiąt sekund, bo nie startuje stosu.

## Weryfikacja i powrót do tematu
Test jednostkowy `tests/changes.test.mjs` sprawdza wybór zestawów. Przebieg testów stagingu z `auto` po zmianie samej dokumentacji nie uruchamia stosu. Produkcja bez wyniku testów odmawia. Do tematu wracamy, gdy wybór według ścieżek zacznie pomijać realne zależności.

## VO-022 · oddzielenie testów kont od logowania desktopu

Logowanie desktopu wymaga publicznego API stagingu. Testy funkcji korzystają z osobnej ścieżki za Access, aby publiczny klient nie mógł użyć testowego tokenu Turnstile. Poświadczenia przebiegu wysyłamy tylko do tras CI i skrzynki.
