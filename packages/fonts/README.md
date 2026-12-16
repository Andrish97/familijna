# @verseon/fonts

55 wolnych krojów do treści prezentacji (pieśni, wersety, ogłoszenia). To ten sam zestaw co w edytorze Makietka: bezszeryfowe, wąskie, szeryfowe, odręczne, ozdobne i maszynowe. Interfejs aplikacji używa czcionki systemowej.

- `fonts.json` — rodzina, kategoria, grubości, kursywa, podzbiory znaków, `polish`/`ukrainian`, licencja i źródło z wersją.
- `src/fonts.css` — `@font-face` z `unicode-range`: przeglądarka pobiera tylko potrzebne podzbiory.
- `licenses/` — teksty licencji (SIL OFL 1.1, część Apache 2.0). Rozpowszechniając pliki, dołączamy je bez zmian.
- `scripts/fetch.mjs` — odtwarza całość z paczek `@fontsource` (npm). Zmiana listy krojów: edytuj `FAMILIES` i uruchom skrypt.

Podzbiory: łaciński, łaciński rozszerzony (polski) i cyrylica (ukraiński, gdzie krój ją ma). Grubości 400 i 700, kursywa, gdy istnieje. Comic Neue nie ma polskich znaków. Brak cyrylicy w części krojów oznacza, że tekst ukraiński wyświetli się krojem zastępczym.
