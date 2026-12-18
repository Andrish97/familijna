# ADR-020 · Serwer LAN w desktopie: HTTP i WebSocket na `ws`

Data 2026-12-18 · Status: **Przyjęta** (zespół, w kierunku z przekazania właściciela 2026-12-18) · VO-031 · §14.1, §14.2, §20, §21.3, §22 specyfikacji · powiązane: [ADR-008](008-desktop-electron.md), [ADR-017](017-strona-podlaczania.md), [karta etapu C](../etapy/C-fundament.md#vo-031--lokalne-api-i-parowanie)

## Problem i ograniczenia
Piloty i odbiorniki w sieci lokalnej łączą się z desktopem bez internetu i konta (§20). Rejestr parowań (`PairingRegistry` w `@verseon/core`) już jest, brakuje transportu: zapytania HTTP do wymiany kodu na token i trwałego kanału na polecenia i stan. Serwer w procesie głównym otwiera port w sieci, więc musi być domyślnie wyłączony i wąski. Node w Electronie ma serwer HTTP, ale nie ma serwera WebSocket.

## Opcje i podstawa wyboru
| Opcja | Za | Przeciw |
|---|---|---|
| Własna implementacja protokołu WebSocket na `node:http` | bez zależności | ramki, fragmentacja, maski, ping i zamykanie to dużo kodu bezpieczeństwa do utrzymania |
| Socket.IO albo Fastify z wtyczkami | gotowe pokoje i ponawianie | własny protokół, kilkanaście pakietów, większa paczka |
| **`ws` (MIT, bez zależności, standard w Node) na `node:http`** | jeden mały pakiet, zwykły protokół WebSocket zgodny z przeglądarką i OBS, limit wiadomości | jedna zależność do aktualizacji |

## Decyzja i skutki
`apps/desktop/src/lan/server.ts`: `node:http` i `ws` (`noServer`, `maxPayload` 16 kB), dołączane do paczki przez esbuild (opcjonalne moduły natywne `bufferutil` i `utf-8-validate` pominięte). Zasady:

- **Włączanie jako ustawienie** (decyzja właściciela 2026-12-18): w Ustawieniach desktopu „Serwer lokalny”: „pytaj przy wysyłaniu na wyjście lokalne” (domyślnie) albo „zawsze włączony” (start razem z aplikacją). W trybie „pytaj”, gdy coś trafia na wyjście lokalne (odbiornik ekranu albo pilot w sieci LAN, nie dodatkowy monitor podłączony do komputera), a serwer nie działa, aplikacja pyta oknem (`useDialogs().confirm`), czy go włączyć. Zatrzymanie przez `stop` i przy zamykaniu aplikacji. Do zrobienia: ustawienie w lokalnej bazie i start w procesie głównym (dziś w kodzie tylko tryb ręczny). Słucha na jednym prywatnym adresie IPv4 komputera (`lanAddress`), nigdy na `0.0.0.0`; bez sieci lokalnej start kończy się błędem `no_lan`.
- **Tylko znane ścieżki:** `POST /api/v1/pairing/claim` (JSON do 1 kB, kod na token, błędy 400, 410, 429), `GET /api/v1/session` (token w `Authorization: Bearer`), gniazdo `/api/v1/ws`. Reszta 404, bez plików z dysku. Strona `/connect/` i odbiorniki dojdą jako lista dozwolonych plików z paczki (ADR-017).
- **Origin i Host:** dozwolony tylko brak `Origin` (natywny klient, OBS) albo własne źródło serwera; `Host` musi być dokładnie adresem serwera (ochrona przed DNS rebinding). Dotyczy też otwarcia gniazda.
- **Gniazdo:** pierwsza wiadomość `{type: 'auth', token}` w ciągu 5 s, token nigdy w adresie. Każde polecenie sprawdza token od nowa (`verify`), zakres (`checkCommand`) i idempotencję (`CommandDedup`), odpowiedź `ack` albo `error`. Odwołanie uprawnienia zamyka jego gniazda od razu (kod 4003). Najwyżej 64 połączenia.
- **Operator** widzi uprawnienia z kodami i połączenia bez tokenów (`lan.status`). Tokeny nie trafiają do interfejsu ani do logów.

## Weryfikacja i powrót do tematu
Test przez prawdziwe gniazdo (`apps/desktop/src/lan/server.test.ts`): kod, token, polecenie raz mimo ponowienia, zakres, limit prób, za duże ciało, ścieżki, obce `Origin` i `Host`, gniazdo bez tokenu, odwołanie. Smoke Electrona: serwer wyłączony po starcie, włączenie, kod z mostu, token przez sieć, odwołanie, zatrzymanie. Wracamy do tematu przy audycie bezpieczeństwa LAN (TLS w sieci lokalnej, długość kodu) albo gdy runtime prezentacji będzie potrzebował wysyłki stanu do odbiorników.
