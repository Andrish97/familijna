# VerseOn · zasady pracy

Rozmawiamy po polsku. Zacznij od docs/verseon/README.md, STAN.md i PROCES.md. Polecenia, testy, migracje i wdrażanie opisuje docs/verseon/silniki.md. Zmiana działania silników wymaga poprawki tego pliku w tym samym commicie. Nowsze decyzje właściciela mają pierwszeństwo. Operacje, sekrety i wyniki prywatnych prób nie należą do publicznego repozytorium. Dokumentację operacyjną prowadź w prywatnym verseon-server. Sekretów nigdy nie zapisuj w kodzie ani w logach.

Pracuj na gałęzi roboczej. Testuj w izolacji. Sprawdzaj odnośniki przez python3 docs/verseon/sprawdz.py i zmiany przez git diff --check. Aktualizuj dziennik, decyzje i przekazanie. Wydanie produkcyjne wymaga akceptacji właściciela. Nie publikuj całego repozytorium. Nie uruchamiaj historycznych workflow ani skryptów wdrożeniowych. Nieużywane workflow GitHub Actions usuwamy razem z ich przebiegami.
