# ADR-010 · Jedna aktywna sesja na konto zamiast blokad zasobów

Decyzja właściciela z 16 grudnia 2026 r. Dotyczy VO-022.

## Problem i ograniczenia
Nie będzie blokad pojedynczych zasobów (pieśni, planów, widoków). Ta sama osoba nie może jednak nadpisać swoich danych z dwóch miejsc naraz, na przykład z aplikacji desktopowej w kościele i z przeglądarki w domu. Wbudowana opcja GoTrue „jedna sesja na użytkownika” działa odwrotnie: wygrywa nowsze logowanie.

## Opcje i podstawa wyboru
Rozważono blokady zasobów, wbudowaną opcję GoTrue i dzierżawę konta. Właściciel wybrał logowanie tylko w jednym miejscu: otwarta aplikacja z zalogowanym użytkownikiem nie pozwala zalogować się gdzie indziej bez świadomego przejęcia.

## Decyzja i skutki
- **Dzierżawa:** tabela `account_sessions` (migracja 0004). Sesja trzymająca konto co minutę daje znak życia. Po 3 minutach ciszy dzierżawa wygasa.
- **Druga sesja:** dostaje `session_active_elsewhere` z informacją, gdzie konto jest otwarte. Może przejąć konto tylko świeżo zalogowana hasłem (10 minut). Wyparta sesja traci refresh tokeny, a hak tokenu GoTrue nie odświeży jej tokenu.
- **Dane:** polityki zapisu RLS wymagają `session_is_holder()`. Stary token, ważny jeszcze do godziny, nie nadpisze danych. Każda nowa tabela z danymi użytkownika dostaje ten warunek w politykach zapisu.
- **Synchronizacja offline (etap J):** zapis z kontrolą wersji jako druga warstwa.
- **Produkcja:** hak włącza się dopiero po nałożeniu migracji 0004.

## Powrót
`GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED=false` (staging: `SESSION_HOOK`) i polityki bez `session_is_holder()` w nowej migracji.
