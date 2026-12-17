# Przekazanie · 2026-12-17

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

**Etap 0 zamknięty** z ograniczeniami opisanymi w [karcie](etapy/00-przejscie.md). **Baza pracy (B) wykonana** poza VO-008 i trzema zaległościami VO-022 (niżej), zob. [kartę bazy](etapy/01-baza.md). **Etap A zamknięty** z ograniczeniami ([karta](etapy/A-audyty.md)): pomiary na sprzęcie odłożone do etapów D i I. **Następny etap: C** (fundament, [plan](PLAN.md)).

## Co działa

- **Fundament:** przestrzeń robocza, `shared-ui` z galerią `#/ui`, Electron, testy jednostkowe, e2e i zrzuty, wydania i prywatne instalatory na trzech systemach.
- **Środowiska:** staging na żądanie za Access, produkcja z nocnymi kopiami w osobnym zasobniku, migracje z rejestrem (produkcja w wersji 0004 od 17 grudnia), wdrażanie strony z powrotem.
- **Konta (VO-022):** logowanie nazwą albo adresem z CAPTCHA, rejestracja, reset, zmiana adresu, usunięcie konta, maile konta w trzech językach, jedna sesja na konto ([ADR-010](decyzje/010-jedna-sesja.md)), strony `/login/` i `/account/`, motyw. W produkcji poczta konta i jedna sesja są włączone od 17 grudnia, a rejestracja pozostaje zamknięta.
- **Wsparcie:** okno „Kontakt” z potwierdzeniem mailem. Poczta na contact@verseon.app trafia przez Email Routing i Worker do funkcji `/inbound` i do bazy (od 17 grudnia w produkcji).
- **Publiczne API produkcji:** `api.verseon.app` przez bramkę serwera, tylko dozwolone ścieżki.
- **Aplikacja desktopowa:** logowanie przez przeglądarkę systemową ([ADR-011](decyzje/011-logowanie-desktop.md), proponowana).

## Następny krok

1. Zaległości VO-022: Brevo działa i domena verseon.app jest uwierzytelniona (DKIM, DMARC), maile konta w produkcji wychodzą. Zakładki panelu admina: ustawienia maili i skrzynka (wzór `mailbox.js` w historii serwera, `401428d3:admin-panel/`). Odpowiedzi z panelu wysyłane od razu, bez kolejki (polecenie właściciela). Wdrożenie web na produkcję (strona kontaktu i logowania) po zgodzie właściciela. Kanał aktualizacji desktopu zostaje w etapie K (VO-014).
2. Etap C według [planu](PLAN.md): czysta instalacja desktopowa bez internetu i konta otwiera projekt po restarcie, web działa niezależnie (§§16–17, 20–23). Przed startem potrzebna decyzja o powłoce okna z [ADR-009](decyzje/009-wyglad.md).

**Po stronie właściciela:** wybór wzorca numeracji ([ADR-012](decyzje/012-wzorzec-numeracji.md)), decyzja o powłoce okna z ADR-009 (pasek tytułu albo bez niego, dopiero przed etapem C), klucz odszyfrowania kopii albo zgoda na nowy klucz (VO-008), uzupełnienie profilu BuyCoffee i link (VO-006), akceptacja ADR-011.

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
