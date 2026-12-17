# ADR-012 · Wzorzec numeracji wersetów i mapy przekładów

Data 2026-12-17 · Status: **Przyjęta** (właściciel, 2026-12-17) · Decyduje: właściciel · VO-025 · §§5.2–5.3 specyfikacji · etap E

Uzupełnia §5.3 specyfikacji 1.6 (relacje 1:1, 1:wiele, wiele:1, wiele:wiele, statusy exact, split, merged, approximate, unresolved, manually_verified, ręczna korekta przy imporcie) i §5.2 (zestaw do czterech przekładów, sterowanie dowolnym członkiem, kompaktowanie slotów). W razie różnicy pierwszeństwo ma specyfikacja.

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

**Wzorzec: `org`** (numeracja oryginału). Przyjęty przez właściciela 2026-12-17.

**Zaznaczanie przy kilku przekładach** (polecenie właściciela: werset zaznaczony w jednym przekładzie wyświetla się w pozostałych):
- **Jeden do jednego:** zaznaczony werset i jego odpowiedniki w pozostałych przekładach.
- **Jeden do wielu** (werset przekładu A to dwa wersety przekładu B): B pokazuje oba wersety.
- **Wiele do jednego** (dwa wersety A to jeden werset B): zaznaczenie w A rozszerza się samo na całą grupę, a B pokazuje swój jeden werset. Nie da się wyświetlić połowy grupy, bo drugi przekład pokazałby wtedy tekst, którego nie ma w pierwszym.
- **Ogólnie:** zaznaczenie zawsze obejmuje najmniejszą grupę wersetów, która ma pełne odpowiedniki we wszystkich wyświetlanych przekładach. Operator widzi, że zakres został rozszerzony (np. adres „Pwt 5,17–20” zamiast „Pwt 5,17”).
- **Brak odpowiednika:** przekład, który nie ma tej księgi albo wersetu, wypada z payloadu, a sloty się kompaktują (§5.2: A,B,C,D bez C daje [A,B,D] i wariant Biblia 3). Gdy brak dotyczy tylko części zakresu, aplikacja zgłasza problem i nie pokazuje niepełnego dopasowania jako kompletnego (§5.2).

## Weryfikacja i powrót do tematu
Testy etapu E: zaznaczenie w każdym z przypadków jeden do jednego, jeden do wielu, wiele do jednego i brak odpowiednika (Pwt 5,17–20 w NBG, Iz 63,19, Dz 24,7, przekład z samym NT). Import przekładu tworzy mapę i przechodzi kontrolę: żaden werset dwa razy, każdy istnieje, księgi spoza przekładu oznaczone jako niedostępne. Test w etapie E na przekładzie w domenie publicznej i na przekładzie niepełnym (sam NT).
