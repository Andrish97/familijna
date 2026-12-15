# Przekazanie · 2026-12-15

**Etap 0 w toku.** Obowiązuje [ADR-001](decyzje/001-tozsamosc.md). Najpierw porządkujemy tożsamość produktu, także nazwy techniczne. Rozwój funkcji jest wstrzymany do zamknięcia [etapu 0](etapy/00-przejscie.md).

## Najbliższe zadanie VO-001

Otwórz prywatną kartę VO-001 i ustal zakres brakujących uprawnień bazy. Przed wyłączeniem źródła zabezpiecz potrzebne metadane. Na pustej instalacji sprawdź syntetyczne konto i przykładową rozgrywkę. Wpisz oddzielne wyniki dla odtworzenia Git i uruchomienia usługi. [ADR-002](decyzje/002-archiwum.md) określa zakres danych.

- **Potwierdzone** — zapis na prywatnej gałęzi archiwum i zgodność identyfikatorów 73 plików. Lokalnie — dwa niezależne archiwa Git, zgodne referencje, kontrola integralności i próba ponownego łączenia części.
- **Otwarte** — pełne uruchomienie na czystym zapleczu, potwierdzenie zamknięcia dawnych usług, gotowość poczty, izolacja środowisk i końcowy przegląd nazw.
- **Brak materiału do etapu A** — źródła wtyczki VisioBible Remote API nie zostały odczytane. Nie zakładaj zgodności jej modelu z edytorem.
- **Później** — VO-006, dokończenie profilu „Postaw kawę” i dopiero potem podłączenie sprawdzonego odnośnika.

## Otwarta decyzja

Wybór technologii desktopowej nastąpi po próbach na docelowych systemach. Nie traktuj listy kandydatów w specyfikacji jako wyboru silnika.

[Plan](PLAN.md) · [Dziennik](DZIENNIK.md) · [Jak zaktualizować to przekazanie](PROCES.md)
