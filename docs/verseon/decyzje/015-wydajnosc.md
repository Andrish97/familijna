# ADR-015 · Wydajność strony i aplikacji jak w poprzednim projekcie

Data 2026-12-17 · Status: **Przyjęta** (uwaga właściciela z 2026-12-17) · Decyduje: właściciel · VO-022 · powiązane: [ADR-013](013-silnik-testow.md), [ADR-014](014-strony-i-aplikacja-web.md)

## Problem i ograniczenia
Poprzedni projekt wcześnie pobierał moduły i części słownika, wersjonował pliki treścią i pilnował progów Lighthouse. VerseOn miał jedną paczkę 454 kB (127 kB gzip) z kodem wszystkich stron i trzema słownikami, bez cache aplikacji.

## Opcje i podstawa wyboru
Przenosimy zasady, a nie skrypty: Vite sam wersjonuje pliki treścią i dopisuje `modulepreload` dla wspólnych modułów, więc skrypty `content-hash-assets.cjs` i `module-preload.cjs` z eeb2337f nie są potrzebne.

## Decyzja i skutki
- **Podział kodu:** strony publiczne, logowanie, strony z maili, konto i aplikacja to osobne części (`React.lazy`). Po pokazaniu strony w tle pobieramy następną część: strona główna → logowanie → aplikacja.
- **Słowniki:** polski w paczce (zapasowy), angielski i ukraiński osobno. Słownik języka użytkownika rusza przy starcie, równolegle z interfejsem.
- **Cache:** pliki `/assets/*` z wersją w nazwie mają `immutable` na rok (Worker strony), strony `no-store`. Service worker (`apps/web/sw-plugin.ts`, generowany przy buildzie) trzyma pliki wydania, strony pobiera najpierw z sieci, a bez sieci pokazuje ostatnią pobraną. Nowe wydanie zastępuje starą pamięć. Desktop startuje z plików lokalnych (`app://verseon`).
- **Budżet:** `tests/budget.mjs` w CI: wejście JS do 110 kB gzip, CSS do 30 kB, każda leniwa część do 40 kB. Wynik 2026-12-17: 97 kB, 22,8 kB, 11,1 kB.

## Weryfikacja i powrót do tematu
CI `web` (budżet, e2e na Workerze strony), smoke Electrona. Wracamy, gdy budżet zostanie przekroczony albo pomiar na sprzęcie (etapy D i I) pokaże wolny start. Wtedy także Lighthouse w prywatnych testach stagingu.
