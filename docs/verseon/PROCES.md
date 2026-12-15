# Jak prowadzić VerseOn między sesjami

Celem jest możliwość przejęcia zadania bez historii rozmowy. Przekazanie ma się mieścić na jednym ekranie. Po szczegóły odsyłamy do decyzji, zadania i dowodu.

## Początek sesji · pierwsze pięć minut

1. Otwórz [stan](STAN.md) i sprawdź datę. Porównaj gałąź, ostatnie zmiany i niezapisane pliki z ostatnim wpisem [dziennika](DZIENNIK.md). Nie cofaj cudzej pracy. W obu repozytoriach sprawdź obowiązujące instrukcje.
2. Przeczytaj kartę bieżącego etapu oraz powiązane [decyzje](decyzje/README.md). Dla prac na usługach otwórz również prywatne docs/verseon/README.md w repozytorium serwerowym. Jeśli brakuje dostępu, odnotuj to i wykonaj część niezależną.
3. Ustal ostatni potwierdzony punkt. Sprawdź bieżący stan usługi lub odtwórz minimalny test. Wynik z innego środowiska opisz osobno. Przy niespójności zapisz rozbieżność i jej wpływ na następny krok.
4. Wybierz jedno zadanie z identyfikatorem VO i powiedz, po czym poznasz jego zakończenie. Gdy pracuje kilka osób, wpisz odpowiedzialnego i gałąź przy zadaniu. Sprawdź, czy inna sesja nie wykonuje już tej samej operacji.

## Gdzie zapisywać informacje

| Zdarzenie | Miejsce i obowiązek |
|---|---|
| Zmiana kierunku, architektury, granic danych lub zachowania widocznego dla użytkownika | Jeden wpis ADR. Wskaż problem, rozważane opcje, podstawę i konsekwencje. Zaktualizuj właściwe kryterium odbioru |
| Pomysł wymagający sprawdzenia | [Próba](szablony/proba.md) z hipotezą i progiem przed pomiarem. Wynik negatywny też zostaje |
| Większe zadanie | [Karta](szablony/zadanie.md) w katalogu etapu z kolejnym wolnym VO. Mała poprawka mieści się w dzienniku istniejącego zadania |
| Zakończony krok lub blokada | Wpis w dzienniku z datą, VO, zakresem, wynikiem i odnośnikiem do dowodu. Najnowszy u góry. Przy zmianie roku przenieś poprzedni rok do osobnego pliku i podlinkuj |
| Zmiana konfiguracji dostawcy, wdrożenie lub wycofanie | Prywatny dziennik operacyjny zawiera środowisko, wersję, stan przed i po, sposób sprawdzenia oraz powrót. W publicznym pozostaw VO i wynik |
| Zmiana zachowania użytkowego | Popraw pomoc i przykłady, sprawdź języki, skróty i zrzuty, odnotuj zmianę w informacji o wydaniu |

## Cykl decyzji

Skopiuj [szablon ADR](szablony/decyzja.md), wybierz kolejny wolny numer i wpisz go w rejestrze. Stan **Proponowana** oznacza, że nie ma rozstrzygnięcia. Wyłącznie wskazana osoba decyzyjna może nadać stan **Przyjęta** lub **Odrzucona**. Wpisz datę, rolę i podstawę bez kopiowania prywatnej rozmowy.

Jeśli rozwiązanie się zmienia, dodaj nowy ADR. Dopiero po jego przyjęciu oznacz poprzedni jako **Zastąpiona** i połącz dokumenty w obu kierunkach. Zachowaj pierwotne uzasadnienie. Popraw plan i kolejny krok. Nie zmieniaj statusu na podstawie samego istnienia kodu. Numerów nie używaj ponownie.

## Uczciwy stan wykonania

Stosuj **planowane → w toku → do sprawdzenia → odebrane**. Przy blokadzie wpisz **zablokowane**, przyczynę, osobę mogącą ją usunąć i dokładny warunek wznowienia. Wdrożenie opisuj oddzielnie dla lokalnego środowiska, testów i produkcji. Rozróżniaj test udany, nieudany, pominięty i niewykonany. Bez sprawdzenia wyniku nie zamykaj zadania.

Przykład dla VO-001. Zgodne sumy dwóch archiwów potwierdzają integralność plików. Uruchomienie aplikacji z pustą bazą wymaga osobnego testu logowania, utworzenia gry i dołączenia urządzenia. Dopóki go brakuje, całe zadanie pozostaje otwarte.

## Koniec sesji

- [ ] Sprawdź zakres zmian i usuń z opisu wartości sekretów oraz dane osobowe. Uzupełnij decyzje i wyniki w tej samej zmianie co kod.
- [ ] Zapisz sposób powtórzenia testu, wersję i środowisko. Wskaż także pominięcia i przyczynę. Dołącz trwały identyfikator commita, PR, raportu lub przebiegu CI, gdy jest dostępny.
- [ ] Wpisz w dziennik skutki i ograniczenia. Zastąp treść aktualnego przekazania krótkim stanem. Zostaw dokładny pierwszy krok dla następnej sesji i warunek zakończenia.
- [ ] Uruchom `python3 docs/verseon/sprawdz.py` oraz `git diff --check`. Sprawdź, czy nowe pliki trafiły do Git. Przy konflikcie identyfikatorów popraw odwołania przed scaleniem.
- [ ] Przeczytaj przekazanie bez rozmowy. Jeżeli nie da się ustalić decyzji, wyniku, ryzyka i następnej czynności, uzupełnij je przed zakończeniem.
