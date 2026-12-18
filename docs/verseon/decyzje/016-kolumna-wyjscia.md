# ADR-016 · Kolumna „Wyjścia” w aplikacji

**Stan: Przyjęta** (właściciel, 2026-12-18, z uwagą o przewijaniu) · 2026-12-18 · decyduje właściciel · VO-022 · specyfikacja 1.6 §3.1, §3.3, §12, §13 · powiązane: [ADR-014](014-strony-i-aplikacja-web.md)

## Problem i ograniczenia

Prawa kolumna przestrzeni roboczej w aplikacji web pokazuje dziś tylko napis „Ekrany są dostępne w aplikacji na komputer”. Właściciel (przegląd 2026-12-18): ekrany są dostępne także w aplikacji web, jeśli je przypisaliśmy i włączyliśmy i są otwarte gdzie indziej (np. ekrany web). W kolumnie widać to, co jest w danej chwili wyświetlane. Kolejność kart można wybrać, bo mieszczą się cztery.

Specyfikacja: prawy panel pokazuje karty aktywnych **zwykłych** wyjść, każda z dwoma prawdziwymi podglądami, „Następnie” i „Teraz” (§3.1). Widoki OBS są w module Widoki, nie w domyślnej liście. Karta pokazuje stan wyjścia: sprzężone, zamrożone, niezależne, wyczernione albo rozłączone (§3.3). Operator web ma tylko transport Global i nie przydziela monitorów ani nie hostuje LAN (§12.4). Podgląd renderuje tę samą definicję widoku i dane co wyjście, nie sztuczną miniaturę (§3.1). Runtime prezentacji i transport Global nie są jeszcze zbudowane (etapy po C).

## Opcje i podstawa wyboru

1. **Kolumna tylko w desktopie** (stan dzisiejszy). Sprzeczne z uwagą właściciela i z §12.4 (web steruje wyjściami Global).
2. **Kolumna w web i desktopie, ta sama karta wyjścia** (wybór). Jedna karta i jeden komponent zgodnie z zasadą „web i desktop różnią się jak najmniej” (ADR-014). Różni się tylko lista transportów: w web wyłącznie Global, w desktopie Kabel, LAN i Global.
3. **Osobny ekran „Wyjścia” zamiast kolumny.** Zabiera miejsce na pracę i łamie §3.1.

## Decyzja i skutki

- Prawa kolumna „Wyjścia” w web i desktopie pokazuje karty aktywnych zwykłych wyjść: przypisanych i włączonych w module Widoki i mających co najmniej jeden połączony odbiornik (okno, monitor, ekran web, inne urządzenie przez Global). Wyjście bez odbiornika ma kartę ze stanem „rozłączone”, gdy jest włączone.
- Karta: nazwa wyjścia, transporty (ikony Kabel, LAN, Global), stan (sprzężone, zamrożone, niezależne, wyczernione, rozłączone), podgląd „Teraz” (co jest wyświetlane w tej chwili) i „Następnie” (przygotowane). Podgląd to ta sama definicja widoku w małej skali.
- W kolumnie mieszczą się cztery karty, dalsze są dostępne przez przewijanie kolumny (uwaga właściciela przy przyjęciu, 2026-12-18). Kolejność kart i to, które wyjścia trafiają do kolumny, ustala operator w module Widoki (przeciągnięcie albo strzałki, włączenie w kolumnie), zapis na koncie. Przy niskim oknie karta pokazuje tylko „Teraz” zamiast ucinać treść.
- Widoki OBS nie trafiają do kolumny (§3.1). Ich stan i sterowanie są w module Widoki.
- Zalążek do czasu runtime: karta z danymi testowymi w galerii `#/ui` i w kolumnie (komponent `OutputCard` w `shared-ui`), bez transportu. Pełne działanie przychodzi z runtime prezentacji i Global. Zrobione 2026-12-18: model `outputs.ts` w `@verseon/core` (`columnOutputs`, `moveOutput`), `OutputCard` w `shared-ui`, dane testowe w kolumnie tylko na stagingu i lokalnie (produkcja pokazuje pusty stan), nowe ikony `cable` i `lan`.

## Weryfikacja i powrót do tematu

Zrzuty kolumny z 0–4 kartami w trzech językach i przy najmniejszym dopuszczonym oknie, bez uciętych kart. Test e2e kolejności (zapis i odczyt). Wracamy do tematu, gdy audyt Global albo runtime (§13, §15) zmieni model wyjść, albo gdy właściciel zechce więcej niż czterech kart.
