# @verseon/shared-styles

System stylów przejęty z poprzedniego projektu właściciela i dostosowywany do VerseOn.

- `src/tokens.css` — jedyne miejsce wartości kolorów, warstw, promieni i czasów.
- `src/base.css` — kolejność warstw `@layer reset, base, components, utilities, page, states`, reset i typografia.
- `src/components.css` — przyciski, pola, okna, menu, pasek górny, komunikaty, suwaki, przełączniki.
- `src/layout.css` — szkielet strony z listą i paski akcji.
- `src/utilities.css` — klasy pomocnicze.
- `icons/<kategoria>/<nazwa>.svg` — ikony 24×24 rysowane `currentColor`. Spis w `icons.json`.

Arkusz aplikacji umieszczaj w `@layer page`. Nie nadpisuj tokenów na `:root`. Pozostałości specyficzne dla dawnego produktu usuwamy przy pierwszym użyciu danego komponentu.

## Zasady UI

Pełny opis elementów uniwersalnych: [docs/verseon/ui.md](../../docs/verseon/ui.md). Skrót:

- Wygląd zawsze ze standardowych klas i komponentów `shared-ui`, bez własnych wariantów.
- **Klawiatura ekranowa** ([ADR-014](../../docs/verseon/decyzje/014-strony-i-aplikacja-web.md)): klawiatura zasłania stronę, nie zmienia układu (`interactive-widget=resizes-visual`). Z VirtualKeyboard API aktywne pole przesuwa się płynnie 12 px nad klawiaturę tylko wtedy, gdy byłoby zasłonięte. `--keyboard-h` i `data-keyboard` na `<html>`. Kod w `shared-ui/src/keyboard.ts`.
- **Strefy bezpieczne:** strona ma `viewport-fit=cover`; pasek, stopka, okna i szuflady biorą odstępy z `env(safe-area-inset-*)` (`--page-pad-*`, `--safe-bottom`). Nowy element przy krawędzi ekranu używa tych zmiennych.
- Przełączniki języka i motywu dla niezalogowanych to same ikony, po zalogowaniu są w ustawieniach.
- Logowanie, konto, aplikacja i panel admina tylko na komputerze albo dużym tablecie (`WindowGuard`).
- **Dokumenty** (instrukcja, polityka, regulamin): `DocLayout` z `shared-ui`, style `.doc-*`. Na stronie i w oknie (`Modal size="doc"`) ten sam układ.
- Przycisk paska górnego z ikoną i napisem `.btn-label`: na telefonie zostaje sama ikona, przycisk ma `aria-label`.
