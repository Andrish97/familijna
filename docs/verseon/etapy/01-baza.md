# Baza pracy VerseOn · plan przygotowania środowiska

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Etap 0](00-przejscie.md) · [Inwentaryzacja](01-inwentaryzacja.md) · [Silniki pracy](../silniki.md) · [Rejestr decyzji](../decyzje/README.md)

Cel: kompletne środowisko do dalszego programowania. Kopie danych, wspólne style i rozwiązania przejęte z archiwum poprzedniego projektu, silniki testów web i desktop, silnik wydań z dwiema liniami (produkcja i testy) oraz konta testowe bez poczty. Zgodnie z [ADR-007](../decyzje/007-czysty-start.md) przenosimy wybrane mechanizmy, nie całą dawną aplikację. Odnosi się do §§20–25 specyfikacji 1.6.

Stan zadań prowadzi [dziennik](../DZIENNIK.md). Szczegóły operacji na serwerze i u dostawców są w prywatnym repozytorium pod tym samym VO.

| ID | Zakres | Warunek odbioru |
|---|---|---|
| VO-007 | Osobny zasobnik kopii produkcji. Właściciel tworzy zasobnik i klucz ograniczony do niego, bo token automatu nie ma takich praw. Automat sprawdza klucz bez zmian, potem przełącza kopie z automatycznym powrotem | Klucz nie widzi innych zasobników. Próbka zapisana, odczytana i usunięta. Codzienna kopia trafia do nowego zasobnika ze zgodnym SHA-256. Działa tryb powrotu |
| VO-008 | Próba odtworzenia kopii na jednorazowej instancji | Odszyfrowanie, spis dumpa, import do osobnej bazy, zgodna liczba tabel i obiektów Storage. Bez treści danych w logach |
| VO-009 | A1 · inwentaryzacja poprzedniego projektu z archiwum: tokeny i style, komponenty, i18n, dostępność, auth, ustawienia, admin, poczta, Realtime, Playwright, automat zrzutów, CI | Mapa zachowaj, adaptuj, usuń. Zależności i licencje dla każdej pozycji. Lista elementów do VO-010 i VO-011 |
| VO-010 | Fundament repozytorium: przestrzeń robocza, `apps/web`, `packages/shared-styles`, `shared-ui`, `i18n`, `core`. Przeniesione style i komponenty z VO-009. Technologia interfejsu według §20.2 po audycie | Lint, typecheck i build w CI. Strona testowa za Access pokazuje przeniesione komponenty. Brak połączeń z produkcją |
| VO-011 | Silnik testów web: testy jednostkowe, Playwright e2e, zrzuty z mapą scenariusz → widok → plik, dane syntetyczne, selektywne uruchamianie w CI | Zielony przebieg na gałęzi. Zmiana jednego komponentu odświeża tylko jego zrzuty. Testy zatrzymują staging po zakończeniu |
| VO-012 | Szkielet desktopu Electron według [ADR-008](../decyzje/008-desktop-electron.md): bezpieczne okno, protokół aplikacji, most, ekrany, pakowanie. Pomiary okien wyjść i mediów z §26 w etapie A5 | Build i smoke na trzech systemach w CI. Raport pomiarów według [szablonu próby](../szablony/proba.md) w etapie A5 |
| VO-013 | Silnik testów desktop dla wybranego silnika: smoke natywny, test IPC, wspólny interfejs w Playwright | Uruchomienie instalatora testowego, otwarcie okien i zamknięcie bez błędów na trzech systemach w CI |
| VO-014 | Workflow wydania stabilnego (szkic po akceptacji), prywatne instalatory testowe (zielone na trzech systemach). Klucze publiczne Ed25519 obu kanałów w `apps/desktop/src/update/keys.ts`, klucz prywatny w środowisku `production-release` z wymaganym zatwierdzeniem właściciela. Kanał aktualizacji przy pierwszym wydaniu (etap K) |
| VO-015 | Konta bez poczty. W testach automat zakłada konta syntetyczne z potwierdzonym adresem. W produkcji rejestracja zamknięta do czasu Zoho, konta właściciela tylko operacją serwerową | Logowanie kontem testowym w stagingu. Brak rejestracji publicznej w produkcji. Poczta ZeptoMail według [ADR-004](../decyzje/004-poczta.md) po odpowiedzi Zoho |

## Kolejność

