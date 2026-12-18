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

Panel admina (VO-022) działa na produkcji od 2026-12-17. Polecenia i uwagi właściciela z 2026-12-17 są przypisane do kroków niżej. Robimy je po kolei, jeden krok naraz. Zasady stron i aplikacji: [ADR-014](decyzje/014-strony-i-aplikacja-web.md), silnik testów: [ADR-013](decyzje/013-silnik-testow.md).

| Krok | Zakres (uwagi właściciela) | Stan |
|---|---|---|
| 1 | Silnik testów osobno od wdrażania, testy punktowe, wdrożenie bez powtórki testów. Kolejka operacji serwera. Usuwanie nieużywanych workflow z przebiegami | zrobione na main |
| 2 | Strony i aplikacja web: tagi języka, przekierowania, 404 (pełna); strona główna tylko bez logowania, instrukcja, polityka, regulamin jako zalążki ze stopką; ikony języka i motywu dla niezalogowanych, po zalogowaniu w ustawieniach; strzałka w logowaniu; logowanie i aplikacja tylko komputer albo duży tablet; klawiatura ekranowa w zasadach UI; jedna strona bez przeładowań; jedna sesja z przejęciem; pasek aplikacji w trzech częściach (plan/historia i zwijanie kolumny, cztery tryby i biblioteka, widoki, ustawienia, instrukcja), ustawienia i instrukcja w oknach, biblioteka i widoki na całą przestrzeń z powrotem; „Pobierz” w web | zrobione w kodzie (zalążki z działającymi mechanizmami) |
| 3 | Staging: web z Workerem strony i panel z main, „testy stagingu” `auto` (pierwszy przebieg potwierdza krok 1 i 2) | zrobione: commit `f3fa8e1` na test.verseon.app i admin-test, testy stagingu zielone we wszystkich zestawach |
| 4 | Desktop: pasek aplikacji jako pasek tytułu (zrobione w kodzie: macOS bez znaku, Windows i Linux ze znakiem), ustawienia i instrukcja jako natywne okna systemowe; web i desktop różnią się jak najmniej | zrobione, CI na trzech systemach zielone |
| 5 | **Wydajność jak w poprzednim projekcie** (uwaga właściciela z etapu przygotowawczego): wczesne pobieranie całego grafu modułów (`modulepreload`, wzorzec `scripts/module-preload.cjs` w eeb2337f), adresy plików z wersją z treści i długi cache (Vite i Worker już to robią, do sprawdzenia), wczesne pobranie słownika w języku użytkownika, podział kodu na widoki z wczesnym pobieraniem, cache aplikacji w service workerze PWA (§2.1: lokalny cache web), progi i pomiar w CI (wzorzec `lighthouse.yml`), w desktopie start z lokalnych plików. Zapis w ADR i `silniki.md` | zrobione w kodzie ([ADR-015](decyzje/015-wydajnosc.md)): wejście 454 → 333 kB (98 kB gzip), słowniki osobno, service worker, budżet w CI; staging `f2a46fb` i testy stagingu zielone |
| 6 | **Poprawki z przeglądu właściciela 2026-12-17** (każdą obejrzeć na zrzutach desktop i telefon w trzech językach przed commitem): (a) panel admina (zrobione w kodzie, do wdrożenia na staging razem z migracją 0006 i API serwera): 502 z `/api/*` pokazuje stan „Środowisko jest zatrzymane” z „Spróbuj ponownie” (produkcji nie da się sprawdzić tokenem CI, do obejrzenia przez właściciela); błąd CSP: ramka `srcdoc` z HTML maila dziedziczyła `style-src 'self'`, teraz HTML podaje funkcja serwera (`/api/messages/html`) z własną polityką; zakładka „Wykluczenia” z wzorcami (`ci+*`, `panel-*` automatyczne, własne dodawane) i „Pokaż wykluczone” w skrzynce; (b) strony: logowanie krzywe (zrobione: karta na środku), stopka zawsze na dole na każdej stronie (zrobione), „Zaloguj się” powtórzone (zrobione: tylko na pasku górnym), okno kontaktu bez przewijania (lokalnie nie przewija się przy 1366×768, 1280×720, 1024×640 i na telefonie; sprawdzić z prawdziwym Turnstile na stagingu), instrukcja z przyciskiem „?” i układem jak w poprzednim projekcie (zrobione: `DocLayout` dla instrukcji, polityki i regulaminu, polityka i regulamin w aplikacji w Ustawieniach; „?” otwiera rozdział dla bieżącego miejsca: pole `manual` w mapie stron, „?” w rogu logowania), strefy bezpieczne telefonu (safe-area) jak w poprzednim projekcie (zrobione: `viewport-fit=cover`, style już liczą `env(safe-area-inset-*)`); (c) telefon: działają tylko strona główna, 404, instrukcja, polityka, regulamin i strona podłączania pilotów, dostosowane do telefonu; reszta zablokowana (`WindowGuard`) (zrobione: logowanie, konto, aplikacja i panel admina zablokowane, strony publiczne na telefonie obejrzane; strona pilotów powstanie w etapie z pilotami, bez blokady); (d) jeden dokument zasad UI ([`ui.md`](ui.md), zrobione): każdy element uniwersalny (komponenty, pasek, okna, przyciski, stopka, klawiatura ekranowa, strefy bezpieczne, blokady urządzeń) z opisem, jak i kiedy używać. Dziś zasady są rozproszone (README stylów, galeria `#/ui`, ADR-009, ADR-014) | zrobione, na stagingu (`43e0249`, testy stagingu zielone); zostaje: operacja „panel” z `no-transform` (Cloudflare wstrzykuje skrypt Web Analytics łamiący CSP; zmienia też produkcyjny admin, więc za zgodą właściciela) i okno kontaktu z prawdziwym Turnstile |
| 6a (następny) | Panel admina: PWA z powiadomieniami jak w poprzednim projekcie (Web Push z VAPID). Zaczęte na gałęziach `claude/powiadomienia-panelu-wip` w obu repo (migracja 0006 i `web-push.js`, nietestowane, nie scalać bez prób). Plan: subskrypcje urządzeń (`push_admin_*`), wysyłka od razu z funkcji serwera po zapisie wiadomości i zgłoszenia, klucze VAPID w `.env` środowiska (`stack/init.py`, openssl), service worker panelu z `push` i `notificationclick`, włączanie w ustawieniach panelu, test w CI `functions` | do zrobienia |
| 7 | Logowanie w desktopie (nowy ADR do akceptacji właściciela w miejsce odrzuconej ADR-011, kierunek w jej sekcji „Odrzucenie”): małe okienko w aplikacji z formularzem, które woła istniejące funkcje kont; token Turnstile z małego przezroczystego widoku strony verseon.app (staging test.verseon.app) pod okienkiem, przekazany wąskim kanałem, osobna sesja, bez mostu i Node. Na stronie web zostaje zwykła strona logowania. Jedna sesja w desktopie. Smoke Electrona i próba na stagingu | do zrobienia |
| 8 | Produkcja po zgodzie właściciela. Nowy kandydat: commit `43e02499eba2ecc17592f39e5b738619d18a104c` (kroki 1–6: strony, dokumenty w układzie instrukcji, logowanie, telefon, panel bez błędu CSP, wykluczenia), działa na stagingu, ma wynik `testy-<sha>`. Wymaga po kolei: `migrate` (0006 na produkcji, z kopią), `prepare` (funkcje serwera z API wykluczeń i HTML maila), „aplikacja web” `target=production` i `target=admin-production` z tym `ref`, operacja `panel` (`no-transform` w panelu, dotyczy też admin-test). Poprzedni kandydat `f2a46fb` nieaktualny | czeka na zgodę |
| 9 | Etap C (specyfikacja 1.6 z uzupełnieniami właściciela z 2026-12-17: tryb jednego przekładu w Biblii §5.2, tryb jednego tłumaczenia pieśni §6.2, przyciski i skróty) ([karta](etapy/C-fundament.md)): VO-028 ekran projektów, VO-029 magazyn plików | do zrobienia |
| później | Adresy instalatorów przy pierwszym wydaniu; pełne treści stron; profil BuyCoffee z przyciskiem wsparcia (właściciel) | |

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
