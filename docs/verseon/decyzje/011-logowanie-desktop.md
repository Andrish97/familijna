# ADR-011 · Logowanie w aplikacji desktopowej przez przeglądarkę systemową

Data 2026-12-17 · Status: **Odrzucona** (właściciel, 2026-12-17) · Decyduje: właściciel · VO-022 · §16 specyfikacji · powiązane: [ADR-008](008-desktop-electron.md), [ADR-010](010-jedna-sesja.md)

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

Właściciel nie przyjął logowania przez przeglądarkę systemową (2026-12-17). Do przygotowania nowy ADR. Kierunek: okno logowania w samej aplikacji, które ładuje prawdziwą stronę `https://verseon.app/login/` (Turnstile działa na domenie widżetu). Okno ma osobną sesję, bez mostu `verseon` i bez dostępu do Node. Proces główny przejmuje sesję wąskim kanałem i od razu ją odświeża. Kod z `apps/desktop/src/auth/loopback.ts` zostaje do czasu nowej decyzji, ale aplikacja nie powinna go pokazywać jako docelowego logowania.
