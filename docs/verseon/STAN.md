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

### Uwagi właściciela z 2026-12-17 (lista kontrolna)

Każda uwaga zostaje tu do odbioru. Zasady stron i aplikacji: [ADR-014](decyzje/014-strony-i-aplikacja-web.md).

| # | Uwaga | Stan |
|---|---|---|
| 1 | Silnik testów osobno od wdrażania, testy punktowe, wdrożenie bez powtórki testów | zrobione ([ADR-013](decyzje/013-silnik-testow.md)), do potwierdzenia pierwszym przebiegiem „testów stagingu” |
| 2 | 404 i przekierowania z tagami języka i powrotami, test e2e | zrobione w kodzie, czeka na staging |
| 3 | Strona główna, instrukcja, polityka, regulamin: na razie zalążki, pełna tylko 404; mechanizmy działają | zrobione w kodzie, treści do rozbudowy |
| 4 | Strona główna tylko bez logowania, zalogowany od razu w aplikacji | zrobione |
| 5 | „Pobierz” w aplikacji: aplikacja web albo wersja dla systemu, okno z innymi systemami | zrobione, adresy instalatorów przy wydaniu |
| 6 | Język i motyw: ikony dla niezalogowanych, po zalogowaniu w ustawieniach (także web); domyślnie język systemu i motyw auto | zrobione w web; desktop do ekranu ustawień ma ikonę języka |
| 7 | Strzałka powrotu na stronę główną w logowaniu | zrobione |
| 8 | Strona główna na każdym urządzeniu, logowanie, aplikacja i panel tylko komputer albo duży tablet | zrobione w web; panel admina do zrobienia |
| 9 | Klawiatura ekranowa jak w poprzednim projekcie, wpisana w zasady UI | zrobione (`shared-ui/src/keyboard.ts`, README stylów) |
| 10 | Stopka jak w poprzednim projekcie na stronach poza aplikacją | zrobione |
| 11 | Aplikacja na jednej stronie bez przeładowań; instrukcja, polityka i regulamin w aplikacji jako okna | zrobione w web |
| 12 | Okna: w web `Modal` z X, w desktopie natywne okna systemowe | web zrobione; desktop do zrobienia |
| 13 | Aplikacja ma pasek z §3.1 (nawigacja, ustawienia), ten sam w web, PWA i desktopie; web i desktop różnią się jak najmniej | zrobione |
| 14 | Jedna sesja i przejęcie także w aplikacji | zrobione w web; desktop razem z logowaniem w desktopie |
| 15 | Logowanie w desktopie w oknie aplikacji z prawdziwą stroną (ADR-011 odrzucona) | do zrobienia, nowy ADR |
| 16 | Usunąć zbędne workflow i ich przebiegi; zasada na przyszłość | zrobione, zasada w CLAUDE.md obu repo |
| 17 | Kolejka operacji serwera, żeby wdrożenia się nie wykluczały | zrobione w kodzie, wrapper zsynchronizuje VPS `check` |
| 18 | PWA strony (bez powiadomień) i PWA panelu admina z powiadomieniami jak w poprzednim projekcie | manifest strony jest; reszta do zrobienia |
| 19 | Etap C: VO-028 ekran projektów, VO-029 magazyn plików | do zrobienia |
| 20 | Profil BuyCoffee z przyciskiem wsparcia | później, po stronie właściciela |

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
