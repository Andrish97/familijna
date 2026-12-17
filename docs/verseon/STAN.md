# Przekazanie · 2026-12-17

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

**Etap 0 zamknięty** z ograniczeniami opisanymi w [karcie](etapy/00-przejscie.md). **Baza pracy (B) wykonana** poza VO-008 (czeka na klucz odszyfrowania od właściciela), zob. [kartę bazy](etapy/01-baza.md). **Następny etap: A** (audyty i prototypy, [plan](PLAN.md)).

## Co działa

- **Fundament:** przestrzeń robocza, `shared-ui` z galerią `#/ui`, Electron, testy jednostkowe, e2e i zrzuty, wydania i prywatne instalatory na trzech systemach.
- **Środowiska:** staging na żądanie za Access, produkcja z nocnymi kopiami w osobnym zasobniku (pierwszy przebieg z harmonogramu potwierdzony 17 grudnia), migracje z rejestrem, wdrażanie strony z powrotem.
- **Konta (VO-022):** logowanie nazwą albo adresem z CAPTCHA, rejestracja, reset, zmiana adresu z anulowaniem, usunięcie konta, maile konta w trzech językach przez funkcję serwera, formularz kontaktu przez funkcję, jedna sesja na konto ([ADR-010](decyzje/010-jedna-sesja.md)), strony `/login/`, `/login/confirm/`, `/login/reset/`, `/account/`, motyw automatyczny, ciemny i jasny. Zielone w CI i na stagingu (`tests/staging`).

## Następny krok

1. Zaległości VO-022: zakładki panelu admina (ustawienia maili bez kolejki, skrzynka zgłoszeń), odbiór poczty na contact@ do `save_inbound_message`, okno kontaktu z potwierdzeniem mailem, okno logowania w aplikacji desktopowej (Turnstile nie działa pod `app://`).
2. Etap A według [planu](PLAN.md): A1–A2 inwentaryzacja usług, A3 edytor, A4 konwerter, A5 pomiary okien wyjść i połączeń.

**Po stronie właściciela:** zgoda na pierwszą wysyłkę maili konta w produkcji, klucz odszyfrowania kopii (VO-008), akceptacja powłoki aplikacji z ADR-009, profil BuyCoffee (VO-006).

Opis poleceń i kanałów: [silniki pracy](silniki.md). Inwentaryzacja poprzedniego projektu: [VO-009](etapy/01-inwentaryzacja.md).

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
