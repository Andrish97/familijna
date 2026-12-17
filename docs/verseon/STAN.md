# Przekazanie · 2026-12-17

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

**Etap 0 zamknięty** z ograniczeniami opisanymi w [karcie](etapy/00-przejscie.md). **Baza pracy (B) wykonana** poza zaległościami VO-022 (niżej); próba odtworzenia kopii (VO-008) zgodna, zob. [kartę bazy](etapy/01-baza.md). **Etap A zamknięty** z ograniczeniami ([karta](etapy/A-audyty.md)): pomiary na sprzęcie odłożone do etapów D i I. **Następny etap: C** (fundament, [plan](PLAN.md)).

## Co działa

- **Fundament:** przestrzeń robocza, `shared-ui` z galerią `#/ui`, Electron, testy jednostkowe, e2e i zrzuty, wydania i prywatne instalatory na trzech systemach.
- **Środowiska:** staging na żądanie za Access, produkcja z nocnymi kopiami w osobnym zasobniku, migracje z rejestrem (produkcja w wersji 0004 od 17 grudnia), wdrażanie strony z powrotem.
- **Konta (VO-022):** logowanie nazwą albo adresem z CAPTCHA, rejestracja, reset, zmiana adresu, usunięcie konta, maile konta w trzech językach, jedna sesja na konto ([ADR-010](decyzje/010-jedna-sesja.md)), strony `/login/` i `/account/`, motyw. W produkcji poczta konta i jedna sesja są włączone od 17 grudnia, a rejestracja pozostaje zamknięta.
- **Wsparcie:** okno „Kontakt” z potwierdzeniem mailem, panel admina ze skrzynką i ustawieniami maili. Poczta na contact@verseon.app trafia przez Email Routing i Worker do funkcji `/inbound` i do bazy (od 17 grudnia w produkcji).
- **Publiczne API produkcji:** `api.verseon.app` przez bramkę serwera, tylko dozwolone ścieżki.
- **Aplikacja desktopowa:** logowanie przez przeglądarkę systemową odrzucone przez właściciela ([ADR-011](decyzje/011-logowanie-desktop.md)). Do zrobienia (nowy ADR): małe okienko logowania w aplikacji na endpointach funkcji kont, CAPTCHA w małym widoku z domeny verseon.app.

## Następny krok

Panel admina (VO-022) działa na produkcji od 2026-12-17 (admin.verseon.app, migracja 0005, testy na prawdziwym API stagingu zielone). Polecenia właściciela z 2026-12-17, w tej kolejności:

1. **Silnik testów osobno od wdrażania** ([ADR-013](decyzje/013-silnik-testow.md)): CI wybiera zestawy według zmian i nie powtarza commita sprawdzonego na gałęzi, „testy stagingu” są osobnym workflow z wynikiem `testy-<sha>`, a wdrożenie tylko sprawdza wynik commita. Do potwierdzenia pierwszym przebiegiem testów stagingu.
2. **Strona 404 i przekierowania** zrobione w kodzie: mapa stron z powrotami (`packages/core/src/nav.ts`), Worker strony (`apps/web/worker`), test e2e. Do wdrożenia na staging razem z punktem 3.
3. **Strona główna, polityka, instrukcja i aplikacja web** według [ADR-014](decyzje/014-strony-i-aplikacja-web.md) zrobione w kodzie (pl, en, uk). Następnie: staging, „testy stagingu”, a produkcja po zgodzie właściciela. Do zrobienia: natywne okna w aplikacji desktopowej (instrukcja, polityka, „Pobierz”, ustawienia jako okna Electrona) i adresy instalatorów przy pierwszym wydaniu.
4. **Etap C** ([karta](etapy/C-fundament.md)): VO-027 lokalna baza na main (CI zielone na trzech systemach), dalej VO-028 ekran projektów, VO-029 magazyn plików.

**Po stronie właściciela:** Profil BuyCoffee (VO-006) właściciel przygotuje razem z przyciskiem wsparcia.

Opis poleceń i kanałów: [silniki pracy](silniki.md). Inwentaryzacja poprzedniego projektu: [VO-009](etapy/01-inwentaryzacja.md).

## VO-002–005 · wznowienie

Repozytoria noszą nazwy `verseon` i `verseon-server`. Zgodnie z [ADR-007](decyzje/007-czysty-start.md) kod poprzedniego produktu pozostaje wzorcem w historii Git. Na main są dwa puste indeksy. Test strony, pakowanie, izolacja środowisk, logowanie i zatrzymanie testów przeszły próby. Brak publicznego wydania.

Najpierw sprawdź prywatne przekazanie serwera i aktualne wyniki CI. Do potwierdzenia pozostają pełna ścieżka dostępu do prywatnych testów, poczta, odtworzenie i powrót do poprzedniego wydania oraz końcowa kontrola nazw i dawnych integracji. Nie promuj wydania bez akceptacji właściciela.

## Poprzedni produkt

Właściciel zdecydował o usunięciu wszystkich pozostałości poprzedniego produktu z serwera, Cloudflare i repozytoriów (VO-005). Zostają jego dwie domeny ze stroną informującą, że usługa zakończyła działanie. Próba uruchomienia dawnej usługi z VO-001 nie będzie wykonana. Wzorce kodu pozostają dostępne w historii Git.

- **Wtyczka VisioBible Remote API** — przejrzana w A3 ([karta etapu A](etapy/A-audyty.md)). Bierzemy model i mechanizmy, wygląd jak w całej aplikacji.
- **Później** — VO-006, dokończenie profilu „Postaw kawę” i dopiero potem podłączenie sprawdzonego odnośnika.

## Desktop

Silnik: Electron ([ADR-008](decyzje/008-desktop-electron.md)). Pomiary okien wyjść i mediów z §26 pozostają w etapie A5.

[Plan](PLAN.md) · [Dziennik](DZIENNIK.md) · [Jak zaktualizować to przekazanie](PROCES.md)
