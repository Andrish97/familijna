# ADR-006 · Domena i nazwy techniczne VerseOn

Przyjęta przez właściciela 2026-12-16. Zastępuje [ADR-001](001-tozsamosc.md). Właściciel potwierdził pisownię zakupionej domeny po sprawdzeniu strefy w Cloudflare.

**Decyzja.** Marka to **VerseOn**, domena to **verseon.app**, a identyfikator techniczny to `verseon`. Docelowe nazwy repozytoriów to `verseon` i `verseon-server`. Korekta usuwa ryzyko kierowania użytkowników i poczty do innej domeny.

**Zakres.** W produkcji używamy verseon.app, www.verseon.app, api.verseon.app i admin.verseon.app. Prywatne testy pod test.verseon.app, api-test.verseon.app i admin-test.verseon.app działają wyłącznie na czas pracy.

**Kontrola.** W VO-003 i VO-005 sprawdzamy konfigurację, adresy logowania, powrotu i nadawcy oraz artefakty przed wydaniem. Uporządkowanie infrastruktury nadal wyprzedza rozwój funkcji. Zachowujemy historyczne dowody, zastosowane migracje i działające integracje. Zmiany nazw zasobów wymagają kontroli zależności i planu cofnięcia.
