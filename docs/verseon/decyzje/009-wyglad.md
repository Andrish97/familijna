# ADR-009 · Wygląd aplikacji: znak, ikona, gęstość, powłoka

Decyzja właściciela z 16 grudnia 2026 r. Dotyczy VO-020. Uzupełnia [ADR-008](008-desktop-electron.md).

## Problem i ograniczenia
Style i komponenty przeszły z poprzedniego projektu, który był grą na telefon i telewizor: duże kontrolki, szerokie marginesy, znak wersalikami. VerseOn to aplikacja robocza, w której trzeba zmieścić dużo naraz. Natywny pasek tytułu macOS nie pasuje do wyglądu aplikacji. Wejście do modułów (biblioteka, ustawienia, edytor widoków) nie jest jeszcze zaprojektowane.

## Opcje i podstawa wyboru
Właściciel ocenił zrzuty galerii komponentów i szkice ikony. Wybrał wariant F ikony i znak słowny z zapisem z nazwy. Zlecił mniejsze elementy, mniejsze marginesy i treść bliżej krawędzi.

## Decyzja i skutki
- **Znak:** „VerseOn” z wielkim V i O, bez wersalików. „Verse” grubsze, „On” cieńsze. Komponent `Brand` w `@verseon/shared-ui`.
- **Ikona:** otwarta książka z ekranem na rozkładówce (ekran jak ikona `display`), złoto na granacie, bez poświaty. Źródło: `packages/shared-styles/brand/app-icon.svg`. PNG dla web i desktopu robi `node packages/shared-styles/brand/app-icons.mjs`.
- **Gęstość:** `packages/shared-styles/src/density.css` zmniejsza kontrolki, promienie i marginesy dla myszy i gładzika: jedna wysokość kontrolek `--ctl-h` (28 px), jeden odstęp między blokami `--gap` (10 px, tyle samo co wcięcie karty i strony), w polu formularza 4 px. Promienie mniejsze wszędzie. Na dotyku zostają większe pola z bazy.
- **Wypustki:** `TabsCard` składa `.tabs-card > .tabs-strip + .card` jak w archiwum: aktywna wypustka łączy się z kartą wklęsłymi kącikami, a przy skrajnej pozycji karta ma prosty róg.
- **Arkusz od dołu:** tytuł i przyciski w górnym pasku (w jednym wierszu, gdy się mieszczą), tło nagłówka w kolorze okna, treść przewija się pod paskiem.
- **Oznaczenia:** `.badge` i `.tag` wyśrodkowane w pionie przez `text-box`, niezależnie od kroju systemowego.
- **Ikony z animacją:** 7 ikon z ruchomymi częściami z archiwum (menu, rozwijanie, hasło, zapis, kopiuj, powiel, kawa). `Icon animated`; stan daje rodzic: `aria-expanded`, `aria-pressed`, `aria-busy`, `data-icon-state="saved"`. Para nad kawą rusza się tylko w widocznym obszarze i bez `prefers-reduced-motion`.
- **Okno desktopu:** najmniejszy rozmiar 980 × 580, tak samo jak próg kontroli okna (`WindowGuard`).

## Do rozstrzygnięcia: powłoka aplikacji
Propozycja do akceptacji przed etapem C:

- **Bez górnego paska w aplikacji roboczej.** W Electron ukryć natywny pasek tytułu. Na macOS `titleBarStyle: 'hiddenInset'`: przyciski okna zostają w rogu naszego okna. Na Windows i Linuksie `titleBarOverlay`: systemowe przyciski w kolorach aplikacji. Pasek górny zostaje tylko na stronach web (logowanie, konto).
- **Wejście do modułów z bocznej szyny ikon** (plan, Biblia, pieśni, biblioteka, edytor widoków, ustawienia), z podpowiedzią i skrótem klawiszowym. Szyna jest też miejscem przeciągania okna.
- **Skala:** elementy mniejsze niż w galerii web, docelowe wymiary ustalamy na makiecie głównego ekranu operatora.

## Układ ekranu operatora (polecenie właściciela 2026-12-17)
Zastępuje propozycję bocznej szyny ikon jako głównego wejścia do modułów.

- **Lewa kolumna: plan.** Przy węższym oknie plan chowa się pod przycisk i otwiera nad treścią.
- **Środek: przełącznik poczwórny i 4 widoki robocze.** Jeden przełącznik z czterema pozycjami zmienia widok w środku. Które 4 widoki: do potwierdzenia przez właściciela (propozycja: Biblia, Pieśni, Ogłoszenia, Multimedia, §§5–8).
- **Prawa kolumna: widoki wyświetlania, po dwa na każde wyjście.** Górny pokazuje to, co jest teraz na wyjściu (emisja). Dolny pokazuje to, co się wyświetli po następnym kroku (podgląd). Zmiana podglądu nie zmienia emisji (kryterium etapu D).
- **Pozostałe moduły** (np. biblioteka, ustawienia, menedżer widoków) są schowane pod przyciskami i otwierają się na całe okno.
- **Edytor widoku** jest częścią menedżera widoków, a nie osobnym modułem.
- **Widoki wyświetlania to nie to samo co menedżer widoków.** Widoki wyświetlania (prawa kolumna) pokazują bieżącą emisję na wyjściach. Menedżer widoków to miejsce, w którym tworzy się i edytuje układy (szablony) widoków.

Do potwierdzenia: pasek tytułu okna (bez paska albo systemowy) i lista 4 widoków w środku.

## Pasek systemu (macOS, Windows)
- **macOS:** pasek menu u góry ekranu (z jabłkiem) jest zawsze i należy do systemu, nie do okna. Według wytycznych Apple aplikacja daje w nim menu: VerseOn (O programie, Ustawienia ⌘,, Ukryj, Zakończ ⌘Q), Edycja (wytnij, kopiuj, wklej; bez niej nie działają skróty w polach), Widok, Okno, Pomoc. Tam dokładamy wejścia do modułów ze skrótami ⌘1…⌘6. Pasek tytułu okna można schować, a przyciski okna zostają w rogu.
- **Windows i Linux:** nie ma wspólnego paska menu. Każde okno ma pasek tytułu z przyciskami zminimalizuj, maksymalizuj, zamknij. Wytyczne Microsoft pozwalają na własny pasek, jeśli przyciski zostają systemowe (z układami przyciągania), jest miejsce do przeciągania i widać nazwę. Electron daje to przez `titleBarOverlay`. Menu w oknie jest opcjonalne.
- **Okna wyjść (prezentacja):** bez paska, na pełnym ekranie.
- Menu systemowe i pasek okna robimy w etapie C razem z powłoką.

## Weryfikacja i powrót do tematu
Galeria `#/ui` i testy `tests/e2e/ui.spec.ts`. Zrzuty galerii na komputerze i telefonie. Wracamy do gęstości, jeśli makieta ekranu operatora pokaże, że elementy są za małe albo za duże.
