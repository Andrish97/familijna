# ADR-002 · Odtworzenie dawnego produktu bez klientów

**Źródło** — decyzja właściciela o zakończeniu poprzedniego produktu i zachowaniu obu repozytoriów, §27.3.

**Decyzja.** Zachowujemy prywatnie historię kodu, konfigurację jako kod i instrukcję uruchomienia na czystej instalacji. Nie dołączamy produkcyjnej bazy, wiadomości, plików użytkowników ani eksportu kluczy. VerseOn zaczyna z niezależnymi kontami.

**Dlaczego.** Pełny obraz serwera wiązałby odtworzenie z dawnymi danymi i uprawnieniami. Kopia kodu pozwala zachować dorobek i uruchomić usługę z własnymi danymi testowymi.

**Skutki.** Osobno sprawdzamy integralność Git i działanie aplikacji. Traktujemy istniejącą historię jako prywatną. Decyzja o archiwum nie określa podstaw ani terminów usuwania danych osobowych.

**Kontrola.** VO-001 i VO-002 w [etapie 0](../etapy/00-przejscie.md). Próbę powtórzyć po zmianie formatu archiwum.
