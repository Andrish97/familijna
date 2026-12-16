# ADR-001 · Tożsamość i kolejność prac

> Zastąpiona przez [ADR-006](006-domena.md). Obowiązują verseon.app i identyfikator `verseon`. Poniższy zapis jest historyczny.

**Źródło** — właściciel wybrał pisownię marki i domenę oraz nadał zmianom nazw pierwszeństwo. Doprecyzowanie §§ 20, 26 i 27 specyfikacji 1.6.

**Decyzja.** Marka to **VerseOn**, domena to **verson.app**. Dla tej domeny używamy rdzenia technicznego `verson`. Nie wyprowadzamy domeny z małych liter nazwy marki. Przed rozwojem funkcji porządkujemy także techniczne identyfikatory.

**Dlaczego.** Pozostawienie starych nazw usług utrudnia rozpoznanie aktywnego produktu i środowiska. Mechaniczne zastąpienie tekstu może zerwać powiązania między zasobami.

**Skutki.** Zachowujemy połączenia i dopuszczalne klucze. Rozróżniamy tytuł, adres i trwały identyfikator. Zmiany wymagające nowego zasobu wykonujemy z kontrolą powiązań przed usunięciem poprzednika. Historię Git, zastosowane migracje i zewnętrzne nazwy własne klasyfikujemy osobno.

**Kontrola.** VO-003 i VO-005 w [etapie 0](../etapy/00-przejscie.md). Nowe ograniczenie dostawcy zapisujemy jako ryzyko, a trwałą zmianę reguły jako kolejny ADR.
