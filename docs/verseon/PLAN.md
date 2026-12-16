# Plan produktu i odbioru

Wersja odniesienia 1.6, §§ 26–28. Kolejność zmieniona po decyzji właściciela [ADR-006](decyzje/006-domena.md). Z dawnego etapu B przenosimy do etapu 0 nazwy, archiwizację i bezpieczne odłączenie dawnych usług. Litery zachowują zgodność ze specyfikacją. Tabela opisuje cel. Bieżące wyniki są w [przekazaniu](STAN.md).

| Etap | Zakres | Minimalna próba odbiorowa |
|---|---|---|
| [0](etapy/00-przejscie.md) | Tożsamość, przejście i podstawa kont według [ADR-005](decyzje/005-wydanie.md) | Odtworzenie archiwum, zamknięcie dawnych wejść i brak nieuzasadnionych starych nazw w aktywnej konfiguracji. Próba izolacji, Auth, poczty i wycofania przed promocją |
| A | Audyty i prototypy, §26 | Raport z porównania silników desktopowych na tych samych plikach i sprzęcie. Przetestowane okna, monitory, prezentacje, LAN, OBS, P2P i TURN. Ograniczenia zapisane przed wyborem |
| B | Dokończenie infrastruktury, §§24–25 | Próba izolacji z [ADR-003](decyzje/003-srodowiska.md), zatrzymanie testów i odtworzenie poprzedniego wydania |
| C | Fundament, §§16–17 i 20–23 | Czysta instalacja desktopowa bez internetu i konta otwiera projekt po restarcie. Web działa niezależnie |
| D | Widoki i prezentacja, §§10–13 | Dwa wyjścia prezentują różne treści. Zmiana podglądu nie zmienia emisji. Sprawdzić 10 warstw i warstwę wspólną, odpięcie ekranu oraz ponowne przypisanie |
| E | Biblia, §5 | Sterowanie dowolnym członkiem zestawu czterech przekładów, brak jednego kompaktuje układ. Piąty samodzielny przekład wyświetla się osobno |
| F | Pieśni, §6 | Import własnego śpiewnika zachowuje kolejność zwrotek, powtórzenia i wersje. Brak tłumaczenia nie przesuwa kolejnych części |
| G | Ogłoszenia i multimedia, §§7–8 | Odtworzenie lokalnego filmu z dźwiękiem i pokazu z animacją. Brak silnika daje czytelny komunikat |
| H | Plany i obsługa operatora, §§3–4, 9 i 18 | Operator przygotowuje plan, steruje klawiaturą i wraca do poprzedniego elementu bez przypadkowej emisji |
| I | Pilot, LAN, Global i OBS, §§14–15 | Sterowanie offline w LAN, lokalny film na zdalnym odbiorniku, wznowienie po zerwaniu sieci i cofnięcie dostępu |
| J | Konta, synchronizacja i prawa, §§16–19 | Rozwiązanie konfliktu dwóch kopii bez utraty oryginału, kontrola dostępu do katalogu i sprawdzenie uprawnień po wylogowaniu |
| K | Wydanie, §§23–25 i 28 | Prywatna próba całego nabożeństwa, instalacja, aktualizacja, powrót do stabilnej wersji, komplet pomocy i wyników dla wspieranych platform |

Przygotowanie środowiska pracy, testów i wydań opisuje [karta bazy pracy](etapy/01-baza.md). Łączy końcówkę etapu 0 z przygotowaniem etapów A–C.

## Jak rozstrzygać ryzyka etapu A

- **A1–A2** — zinwentaryzować wspólne komponenty i usługi. Dla każdej pozycji podać zależności, licencję, test oraz decyzję o zachowaniu, adaptacji lub wycofaniu.
- **A3** — porównać model edytora Makietki i wtyczki z wymaganiami widoków. Sprawdzić fonty, serializację, dopasowanie i zachowanie na różnych ekranach.
- **A4** — uruchomić konwerter oraz mapowania wersetów na legalnych próbkach. Osobno ocenić import, eksport, podział i scalanie.
- **A5** — porównać Tauri i Electron, adaptery prezentacji oraz połączenia bezpośrednie i przez serwer pośredniczący. Zapisać wersje, CPU, pamięć, opóźnienie i utracone klatki według [szablonu próby](szablony/proba.md). Progi ustalić przed pomiarem.

Do końca etapu D wystarczają dane syntetyczne. Przy odbiorze etapów E–K obowiązują też szczegółowe przypadki §28. Próba z tabeli stanowi minimum do szybkiego wykrycia regresji.
