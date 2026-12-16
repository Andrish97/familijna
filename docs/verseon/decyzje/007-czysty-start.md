# ADR-007 · Czysty start VerseOn

**Podstawa.** Właściciel zdecydował o zakończeniu działania poprzedniego produktu i zachowaniu jego rozwiązań w archiwum. Uzupełnienie [ADR-002](002-archiwum.md) i [ADR-003](003-srodowiska.md).

**Rozważane warianty.** Stopniowa przeróbka istniejącej aplikacji zachowałaby niepotrzebne zależności i utrudniła kontrolę publikowanej zawartości. Wybrano czystą bazę i selektywne przejmowanie mechanizmów.

**Skutki.** Dawne usługi, konta i dane klientów nie wchodzą do VerseOn. Zachowujemy potrzebne dostępy i sprawdzone wzorce. Każdy przenoszony element wymaga kontroli zależności i testu izolacji. Przywracanie archiwum odbywa się osobno. Testy są tymczasowe. Wydanie produkcyjne wymaga akceptacji właściciela.

**Kontrola.** VO-002–005 w [etapie 0](../etapy/00-przejscie.md). Sprawdzić zawartość pakietu, rozdzielenie danych i działanie produkcji po zatrzymaniu testów.
