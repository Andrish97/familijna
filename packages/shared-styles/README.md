# @verseon/shared-styles

System stylów przejęty z poprzedniego projektu właściciela i dostosowywany do VerseOn.

- `src/tokens.css` — jedyne miejsce wartości kolorów, warstw, promieni i czasów.
- `src/base.css` — kolejność warstw `@layer reset, base, components, utilities, page, states`, reset i typografia.
- `src/components.css` — przyciski, pola, okna, menu, pasek górny, komunikaty, suwaki, przełączniki.
- `src/layout.css` — szkielet strony z listą i paski akcji.
- `src/utilities.css` — klasy pomocnicze.
- `icons/<kategoria>/<nazwa>.svg` — ikony 24×24 rysowane `currentColor`. Spis w `icons.json`.

Arkusz aplikacji umieszczaj w `@layer page`. Nie nadpisuj tokenów na `:root`. Pozostałości specyficzne dla dawnego produktu usuwamy przy pierwszym użyciu danego komponentu.
