# ADR-008 · Silnik desktopowy Electron

Decyzja właściciela z 16 grudnia 2026 r. Dotyczy §20.3, §25 i §26 specyfikacji 1.6 oraz VO-012–014. Uzupełnia [ADR-005](005-wydanie.md).

## Problem i ograniczenia
Aplikacja prezentacyjna potrzebuje niezawodnych okien wyjść na wielu monitorach, odtwarzania mediów, przechwytywania obrazu i WebRTC na Windows, macOS i Linux. Testy muszą sterować prawdziwą aplikacją na tych trzech systemach. Nie mamy płatnych certyfikatów podpisu systemowego.

## Opcje i podstawa wyboru
Electron dostarcza ten sam Chromium na każdym systemie, a Playwright uruchamia go bezpośrednio na trzech systemach. Tauri używa systemowego silnika WWW: WebView2, WebKit lub WebKitGTK. Ma mniejszy instalator, ale media i WebRTC zachowują się różnie między systemami, a sterownik testów nie obsługuje macOS. Właściciel wybrał Electron ze względu na jednolity Chromium. Pełny POC z etapu A5 nie jest warunkiem decyzji. Pomiary wydajności pozostają w etapie A.

## Decyzja i skutki
- **Paczka:** `apps/desktop`, Electron z electron-builder; interfejs ze wspólnego `apps/web`.
- **Bezpieczeństwo okna:** protokół `app://verseon`, `contextIsolation`, `sandbox`, brak `nodeIntegration`, blokada nawigacji i uprawnień, wąski most w preloadzie.
- **Kanały:** test (`VerseOn Test`, `app.verseon.desktop.staging`) i stabilny (`VerseOn`, `app.verseon.desktop`). Instalują się obok siebie i mają osobne dane.
- **Aktualizacje:** manifesty podpisuje Ed25519 osobnym kluczem dla każdego kanału.
- **Instalatory:** testowe są prywatnymi artefaktami. Stabilne trafiają do szkicu wydania, który publikuje właściciel.
- **Podpis systemowy:** Windows bez certyfikatu, macOS z podpisem ad hoc.
- **Koszty:** większy instalator (około 270 MB po rozpakowaniu na Linuksie), większe zużycie pamięci i comiesięczne aktualizacje Chromium.

## Weryfikacja i powrót do tematu
Weryfikację opisują [silniki pracy](../silniki.md): smoke okna, mostu i izolacji na buildzie i spakowanej aplikacji w CI na trzech systemach. Do tematu wracamy, jeśli pomiary etapu A5 pokażą niespełnione progi okien wyjść albo mediów, albo jeśli koszt pamięci uniemożliwi pracę na docelowym sprzęcie.
