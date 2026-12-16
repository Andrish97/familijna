# ADR-005 · Wydanie podstawy VerseOn

Przyjęta przez właściciela 2026-12-16. Uzupełnia ADR-003 i ADR-004.

Pierwsze wydanie zawiera wyłącznie dwa niezależne, puste dokumenty HTML. Budowanie całej dawnej aplikacji grozi publikacją nieaktualnych funkcji. Wyznaczamy osobne wejścia dla strony i panelu. Dotychczasowy kod zachowujemy do selektywnego wykorzystania.

Przygotowanie kont, poczty i izolacji przesuwamy do etapu 0. Nie rozpoczynamy prac nad edytorem. Testy są prywatne, uruchamiane na czas pracy i zatrzymywane po zakończeniu oraz po bezczynności. Dopiero po akceptacji właściciela na produkcję może trafić ta sama sprawdzona wersja. Powrót wymaga poprzedniej wersji i konfiguracji właściwego środowiska.

Odbiór VO-004 wymaga kontroli zawartości obu paczek, prób odmowy dostępu, odrębności danych, zatrzymania i powrotu. Samo przygotowanie plików nie spełnia tych kryteriów.
