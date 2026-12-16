# Przekazanie · 2026-12-16

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

**Etap 0 w toku.** Obowiązuje [ADR-006](decyzje/006-domena.md). Najpierw porządkujemy tożsamość produktu, także nazwy techniczne. Rozwój funkcji jest wstrzymany do zamknięcia [etapu 0](etapy/00-przejscie.md).

## Baza pracy · teraz

[Plan przygotowania środowiska](etapy/01-baza.md) jest w dużej części wykonany:

- **Fundament** — przestrzeń robocza z przeniesionymi stylami, ikonami i krojami, interfejs React oraz aplikacja desktopowa Electron według [ADR-008](decyzje/008-desktop-electron.md).
- **Testy** — jednostkowe, e2e, zrzuty i smoke desktopu.
- **Wydania** — workflowy CI, wydania stabilnego i prywatnych instalatorów testowych.

Opis poleceń i kanałów: [silniki pracy](silniki.md). Inwentaryzacja poprzedniego projektu: [VO-009](etapy/01-inwentaryzacja.md).

Konta i maile konta testowane co noc na prawdziwym stagingu (VO-021). Wspólne komponenty React (`shared-ui`) z galerią pod `#/ui`, ikona i znak według [ADR-009](decyzje/009-wyglad.md) (VO-020). CI na trzech systemach, prywatne instalatory testowe i próba stagingu z rejestracją bez maila (VO-015) są zielone. Panele i API stagingu są za Access, a testy CI wchodzą tokenem ważnym na czas przebiegu (VO-016, VO-017).

**Następny krok:**

1. Akceptacja powłoki aplikacji z ADR-009 (bez górnego paska, szyna modułów).
2. Testy interfejsu na test.verseon.app (Playwright z tokenem Access), kanał aktualizacji desktopu, system zgłoszeń.
3. Sprawdzić nocną kopię i utrzymanie.
4. Zrobić VO-008, gdy będzie klucz odszyfrowania.
5. Zacząć etap A: pomiary okien wyjść A5 i inwentaryzację edytora A3.

**Po stronie właściciela:**

- klucze podpisu aktualizacji dla obu kanałów;
- środowisko `production-release` z wymaganym zatwierdzeniem.

Dawne domeny pokazują tylko informację o zakończeniu działania usługi.

## VO-002–005 · wznowienie

Repozytoria noszą nazwy `verseon` i `verseon-server`. Zgodnie z [ADR-007](decyzje/007-czysty-start.md) kod poprzedniego produktu pozostaje wzorcem w historii Git. Na main są dwa puste indeksy. Test strony, pakowanie, izolacja środowisk, logowanie i zatrzymanie testów przeszły próby. Brak publicznego wydania.

Najpierw sprawdź prywatne przekazanie serwera i aktualne wyniki CI. Do potwierdzenia pozostają pełna ścieżka dostępu do prywatnych testów, poczta, odtworzenie i powrót do poprzedniego wydania oraz końcowa kontrola nazw i dawnych integracji. Nie promuj wydania bez akceptacji właściciela.

## Poprzedni produkt

Właściciel zdecydował o usunięciu wszystkich pozostałości poprzedniego produktu z serwera, Cloudflare i repozytoriów (VO-005). Zostają jego dwie domeny ze stroną informującą, że usługa zakończyła działanie. Próba uruchomienia dawnej usługi z VO-001 nie będzie wykonana. Wzorce kodu pozostają dostępne w historii Git.

- **Brak materiału do etapu A** — źródła wtyczki VisioBible Remote API nie zostały odczytane. Nie zakładaj zgodności jej modelu z edytorem.
- **Później** — VO-006, dokończenie profilu „Postaw kawę” i dopiero potem podłączenie sprawdzonego odnośnika.

## Desktop

Silnik: Electron ([ADR-008](decyzje/008-desktop-electron.md)). Pomiary okien wyjść i mediów z §26 pozostają w etapie A5.

[Plan](PLAN.md) · [Dziennik](DZIENNIK.md) · [Jak zaktualizować to przekazanie](PROCES.md)