VO-007 najpierw. VO-008 równolegle, gdy właściciel udostępni klucz odszyfrowania przez sekret. Potem VO-009 → VO-010 → VO-011. VO-012–014 równolegle z VO-010 po [ADR-008](../decyzje/008-desktop-electron.md). VO-015 równolegle z VO-011.

## Silnik desktopowy

Właściciel wybrał Electron ([ADR-008](../decyzje/008-desktop-electron.md)), bo daje ten sam Chromium na każdym systemie. Pomiary z §26 (okna wyjść, monitory, media, WebRTC) pozostają w etapie A5 i mogą wrócić do decyzji.

## Stan realizacji · 2026-12-17

| ID | Stan |
|---|---|
| VO-007 | Zakończone. Kopie w osobnym zasobniku, ręczne przebiegi z 16 grudnia z sumą SHA-256. Pierwszy nocny przebieg z harmonogramu potwierdzony 17 grudnia o 04:35 CET (`VO OK backup R2 SHA256`) |
| VO-008 | Zakończone 2026-12-17: nowy klucz kopii (prywatny na serwerze, decyzja właściciela), próba odtworzenia na jednorazowej bazie zgodna: 53 tabele i schemat 4 jak w produkcji. Starsze kopie zaszyfrowane dawnym kluczem są nie do odczytu |
| VO-009 | Zakończone: [mapa](01-inwentaryzacja.md) i prywatna mapa komponentów serwera |
| VO-010 | Przestrzeń robocza, `shared-styles`, `fonts`, `i18n`, `core`, `apps/web`. Lint, typy i build lokalnie i w CI. `shared-ui` w VO-020 |
| VO-011 | Vitest, Playwright e2e i automat zrzutów z trybem zmian. Zielone lokalnie i w CI |
| VO-012–013 | Szkielet Electron i smoke z buildu oraz spakowanej aplikacji. Zielone na Ubuntu, Windows i macOS |
| VO-014 | Workflow wydania stabilnego (szkic po akceptacji), prywatne instalatory testowe (zielone na trzech systemach). Klucze publiczne Ed25519 obu kanałów w `apps/desktop/src/update/keys.ts`, klucz prywatny w środowisku `production-release` z wymaganym zatwierdzeniem właściciela. Kanał aktualizacji przy pierwszym wydaniu (etap K) |
| VO-015 | Staging: rejestracja bez potwierdzenia maila, potwierdzona próbą w automacie stagingu. Produkcja bez zmian |
| VO-016 | Panel administracyjny, Cockpit i Portainer za Access z logowaniem GitHub i kontrolą tokenu na serwerze. Polityka właściciela ustawiona, Studio działa |
| VO-017 | api-test za Access i bramką serwera. Testy CI z tokenem serwisowym na czas przebiegu. Próba zielona |
| VO-018 | Migracje bazy: silnik z rejestrem, próba w CI, staging przy starcie. Produkcja po akceptacji właściciela |
| VO-019 | Wdrażanie web: staging z main, produkcja z commita stagingu po akceptacji, powrót sprawdzony |
| VO-020 | `shared-ui` z galerią `#/ui` i testami e2e. Ikona, znak i gęstość według [ADR-009](../decyzje/009-wyglad.md) |
| VO-021 | Konta i maile konta na prawdziwym stagingu (testy co noc, sprzątanie kont przez serwer). Zespół Access `verseon`, audyt nazw w Cloudflare czysty |
| VO-022 | Konta: profil i nazwa, logowanie nazwą, reset, zmiana adresu z anulowaniem, usunięcie konta, poczta konta przez funkcję (Brevo, skrzynka stagingu), CAPTCHA Turnstile, formularz kontaktu przez funkcję, jedna sesja na konto ([ADR-010](../decyzje/010-jedna-sesja.md)), strony logowania i ustawień konta, motyw jasny i ciemny. Zielone w CI i na stagingu. 17 grudnia: okno kontaktu z potwierdzeniem mailem, Worker poczty wsparcia i funkcja `/inbound`, logowanie w aplikacji przez przeglądarkę ([ADR-011](../decyzje/011-logowanie-desktop.md)), w produkcji migracje 0002–0004 i poczta konta. Publiczne `api.verseon.app` i Worker poczty działają, Brevo uwierzytelnione. Zostało: zakładki panelu admina (ustawienia maili, skrzynka z odpowiedziami wysyłanymi od razu) i wdrożenie web na produkcję |
