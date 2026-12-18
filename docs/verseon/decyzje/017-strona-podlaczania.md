# ADR-017 · Strona „Podłącz” dla ekranów i pilotów, telefon i PWA

**Stan: Przyjęta** (właściciel, 2026-12-18) · 2026-12-18 · decyduje właściciel · VO-022 · specyfikacja 1.6 §12.3–12.5, §14 · powiązane: [ADR-014](014-strony-i-aplikacja-web.md), [ADR-016](016-kolumna-wyjscia.md)

## Problem i ograniczenia

Właściciel (przegląd 2026-12-18): strona podłączania według specyfikacji, bardzo podobna do „Podłącz urządzenie” z poprzedniego projektu. Kodem albo linkiem podłączamy ekrany i piloty, globalne i lokalne. OBS dostaje krótkie linki lokalne albo globalne. Telefon i PWA działają jak w poprzednim projekcie, który był testowany na iOS i Androidzie, także do podłączenia pilota.

Specyfikacja: LAN to adres serwera lokalnego desktopu, a Global to strona publiczna. W obu przypadkach są wybory „Podłącz pilot” i „Podłącz widok” oraz kod albo QR lub link, w tym samym wyglądzie (§14.1). Krótki kod jest wygodnym identyfikatorem parowania, nie zabezpieczeniem. Potrzebne są: limit prób, krótko ważny token po kodzie, rotacja i dezaktywacja, zakaz przeglądania listy sesji. OBS dostaje kopiowalny, unieważnialny URL Browser Source (§12.5). Odbiorca nie potrzebuje konta (§12.4). Transport Global i serwer LAN desktopu nie są jeszcze zbudowane.

Poprzedni projekt: strona `/connect/` z jednym polem na 6-cyfrowy kod w stylu BLIK. Kod zamienia się w pełny link urządzenia (`share_key`), a typ urządzenia wynika z kodu. Na serwerze są limity nieudanych prób: 10 na 10 minut z jednego adresu i 200 na godzinę łącznie, po przekroczeniu łącznego limitu CAPTCHA. Ekran po podłączeniu działa na pełnym ekranie (strona `/connect/tv/`).

## Opcje i podstawa wyboru

1. **Dwa osobne formularze** („Podłącz pilot”, „Podłącz widok”). Dosłownie jak §14.1, ale odbiorca musi wiedzieć, co wybrać, a kod i tak niesie typ.
2. **Jedna strona „Podłącz” z jednym polem** jak w poprzednim projekcie, z dwoma kafelkami-podpowiedziami („Ekran” i „Pilot”) nad polem (wybór). Kod rozstrzyga typ, a kafelki tylko wyjaśniają. Wygląd jest ten sam w LAN i Global, więc spełnia §14.1 bez dodatkowego kroku.
3. **Tylko linki i QR, bez kodu.** Gorsze dla telewizorów i pilotów, na których trudno wpisać długi adres.

## Decyzja i skutki

- **Strona `/xx/connect/`** w strefie bez logowania (strona, nie okno). Działa na telefonie, tablecie i telewizorze bez blokady (`WindowGuard` z `allowPhone` tylko tutaj i na ekranie odbiornika). Jedno pole na 6-cyfrowy kod, link `?k=` otwiera od razu bez wpisywania, QR z aplikacji prowadzi pod ten sam link.
- **Ten sam frontend w dwóch miejscach:** Global na verseon.app (Worker strony), LAN z serwera lokalnego desktopu pod `http://adres:port/connect/`, tylko w języku wizualnym, bez konta i internetu. Kod LAN rozstrzyga desktop, kod Global funkcja serwera.
- **Bezpieczeństwo jak w poprzednim projekcie i §14.1:** liczone tylko nieudane próby (10 na 10 minut z adresu, 200 na godzinę łącznie, potem CAPTCHA). Po kodzie odbiorca dostaje krótko ważny token z zakresem (widok albo pilot o danych uprawnieniach). Kod i link można rotować i dezaktywować, a unieważnienie odcina od razu. Brak API listującego sesje.
- **Po podłączeniu:** ekran przechodzi na pełny ekran bez interfejsu operatora (blokada wygaszania ekranu, ponowne łączenie z bieżącą rewizją). Pilot pokazuje tylko dozwolone akcje (§14.2).
- **OBS:** w module Widoki kopiowalny krótki link, lokalny `http://adres:port/o/<id>` albo globalny `https://verseon.app/o/<id>`. `<id>` to długi, losowy, unieważnialny identyfikator, nie 6-cyfrowy kod. Linków nie zapisujemy w logach ani dokumentacji.
- **Telefon i PWA jak w poprzednim projekcie:** manifest z `display: standalone`, ikony i `apple-touch-icon`, `viewport-fit=cover` i strefy bezpieczne (już są), instalacja z przeglądarki na iOS i Androidzie. Pilot i ekran zainstalowane jako PWA otwierają się od razu na ostatnim połączeniu. Zakres PWA obejmuje `/connect/` i stronę pilota, a aplikacja operatora ma własny zakres.
- **Kolejność prac:** najpierw strona `/connect/` z polem kodu i obsługą błędów (zalążek z danymi testowymi, zrzuty telefonu i telewizora). Potem rozstrzyganie kodu Global w funkcji serwera z limitami (migracja i test w CI). Potem LAN w desktopie i OBS razem z runtime prezentacji (etapy po C).

**Wykonanie (2026-12-18):** zalążek strony zrobiony (`apps/web/src/connect/`). Skaner QR jak w poprzednim projekcie: `BarcodeDetector`, a na iOS biblioteka `jsqr` (Apache-2.0, pobierana dopiero przy skanowaniu); dlatego `Permissions-Policy` pozwala na aparat z własnego źródła (`camera=(self)`). Kod QR może prowadzić tylko na stronę „Podłącz” na stronie Global albo pod adres w sieci lokalnej. Rozstrzyganie Global w funkcji serwera `connect/resolve` z limitami jak w poprzednim projekcie (`connect-code.js`): 10 nieudanych prób na 10 minut z adresu, 200 na godzinę łącznie, potem CAPTCHA; migracja `0009_kody_podlaczenia.sql`, próba funkcji w CI serwera. Poza produkcją dwa kody pokazowe. Serwer LAN desktopu: [ADR-020](020-serwer-lan.md).

## Weryfikacja i powrót do tematu

Zrzuty strony na telefonie, tablecie i telewizorze w trzech językach, bez blokady i bez uciętych elementów. Testy e2e: zły kod, limit prób, link `?k=`. Test funkcji serwera dla limitów i unieważnienia. Próba PWA na iOS i Androidzie przy pierwszej wersji z pilotem. Wracamy do tematu po audycie bezpieczeństwa Global (długość kodu, §14.1) albo gdy właściciel zechce dwóch osobnych formularzy.
