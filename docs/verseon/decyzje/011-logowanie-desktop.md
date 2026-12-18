# ADR-011 · Logowanie w aplikacji desktopowej przez przeglądarkę systemową

Data 2026-12-17 · Status: **Odrzucona** (właściciel, 2026-12-17), zastąpiona przez [ADR-018](018-logowanie-desktop-okienko.md) · Decyduje: właściciel · VO-022 · §16 specyfikacji · powiązane: [ADR-008](008-desktop-electron.md), [ADR-010](010-jedna-sesja.md)

## Problem i ograniczenia
Logowanie hasłem wymaga tokenu Cloudflare Turnstile. Widżet nie działa pod `app://verseon`, bo Turnstile przyjmuje tylko domeny widżetu (`verseon.app`, `test.verseon.app`). Aplikacja musi jednak dostać sesję konta.

## Opcje i podstawa wyboru
| Opcja | Turnstile | Bezpieczeństwo | Koszt |
|---|---|---|---|
| Osadzić stronę logowania w oknie Electron | działa tylko po zmianie źródła okna na https | okno aplikacji ładuje zdalną stronę z dostępem do mostu, trzeba osobnej izolacji | średni |
| Własny protokół `verseon://` z przeglądarki | działa | rejestracja protokołu zawodna (AppImage, kilka kanałów naraz), przechwycenie przez inną aplikację | średni |
| **Przeglądarka systemowa i powrót na 127.0.0.1 (RFC 8252)** | działa | port losowy, jednorazowy stan, token we fragmencie adresu, natychmiastowa rotacja | mały |

## Decyzja i skutki
Aplikacja słucha na `127.0.0.1` na losowym porcie i otwiera stronę `/login/?desktop=<port>&state=<stan>` swojego kanału w przeglądarce systemowej. Po zalogowaniu strona nie zachowuje sesji. Przechodzi na `http://127.0.0.1:<port>/callback?state=…#refresh_token=…`, a lokalna strona odsyła token metodą POST i usuwa go z adresu. Proces główny od razu wymienia refresh token na nową sesję, co unieważnia kopię z przeglądarki. Potem interfejs zajmuje konto jako `desktop` (ADR-010). Logowanie ma limit 10 minut i można je anulować. Kod: `apps/desktop/src/auth/loopback.ts`, `apps/web/src/account/LoginPage.tsx`.

## Weryfikacja i powrót do tematu
Testy: `loopback.test.ts` (zły stan, limit czasu, anulowanie), e2e „logowanie dla aplikacji desktopowej” (powrót na 127.0.0.1, brak sesji w przeglądarce), smoke Electrona (most `login`). Pełna próba z prawdziwym kontem wymaga publicznego `api.verseon.app`. Do tematu wracamy, gdy przeglądarki zaczną blokować przejście ze strony https na `127.0.0.1` (Private Network Access) albo gdy Turnstile zacznie wspierać aplikacje natywne.

## Odrzucenie

Właściciel nie przyjął logowania przez przeglądarkę systemową (2026-12-17). Nie chce też pełnego okna ani osobnej strony logowania w aplikacji. Do przygotowania nowy ADR według jego wskazań:

- **Formularz w aplikacji:** małe okienko (w rogu albo wyskakujące na chwilę, bez zasłaniania całego ekranu) z polami nazwa lub adres i hasło. Aplikacja sama woła istniejące endpointy funkcji kont (`/functions/v1/auth/login` i pozostałe).
- **CAPTCHA:** Turnstile przyjmuje tylko domeny widżetu, a nie `app://verseon`. Token wydaje więc mały, przezroczysty widok bez ramki z minimalną stroną z domeny verseon.app (na stagingu test.verseon.app), ustawiony pod okienkiem logowania. W trybie managed zwykle przechodzi bez pytania, a gdy Cloudflare zażąda wyzwania, widok jest mały i w tym samym miejscu. Strona ma tylko widżet i oddaje token procesowi głównemu wąskim kanałem. Bez mostu `verseon` i bez dostępu do Node, w osobnej sesji. Aplikacja dołącza token do wywołania endpointu.
- **Powrót:** gdyby Cloudflare zablokował widżet w osadzonym widoku, ADR opisze wariant zastępczy przed wdrożeniem.

Kod z `apps/desktop/src/auth/loopback.ts` zostaje do czasu nowej decyzji, ale aplikacja nie pokazuje go jako docelowego logowania.
