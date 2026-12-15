# ADR-003 · Izolacja produkcji i testów

**Źródło** — wymagania specyfikacji 1.6, §§24–25. Szczegóły fizycznego rozmieszczenia pozostają otwarte.

**Decyzja.** Produkcja działa stale po uruchomieniu. Prywatne środowisko testowe uruchamia się na czas prac i zatrzymuje po ich zakończeniu. Każde ma własne dane, konta, klucze, magazyny, kanały komunikacji i aktualizacji.

**Dlaczego.** Sam drugi adres strony nie zapobiega zapisowi danych testowych do produkcji. Logowanie do środowiska nie zatrzymuje jego procesów po zakończeniu sesji.

**Skutki.** Osobne ustawienia dla klienta, zaplecza i automatów. Dane syntetyczne. Brak automatycznego przełączenia na produkcję przy awarii testów. Współdzielenie sprzętu wymaga pomiaru obciążenia i limitów.

**Kontrola.** VO-004 i etap B w [planie](../PLAN.md). W symulacji niedostępnego backendu testowego klient ma przerwać operację. Sprawdzić docelowy host, brak zmian w produkcji i zatrzymanie zasobów również po anulowaniu zadania.
