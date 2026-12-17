# ADR-012 · Wzorzec numeracji wersetów i mapy przekładów

Data 2026-12-17 · Status: **Proponowana** · Decyduje: właściciel · VO-025 · §5 specyfikacji · etap E

## Problem i ograniczenia
Przy wyświetlaniu kilku przekładów naraz każdy werset jednego przekładu musi mieć odpowiednik w pozostałych. Przekłady różnią się numeracją (przesunięcia przez granicę rozdziału, połączone i podzielone wersety). Niektóre obejmują tylko część Biblii, np. sam Nowy Testament albo Nowy Testament z Psalmami.

## Opcje i podstawa wyboru
| Opcja | Zalety | Wady |
|---|---|---|
| Mapy każdy z każdym | brak wzorca | liczba map rośnie z kwadratem liczby przekładów, ryzyko niespójności |
| **Jeden wzorzec, każdy przekład mapowany na niego** | jedna mapa na przekład, przejście między dowolnymi dwoma przez wzorzec | trzeba wybrać wzorzec |

Kandydat na wzorzec: numeracja oryginału (`org`: Biblia Hebrajska dla ST, wydania greckie dla NT), ta sama co w `bible-plans` (A4). Mapy 6 polskich przekładów na ten wzorzec już istnieją i przechodzą kontrolę spójności. Alternatywa: numeracja angielska (`eng`, KJV), bliższa części polskich przekładów, ale nieneutralna.

## Decyzja i skutki
Polecenie właściciela z 2026-12-17:
- jeden wzorzec numeracji;
- każdy przekład, także moduły właściciela, dostaje przy imporcie mapę na ten wzorzec;
- przekład niepełny (np. tylko NT albo NT z Psalmami) mapuje tylko księgi, które ma. Wersety, których nie ma, nie mają odpowiednika i przy wyświetlaniu kilku przekładów ich miejsce zostaje puste albo układ się kompaktuje (kryterium etapu E).

Do rozstrzygnięcia przez właściciela: wybór wzorca. Propozycja: `org`.

## Weryfikacja i powrót do tematu
Import przekładu tworzy mapę i przechodzi kontrolę: żaden werset dwa razy, każdy istnieje, księgi spoza przekładu oznaczone jako niedostępne. Test w etapie E na przekładzie w domenie publicznej i na przekładzie niepełnym (sam NT).
