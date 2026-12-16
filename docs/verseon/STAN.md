# Przekazanie · 2026-12-16

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

**Etap 0 w toku.** Obowiązuje [ADR-006](decyzje/006-domena.md). Najpierw porządkujemy tożsamość produktu, także nazwy techniczne. Rozwój funkcji jest wstrzymany do zamknięcia [etapu 0](etapy/00-przejscie.md).

## VO-007 · teraz

Plan przygotowania środowiska do dalszego programowania jest w [karcie bazy pracy](etapy/01-baza.md). Pierwszy krok to osobny zasobnik kopii. Kod przełączenia czeka na gałęzi `claude/lucid-cori-7ba5gm` w obu repozytoriach. Właściciel tworzy zasobnik i klucz, operator uruchamia sprawdzenie i przełączenie według prywatnego dziennika VO-007. Następnie VO-008 i inwentaryzacja VO-009.

## VO-002–005 · wznowienie

Repozytoria noszą nazwy `verseon` i `verseon-server`. Zgodnie z [ADR-007](decyzje/007-czysty-start.md) kod poprzedniego produktu pozostaje wzorcem w archiwum. Na main są dwa puste indeksy. Test strony, pakowanie, izolacja środowisk, logowanie i zatrzymanie testów przeszły próby. Brak publicznego wydania.

Najpierw sprawdź prywatne przekazanie serwera i aktualne wyniki CI. Do potwierdzenia pozostają pełna ścieżka dostępu do prywatnych testów, poczta, odtworzenie i powrót do poprzedniego wydania oraz końcowa kontrola nazw i dawnych integracji. Nie promuj wydania bez akceptacji właściciela.

## Równolegle VO-001

Weryfikacja pobranych kopii i odtworzenie historii obu repozytoriów zakończone. Na osobnej pustej instalacji trzeba jeszcze potwierdzić działanie dawnej usługi z kontem syntetycznym i przykładową rozgrywką według [ADR-002](decyzje/002-archiwum.md).

- **Brak materiału do etapu A** — źródła wtyczki VisioBible Remote API nie zostały odczytane. Nie zakładaj zgodności jej modelu z edytorem.
- **Później** — VO-006, dokończenie profilu „Postaw kawę” i dopiero potem podłączenie sprawdzonego odnośnika.

## Otwarta decyzja

Wybór technologii desktopowej nastąpi po próbach na docelowych systemach. Nie traktuj listy kandydatów w specyfikacji jako wyboru silnika.

[Plan](PLAN.md) · [Dziennik](DZIENNIK.md) · [Jak zaktualizować to przekazanie](PROCES.md)
