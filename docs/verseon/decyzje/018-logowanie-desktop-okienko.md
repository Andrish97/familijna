# ADR-018 · Logowanie w aplikacji desktopowej w małym oknie z CAPTCHA strony

Data 2026-12-18 · Status: **Przyjęta** (właściciel, 2026-12-18) · Decyduje: właściciel · VO-022 · §16 specyfikacji · zastępuje odrzuconą [ADR-011](011-logowanie-desktop.md) · powiązane: [ADR-008](008-desktop-electron.md), [ADR-010](010-jedna-sesja.md), [ADR-014](014-strony-i-aplikacja-web.md)

## Problem i ograniczenia
Aplikacja desktopowa potrzebuje sesji konta. Logowanie hasłem przechodzi przez funkcje kont z tokenem Cloudflare Turnstile (`/functions/v1/auth/login`, akcja `login`). Widżet Turnstile działa tylko na domenach widżetu (`verseon.app`, `test.verseon.app`), a nie pod `app://verseon`. Właściciel odrzucił przeglądarkę systemową (ADR-011), pełne okno i osobną stronę logowania w aplikacji. Wskazał kierunek: małe okienko z formularzem w aplikacji i token CAPTCHA z małego widoku strony verseon.app pod formularzem. Nie sprawdzaliśmy jeszcze, jak Turnstile ocenia widok osadzony w Electronie (agent użytkownika z „Electron”).

## Opcje i podstawa wyboru
| Opcja | Turnstile | Bezpieczeństwo | Zgodność ze wskazaniem właściciela |
|---|---|---|---|
| Przeglądarka systemowa i powrót na 127.0.0.1 (ADR-011) | działa | dobre | odrzucona |
| Cała strona logowania verseon.app w oknie aplikacji | działa | zdalna strona z formularzem hasła w oknie aplikacji | odrzucona (pełne okno, osobna strona) |
| **Małe natywne okno z formularzem aplikacji i osadzonym widokiem samego widżetu** | działa, strona z domeny widżetu | hasło tylko w kodzie aplikacji, widok bez mostu i bez Node, osobna sesja | tak |

## Decyzja i skutki
- **Okno.** „Zaloguj się” w aplikacji otwiera małe natywne okno nad głównym (jak ustawienia i kontakt, krok 4 i 6.2: systemowe przyciski, nasz tytuł), około 400 × 520 px, bez zasłaniania całej aplikacji. Formularz to zwykły widok aplikacji (`#/okno/login`, komponenty `shared-ui`): nazwa lub adres, hasło z „pokaż”, „Zaloguj się”. „Nie masz konta?” i „Nie pamiętasz hasła?” otwierają strony `/login/` kanału w przeglądarce systemowej (rejestracja i reset zostają na stronie).
- **CAPTCHA.** Pod formularzem, w tym samym oknie, mały widok `WebContentsView` (300 × 65 px, przezroczysty, bez ramki) ładuje minimalną stronę kanału `https://verseon.app/desktop-captcha/?action=login&lang=xx` (staging `test.verseon.app`): tylko widżet Turnstile w trybie managed, bez stopki, `noindex`, CSP jak strona. Widok ma osobną sesję w pamięci (`partition` bez zapisu), `sandbox`, bez preloadu i bez mostu `verseon`, nawigację tylko w tej stronie, nowe okna zablokowane. Gdy Cloudflare zażąda wyzwania, widok powiększa się w tym samym miejscu do rozmiaru wyzwania, a okno rośnie tak, żeby nic nie było ucięte.
- **Wąski kanał.** Strona po wydaniu tokenu zmienia tylko fragment adresu (`#token=…`). Proces główny słucha `did-navigate-in-page` wyłącznie tego widoku, sprawdza źródło i odczytuje token. Nic innego z widoku nie trafia do aplikacji. Token jest jednorazowy: po każdej próbie widok odświeża widżet.
- **Logowanie.** Formularz oddaje dane procesowi głównemu (IPC), który woła `/functions/v1/auth/login` kanału z tokenem i zapisuje sesję tak jak dziś (proces główny, ADR-010: konto zajmuje `desktop`, przy zajętym koncie to samo okno „przejąć?” co w web). Hasło nie trafia do widoku strony ani do logów.
- **Koszt.** Nowa minimalna strona w mapie stron Workera (ADR-014), okno logowania w desktopie, obsługa widoku i kanału w procesie głównym. Kod ADR-011 (`loopback.ts`) zostaje usunięty po wdrożeniu tej decyzji.

**Wykonanie (2026-12-18):** okno, widok, kanał i logowanie zrobione według decyzji; `loopback.ts` i ścieżka `?desktop=` strony logowania usunięte. Szczegóły w [silnikach](../silniki.md). Widżet na stronie widoku jest zawsze widoczny (`appearance: always`), żeby miejsce pod formularzem nie było puste. Otwarte: próba na stagingu. Strona i API stagingu stoją za Access, więc wersja testowa aplikacji potrzebuje wyjątku Access dla `/xx/desktop-captcha/` i funkcji logowania albo próby od razu na produkcji przez właściciela. Rozrost widoku przy większym wyzwaniu Cloudflare sprawdzimy w tej próbie.

## Weryfikacja i powrót do tematu
Testy: jednostkowe kanału (zły źródłowy host, brak tokenu, token odczytany raz), e2e strony `desktop-captcha` z testowym kluczem Turnstile (`1x00000000000000000000AA`), smoke Electrona (okno, widok bez mostu, logowanie z atrapą funkcji), próba na stagingu z prawdziwym widżetem (staging przyjmuje testowy token dla automatów). Ręcznie właściciel: logowanie na Windows, macOS i Linux.

Wariant zastępczy, gdyby Cloudflare blokował widżet w widoku osadzonym (stałe niepowodzenie wyzwania w Electronie): widok dostaje agenta użytkownika bez „Electron”; jeśli to nie pomoże, decyzję wracamy do właściciela z danymi z próby (bez wdrażania innego wariantu bez jego zgody).
