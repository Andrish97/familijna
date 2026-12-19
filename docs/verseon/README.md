# VerseOn · dokumentacja projektu

**VerseOn** · `verseon.app` · identyfikator `verseon` · [ADR-006](decyzje/006-domena.md)

VerseOn służy do przygotowania i prowadzenia prezentacji podczas nabożeństw. Operator ma móc pracować lokalnie bez konta i internetu. Usługi sieciowe mają rozszerzać tę pracę o współdzielenie i synchronizację.

**Zacznij od [stanu projektu](STAN.md).** Tam znajdziesz aktualne zadanie, ostatni potwierdzony wynik i warunki przejścia dalej.

| Pytanie | Gdzie szukać |
|---|---|
| Co robimy teraz i czego jeszcze nie potwierdziliśmy? | [Przekazanie](STAN.md) |
| Który etap od czego zależy i po czym poznamy, że działa? | [Plan i kryteria odbioru](PLAN.md) |
| Jak przeprowadzić pierwsze przejście? | [Etap 0](etapy/00-przejscie.md) |
| Jak przygotować środowisko do dalszego programowania? | [Baza pracy](etapy/01-baza.md) |
| Co wynika z audytów i prototypów? | [Etap A](etapy/A-audyty.md) |
| Jak budować, testować i wydawać? | [Silniki pracy](silniki.md) |
| Jak wyglądają i kiedy używać elementów interfejsu? | [Zasady UI](ui.md) |
| Dlaczego przyjęliśmy takie rozwiązanie? | [Rejestr decyzji](decyzje/README.md) |
| Jak utrzymać spójność między zadaniami? | [Zasady pracy](PROCES.md) |
| Co zweryfikowano i kiedy? | [Dziennik](DZIENNIK.md) |
| Co jest do posprzątania i jak? | [Porządki](etapy/porzadki.md) |
| Jak opisać nowy temat? | [Decyzja](szablony/decyzja.md) · [zadanie](szablony/zadanie.md) · [próba](szablony/proba.md) |

## Źródła i granice publikacji

Punktem odniesienia jest specyfikacja produktu 1.6 z 15 grudnia 2026 r. Numery paragrafów w planie odnoszą się do tej wersji. Nowsze zaakceptowane decyzje zmieniają wyłącznie wskazane ustalenia. W razie sprzeczności opisz oba zapisy i pozostaw sporne zadanie otwarte do rozstrzygnięcia przez właściciela.

Ten katalog można czytać publicznie. Prywatne repozytorium serwerowe przechowuje w odpowiadającym mu katalogu dokumentację operacyjną. Łącz wpisy w obu miejscach identyfikatorem zadania. Nie publikuj raportów z kont dostawców, danych użytkowników, sekretów ani pełnych logów. Do publicznego dokumentu wpisuj zwięzły wynik i sposób jego powtórzenia na danych testowych.

## Kontrola przed oddaniem

Z katalogu głównego repozytorium uruchom `python3 docs/verseon/sprawdz.py`. Kontrola sprawdza odnośniki lokalne, obecność decyzji w rejestrze i poprawność ich odwołań. Weryfikacja faktów i wykonanie prób pozostają po stronie autora zmiany.
