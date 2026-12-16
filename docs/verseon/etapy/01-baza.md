# Baza pracy VerseOn · plan przygotowania środowiska

[Stan](../STAN.md) · [Plan](../PLAN.md) · [Etap 0](00-przejscie.md) · [Rejestr decyzji](../decyzje/README.md)

Cel: kompletne środowisko do dalszego programowania. Kopie danych, wspólne style i rozwiązania przejęte z archiwum poprzedniego projektu, silniki testów web i desktop, silnik wydań z dwiema liniami (produkcja i testy) oraz konta testowe bez poczty. Zgodnie z [ADR-007](../decyzje/007-czysty-start.md) przenosimy wybrane mechanizmy, nie całą dawną aplikację. Odnosi się do §§20–25 specyfikacji 1.6.

Stan zadań prowadzi [dziennik](../DZIENNIK.md). Szczegóły operacji na serwerze i u dostawców są w prywatnym repozytorium pod tym samym VO.

| ID | Zakres | Warunek odbioru |
|---|---|---|
| VO-007 | Osobny zasobnik kopii produkcji. Właściciel tworzy zasobnik i klucz ograniczony do niego, bo token automatu nie ma takich praw. Automat sprawdza klucz bez zmian, potem przełącza kopie z automatycznym powrotem | Klucz nie widzi innych zasobników. Próbka zapisana, odczytana i usunięta. Codzienna kopia trafia do nowego zasobnika ze zgodnym SHA-256. Działa tryb powrotu |
| VO-008 | Próba odtworzenia kopii na jednorazowej instancji | Odszyfrowanie, spis dumpa, import do osobnej bazy, zgodna liczba tabel i obiektów Storage. Bez treści danych w logach |
| VO-009 | A1 · inwentaryzacja poprzedniego projektu z archiwum: tokeny i style, komponenty, i18n, dostępność, auth, ustawienia, admin, poczta, Realtime, Playwright, automat zrzutów, CI | Mapa zachowaj, adaptuj, usuń. Zależności i licencje dla każdej pozycji. Lista elementów do VO-010 i VO-011 |
| VO-010 | Fundament repozytorium: przestrzeń robocza, `apps/web`, `packages/shared-styles`, `shared-ui`, `i18n`, `core`. Przeniesione style i komponenty z VO-009. Technologia interfejsu według §20.2 po audycie | Lint, typecheck i build w CI. Strona testowa za Access pokazuje przeniesione komponenty. Brak połączeń z produkcją |
| VO-011 | Silnik testów web: testy jednostkowe, Playwright e2e, zrzuty z mapą scenariusz → widok → plik, dane syntetyczne, selektywne uruchamianie w CI | Zielony przebieg na gałęzi. Zmiana jednego komponentu odświeża tylko jego zrzuty. Testy zatrzymują staging po zakończeniu |
| VO-012 | POC desktop Tauri i Electron według §20.3 i §26 na runnerach Windows, macOS i Linux: panel i 3 okna wyjść, monitory, pakowanie | Raport według [szablonu próby](../szablony/proba.md) z progami ustalonymi przed pomiarem. Propozycja ADR do decyzji właściciela. Próby na docelowym sprzęcie osobno |
| VO-013 | Silnik testów desktop dla wybranego silnika: smoke natywny, test IPC, wspólny interfejs w Playwright | Uruchomienie instalatora testowego, otwarcie okien i zamknięcie bez błędów na trzech systemach w CI |
| VO-014 | Silnik wydań. Linia testów: prywatne artefakty, inny identyfikator aplikacji, osobne endpointy i kanał aktualizacji. Linia produkcji: ta sama sprawdzona wersja po akceptacji właściciela. Web na Cloudflare, desktop z podpisanym manifestem aktualizacji i osobnymi kluczami | Wydanie testowe instaluje się obok stabilnego bez wpływu na nie. Healthcheck po wdrożeniu. Powrót do poprzedniej wersji web i desktop |
| VO-015 | Konta bez poczty. W testach automat zakłada konta syntetyczne z potwierdzonym adresem. W produkcji rejestracja zamknięta do czasu Zoho, konta właściciela tylko operacją serwerową | Logowanie kontem testowym w stagingu. Brak rejestracji publicznej w produkcji. Poczta ZeptoMail według [ADR-004](../decyzje/004-poczta.md) po odpowiedzi Zoho |

## Kolejność

VO-007 najpierw. VO-008 równolegle, gdy właściciel udostępni klucz odszyfrowania przez sekret. Potem VO-009 → VO-010 → VO-011. VO-012 może biec równolegle z VO-010. VO-013 i VO-014 po decyzji o silniku desktopowym. VO-015 równolegle z VO-011.

## Hipoteza dla VO-012

Kryterium z §20.3 to niezawodność wyświetlania, capture, audio i WebRTC, nie rozmiar instalatora. Hipoteza do sprawdzenia: Electron daje ten sam Chromium na każdym systemie, a Playwright steruje nim na Windows, macOS i Linux. Tauri WebDriver nie obsługuje macOS, a WebKitGTK na Linuksie ma słabsze WebRTC i media. Kosztem Electronu są większy instalator i zużycie pamięci. To nie jest wybór. Decyzję podejmuje właściciel po raporcie z POC.
