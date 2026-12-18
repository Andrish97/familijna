# ADR-019 · Jedna przestrzeń robocza bez ekranu projektów

Data 2026-12-18 · Status: **Przyjęta** (właściciel, 2026-12-18) · Decyduje: właściciel · VO-028 · §2.3, §9, §16.1, §17.1 specyfikacji · powiązane: [ADR-014](014-strony-i-aplikacja-web.md), [karta etapu C](../etapy/C-fundament.md)

## Problem i ograniczenia
Karta etapu C ma zadanie VO-028 „ekran projektów: lista, nowy projekt, ostatnio otwarty po starcie”, a lokalna baza desktopu ma tabelę `projects` z mostem `projects.list/create/open` (VO-027). Specyfikacja nie zna jednak projektu jako jednostki pracy. §17.1 opisuje jedną osobistą przestrzeń roboczą konta (desktop: jedna lokalna baza), §2.3 wylicza moduły aplikacji (Wyświetlanie, Zasoby, Widoki, Piloty, Synchronizacja, Ustawienia) bez projektów, a kolejność materiałów na nabożeństwo porządkuje plan (§9: tworzenie, kopiowanie, kategorie, szablony). Ekran projektów dodałby warstwę, której web (jedna przestrzeń chmurowa) nie ma.

## Opcje i podstawa wyboru
| Opcja | Zgodność ze specyfikacją | Web i desktop | Koszt |
|---|---|---|---|
| Ekran projektów przed aplikacją (lista, nowy, ostatni) | brak w specyfikacji | różne (web bez projektów) | ekran, przełączanie, synchronizacja projektów |
| **Jedna przestrzeń robocza, start prosto w „Wyświetlanie”; porządek materiałów w planach (§9)** | pełna | takie same | usunięcie nieużywanej tabeli i mostu |

## Decyzja i skutki
Aplikacja desktopowa po starcie otwiera od razu przestrzeń roboczą (jak dziś), bez ekranu projektów. Plany z §9 (z kategoriami i szablonami) są jedyną jednostką porządkowania nabożeństw, w web i desktopie tak samo. VO-028 zostaje zamknięte bez wykonania. Tabela `projects` i most `projects.*` znikają kolejną migracją lokalnej bazy razem z pierwszymi tabelami planów (etap D), a smoke Electrona sprawdza wtedy trwałość planu po restarcie zamiast projektu. Ostatnio otwarty plan po starcie zapamiętują ustawienia (`settings`).

## Weryfikacja i powrót do tematu
Weryfikacja: start aplikacji bez ekranu pośredniego, smoke Electrona z planem po restarcie. Wracamy do tematu, gdy właściciel zechce oddzielnych przestrzeni (np. kilka zborów na jednym komputerze): wtedy osobne katalogi danych zamiast projektów w jednej bazie.
