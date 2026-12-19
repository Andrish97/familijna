# Plan produktu i odbioru

Źródło: specyfikacja 1.6 z 15 grudnia 2026 r. (`docs/specyfikacja-oprogramowania-prezentacyjnego-v1.6.md`), etapy z §27.5, próby z §26, kryteria z §28.1. Numery § odnoszą się do tej wersji. Nowsze przyjęte decyzje ([rejestr](decyzje/README.md)) zmieniają tylko wskazane ustalenia. Bieżące wyniki są w [przekazaniu](STAN.md), dowody w [dzienniku](DZIENNIK.md).

Zasady przekrojowe (obowiązują w każdym etapie):
- **Local-first, offline, chmura opcjonalna** (§1.1). Desktop działa bez konta i internetu.
- **Podgląd a emisja:** zaznaczenie przygotowuje, Enter publikuje (§3.1–3.2, §13).
- **Jeden model danych i renderer HTML** (§1.1, §20.1). Tryby: Biblia, Pieśni, Ogłoszenia, Multimedia. Plan to lista materiałów, nie piąty tryb.
- **Wygląd jak cała aplikacja** (`shared-styles`, `shared-ui`, [ADR-009](decyzje/009-wyglad.md)). Z cudzych modułów bierzemy model i mechanizmy, nie wygląd.
- **Każdy etap dzielimy na małe zadania** z kartą (§27.4–27.5), testami i wpisem w dzienniku.
- **Dane w testach syntetyczne** do etapu D. Od etapu E przypadki §28.1.
- **Każda funkcja testowana jak na żywym systemie** (polecenie właściciela 2026-12-19, wzorzec Familijnej: `tests/e2e` z rewizji eeb2337f, workflow `e2e-tests.yml`, `tests/README.md`). Wszystko, co dotyczy aplikacji web, desktopu i panelu admina, ma test e2e w Playwright na prawdziwym, wdrożonym systemie (staging, a po wydaniu także produkcja), nie tylko na atrapach: prawdziwe konta testowe wypożyczane na wyłączność przebiegu (adresy `ci+…@test.verseon.app`, sprzątane), CAPTCHA omijana tylko jednorazowym podpisanym tokenem testu (wzorzec `E2E_BYPASS_SECRET`, bez wpływu na zwykłych użytkowników), prawdziwa poczta sprawdzana w skrzynce odbiorczej (Mailpit na stagingu, na produkcji adres odbierany przez Email Routing i `/inbound`), dane testów ukryte w panelu (wykluczenia). Każda operacja serwera (`prepare`, wdrożenie, `migrate`) kończy się kontrolą z zewnątrz, a błąd zatrzymuje workflow. Aplikacja desktopowa ma pełne testy automatyczne, bez ręcznych kroków (polecenie właściciela 2026-12-19): w CI na czystych maszynach Windows, macOS i Linux instalator z workflow „instalatory testowe” jest instalowany jak u użytkownika (Windows: NSIS w trybie cichym, macOS: DMG skopiowany do Aplikacji, Linux: deb i AppImage), zainstalowana aplikacja jest uruchamiana i sterowana przez Playwright (Electron) na żywym stagingu: start, logowanie w małym oknie z prawdziwym widżetem, każda funkcja interfejsu i lokalnej bazy, okna, serwer LAN z drugim procesem jako urządzeniem w sieci, aktualizacja z poprzedniej wersji i odinstalowanie. Przebieg uruchamia się sam przy każdym kandydacie do stagingu i produkcji oraz przed każdym wydaniem; błąd blokuje wdrożenie i wydanie. Aplikacja web i PWA tak samo: zainstalowana z przeglądarki na komputerze i tablecie, strona „Podłącz” i pilot na telefonie. Testy zawsze wyglądają tak, jakby robił to użytkownik (polecenie właściciela 2026-12-19): klikają, piszą i przeciągają w interfejsie (role, etykiety i widoczny tekst, nie wewnętrzne wywołania API ani stan wstawiany do bazy), czekają na to, co widać na ekranie, i sprawdzają wynik oczami użytkownika (tekst, okno, plik, mail w skrzynce). Układamy je według scenariuszy użycia ze specyfikacji (np. przygotowanie nabożeństwa: plan, pieśń, werset, ogłoszenie, emisja na ekran i pilot; rejestracja, logowanie, reset hasła, kontakt; praca w panelu admina), a do każdego scenariusza dodajemy nietypowe zachowania: podwójne kliknięcia, przerwanie w połowie, Wstecz i odświeżenie, zamknięcie okna, utrata sieci i powrót, dwie karty albo dwa urządzenia naraz, za długie i dziwne dane, złe hasło i kod, wygasła sesja, wąskie okno, inny język, wyłączony serwer albo dostawca. Katalog scenariuszy prowadzimy w `tests/scenariusze.md` (scenariusz, kroki, nietypowe przypadki, plik testu). Funkcja bez takiego testu nie jest „zrobiona”. Atrapy zostają tylko jako szybkie testy w CI obok testów na żywym systemie.

## Przegląd

| Etap | Zakres (§27.5) | Rozdziały | Stan |
|---|---|---|---|
| [0](etapy/00-przejscie.md) | Nazwa, domena, poczta, repozytoria | §§1.2, 27.1 | zamknięty z ograniczeniami |
| [A](etapy/A-audyty.md) | Audyty A1–A5 i prototypy | §§26, 27.2, 20.3–20.4 | zamknięty z ograniczeniami (sprzęt odłożony do D i I) |
| [B](etapy/01-baza.md) | Infrastruktura, kopia, prod/staging, rebrand | §§24, 25, 27.3 | wykonany poza VO-008 i zaległościami VO-022 |
| C | Fundament | §§16, 20–23 | następny |
| D | Runtime i widoki | §§3, 10–13 | planowany |
| E | Biblia | §§4, 5, 19.3 | planowany |
| F | Śpiewniki | §§4, 6, 19.3 | planowany |
| G | Ogłoszenia i multimedia | §§7, 8, 15 | planowany |
| H | Plany i ergonomia | §§3, 9, 18 | planowany |
| I | LAN, Global, OBS, piloty | §§12.3–12.5, 14, 15 | planowany |
| J | Konta, synchronizacja, licencje | §§2.1, 17, 19, 22 | planowany |
| K | Stabilizacja i wydanie | §§23–25, 28 | planowany |

## C · Fundament (§§16, 20–23)

Cel: desktop offline uruchamia się bez konta, web działa niezależnie (§27.5).

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Lokalna baza SQLite z wersjonowanymi migracjami i transakcjami w procesie głównym | §16.1, §20.2, §23.5 | migracja w przód na pustej i istniejącej bazie, test w CI |
| Katalog danych `ApplicationData` (database, assets/media, view-assets, protected, cache, temp, backups), import pliku z ID, sumą i sprzątaniem | §16.1 | plik w zarządzanym magazynie, brak zależności od ścieżki źródłowej |
| Kontrakty wspólne i główne encje (`packages/core` → `shared-contracts`): zasoby, Biblia, pieśni, ogłoszenia, multimedia, plany, widoki, wyjścia | §21.1–21.2 | typy i walidacja schematu, testy jednostkowe |
| Repozytoria danych z tym samym kontraktem dla SQLite i PostgreSQL | §20.1 | test kontraktu na obu |
| Local API i Local WebSocket w desktopie (localhost), wersjonowane komendy, autoryzacja, rewizja i idempotencja | §20.1, §21.3, §22 | test integracyjny IPC i API, odmowa bez autoryzacji, brak path traversal |
| Powłoka okna według [ADR-009](decyzje/009-wyglad.md): górny pasek z trybami zamiast systemowego paska, moduły z §2.3, menu systemowe macOS | §2.3, §3.1 | zrzuty na 3 systemach, przeciąganie okna, skróty |
| Ustawienia aplikacji (wygląd, język, skróty, retencja), kopie lokalne własnych danych | §18.2, §23.5 | zapis i odczyt po restarcie |
| Web/PWA niezależny od desktopu (manifest, cache, ta sama aplikacja) | §2.1–2.2, §20.2 | web działa bez desktopu, desktop bez sieci |

**Próba odbiorowa:** czysta instalacja desktopowa bez internetu i konta otwiera zapisany projekt po restarcie. Web działa niezależnie.

## D · Runtime i widoki (§§3, 10–13)

Cel: działający pokaz danych testowych na wielu ekranach (§27.5).

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Presentation Runtime: wyjścia, `livePayload`/`previewPayload`, rewizje, follow/independent/frozen, visible/blank/hidden | §13, §3.3 | testy stanu, snapshot po reconnect |
| Screen Manager: wykrycie wszystkich ekranów, przypisanie, pełny ekran bez ramki, hotplug, zapamiętanie | §12.2 | pomiar A5 na sprzęcie (odłożony z etapu A), Wayland i macOS osobno |
| Model widoku: ViewDefinition, ViewProfile, 10 warstw warunkowych + wspólna, sprzężenia pól | §10.1, §11.2, §12.1 | brak warstwy nie włącza innego wariantu (§10.2) |
| Renderer HTML z dopasowaniem tekstu min–max i ostrzeżeniem o przepełnieniu przy karcie | §11.4, §10.3 | ten sam wynik w podglądzie i na wyjściu |
| Menedżer widoków i edytor graficzny (model z wtyczki VisioBible, A3), pola semantyczne | §11.1, §11.3 | edycja nie zrywa powiązań pól |
| Prawy panel kart wyjść: Następnie i Teraz, stan i sterowanie | §3.1, §3.3 | zmiana podglądu nie zmienia emisji |
| Rozdzielczości i skalowanie, blok multimediów (contain/cover/fill) | §10.3–10.4 | widok 4K i transparentny |

**Próby z §26 do tego etapu:** Electron na sprzęcie z kilkoma monitorami (Tauri odrzucony, [ADR-008](decyzje/008-desktop-electron.md)), Fabric/renderer i pola (10+1 warstw, sprzęganie, sloty, min/max, proporcje).
**Odbiór (§28.1):** widok 4K i transparentny OBS, wspólna + do 10 warunkowych, jedna aktywna; pole sprzężone zachowuje właściwości, rozpięcie pozwala zmieniać osobno; dwa wyjścia z różną treścią.

## E · Biblia (§§4, 5, 19.3)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Bible Engine: wydania, struktura, wyszukiwanie pełnotekstowe, szybkie referencje („J 3 16”) | §5.1, §3.2 | duża biblioteka, szybkie wyszukiwanie |
| Verse Mapping: wzorzec `org`, mapa na przekład, relacje 1:1, split, merge, approximate, unresolved, statusy, ręczna korekta | §5.3, [ADR-012](decyzje/012-wzorzec-numeracji.md) | mapy z `bible-plans` (A4), zaznaczenie rozszerzane do pełnych odpowiedników |
| Zestaw sprzężony do 4 przekładów, sterowanie dowolnym członkiem, kompaktowanie slotów, piąty samodzielny | §5.2, §10.1 | A,B,C,D bez C daje [A,B,D] i Biblia 3 |
| Import BibleQuote, MySword i format własny: pipeline z podglądem, walidacją, mapowaniem i raportem | §5.4, §19.3 | rzeczywiste pliki, transakcja cofana przy błędzie |
| Widok roboczy Biblii: zakładki przekładów, księgi, rozdziały, wersety, Shift+strzałki dla zakresu | §5.1, §3.2 | sterowanie klawiaturą z §3.2 |

**Próba z §26:** import i mapowanie Biblii (BibleQuote, MySword, przypadki 1:1, split, merge, approximate, unresolved, piąty samodzielny).
**Odbiór (§28.1):** 50 przekładów, zestaw czterech, sterowanie dowolnym członkiem, brak przekładu 3 kompaktuje 1,2,4, piąty spoza zestawu daje jeden, konfiguracje 2/4 układają pola różnie w dwóch widokach.

## F · Śpiewniki (§§4, 6, 19.3)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Song Engine: śpiewnik jako obiekt, pieśń w jednym śpiewniku, numer niezależny od sortowania | §6.1 | brak relacji wiele-do-wielu |
| Wersje językowe w pieśni (do 4), stała kolejność, kompaktowanie przy braku tłumaczenia części | §6.2 | brak tłumaczenia nie przesuwa części |
| Lista części jako kolejność prezentacji, powtórzenia jako pozycje, pola poprzedniej i następnej części | §6.3 | refren skopiowany na właściwą pozycję |
| Widok roboczy z edycją w miejscu, draft bez wpływu na emisję | §6.4 | edycja własnej pieśni, autorska bez edycji |
| Import OpenSong i VisioBible (parser z `os-to-vb`, A4), format własny, eksport własnych | §6.6, §19.3 | rozwinięcie sekwencji OpenSong, raport niejednoznaczności |
| Akordy z kotwicami, transpozycja tylko gdy są (opcjonalnie) | §6.5 | test importu, edycji i transpozycji |

**Próba z §26:** import śpiewników (OS to VB, realne pliki, numeracja, wersje, brak tłumaczenia).
**Odbiór (§28.1):** pieśń z trzema językami, jedna część ma dwa; poprzedni i następny tekst poprawny; numer niezależny od sortowania; zasób autora bez edycji, eksportu i kopii.

## G · Ogłoszenia i multimedia (§§7, 8, 15)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Ogłoszenia: lista i edytor rich text (TipTap/ProseMirror lub Lexical po audycie), proporcje rozmiarów, `Announcement.Content` | §7 | JSON zwalidowany, bez wykonywalnego HTML |
| Multimedia: drzewo Lokalne/Chmura (jeden poziom folderów), lista z metadanymi, import przez program | §8.1, §16.1 | plik z ID i sumą, ostrzeżenie przy usunięciu używanego |
| Media Engine i adaptery: obraz, HTML5 audio/wideo, PDF.js, PowerPoint (Windows COM), Impress (UNO), Keynote (macOS) | §8.2–8.3 | następny efekt, nie tylko slajd; brak silnika daje jasny komunikat |
| Przechwycenie wyłącznie okna pokazu do bloku multimediów | §8.3, §22 | bez przejęcia fokusu operatora |
| Audio: urządzenie, głośność, wyciszenie, brak dublowania | §15.4, §10.4 | jedno fizyczne wyjście dźwięku |

**Próby z §26:** PowerPoint (Windows, macOS), Impress, Keynote; blok multimediów i OBS; pliki i audio (Range, kodeki, dryft). Wymagają sprzętu i zainstalowanych programów.
**Odbiór (§28.1):** PDF, wideo, audio i animowany pokaz bez konwersji źródła, gość przez pilot klika następną stronę, brak silnika daje jawny komunikat.

## H · Plany i ergonomia (§§3, 9, 18)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Plany: tworzenie, kopiowanie, kategorie, szablony, pozycje jako typed union z trwałymi ID | §9 | brak zasobu daje ostrzeżenie, nie pusty pokaz |
| Lewy panel planów, zwijany, z regulacją szerokości | §3.1 | praca z planem i bez |
| Pełny rejestr skrótów, Ctrl/Cmd+strzałki, dwuklik pozycji planu (decyzja UX) | §3.2, §28.2 | skróty nie przechwytują pisania |
| Historia lokalna wyświetleń z retencją (domyślnie 30 dni) | §18.1 | czyszczenie ręczne i automatyczne |
| Pomoc ze zrzutami generowanymi automatycznie | §18.2, §25.3 | mapa scen i zrzutów |

**Odbiór (§28.1):** strzałki prawo i lewo zmieniają sekcję, góra i dół tylko podgląd, Enter publikuje; Shift tylko w Biblii; zamrożony lub wyczerniony widok nie reaguje, ponowne sprzężenie pokazuje obecny payload.

## I · LAN, Global, OBS, piloty (§§12.3–12.5, 14, 15)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Serwer LAN w desktopie: odbiornik i pilot, adres, kod, QR, autoryzacja | §12.3, §14.1 | działa offline, secure context sprawdzony |
| Global: kod lub link, sygnalizacja przez Supabase, P2P-first z coturn (krótkie poświadczenia, limity) | §12.4, §15.1–15.3, §24.2 | film lokalny bez uploadu, relay gdy trzeba |
| Widoki transmisyjne OBS: Browser Source URL, przezroczystość, odzyskanie stanu | §12.5 | tekst PL na projektorze i EN w belce OBS |
| Moduł Piloty: definicje, trzy poziomy uprawnień, rotacja i odcięcie | §14, §14.2 | odebranie uprawnienia kończy dostęp |
| Odporność połączeń (wzorce z archiwum: reconnect, backoff) | §13, §20.4 | wznowienie po zerwaniu sieci |

**Próby z §26:** P2P/TURN (dwa routery, CGNAT, blokada UDP, TURN/TLS), wydajność przesyłania (15/30/50 nadawców), LAN offline. Odłożone z A5.
**Odbiór (§28.1):** Global wyświetla lokalny film bez trwałego uploadu, zanik internetu nie zatrzymuje kabla i LAN, podglądy nie mnożą strumieni.

## J · Konta, synchronizacja, licencje (§§2.1, 17, 19, 22)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Konta (zrobione w B, VO-022), powiązanie desktopu z kontem bez wysyłania biblioteki | §17.1 | logowanie późniejsze nie wysyła danych |
| Centrum synchronizacji: kategorie, stany, kolejka, wznawianie dużych plików, limit 5 GB binariów | §17.2, §16.3 | sync nie blokuje runtime |
| Konflikty trzech stanów i trzy rozstrzygnięcia (lokalna, chmurowa, obie) | §17.3 | bez last-write-wins |
| Zależności planów i widoków od niesynchronizowanych plików | §17.4 | brakująca zależność widoczna |
| Katalog autora, entitlement, ochrona techniczna, atrybucje | §4.2, §19 | ograniczenie eksportu i edycji potwierdzone w backendzie |
| Panel admina: skrzynka i ustawienia maili (zaległość VO-022), monitoring | §24.4, §20.4 | odpowiedzi wysyłane od razu |

**Próby z §26:** sync i Storage, zasoby autora.
**Odbiór (§28.1):** web i desktop po wyłączeniu sync rozwijają się osobno, włączenie wyrównuje i oferuje trzy możliwości konfliktu; chronione dane nie wyciekają przez podgląd, backup i logi.

## K · Stabilizacja i wydanie (§§23–25, 28)

| Zadanie | Specyfikacja | Odbiór |
|---|---|---|
| Kanał aktualizacji desktopu z podpisanym manifestem (klucze są, VO-014) | §25.2 | aktualizacja z autoryzowanego źródła, powrót |
| Instalatory na 3 systemach, MSIX (opcja), strona pobrań z sumami | §25.1–25.2 | czysta instalacja na każdej platformie |
| Testy obciążeniowe, monitoring, minimalne wymagania sprzętowe po pomiarach | §23, §24, §26 | progi z pomiarów |
| Komplet pomocy i zrzutów, polityki | §18.2, §25.3 | pomoc aktualna z wersją |
| Prywatna próba całego nabożeństwa | §28.1 | gotowa wersja stable |

**Odbiór (§28.1):** osobny staging na żądanie, Playwright i zrzuty, wydanie po zatwierdzeniu, aktualizacja bez przerywania nabożeństwa, odzyskanie kopii, panel monitoruje szczyt połączeń.

## Kwestie otwarte (§28.2)

Rozstrzygamy je w etapie, którego dotyczą, decyzją ADR: zakres OS i wymagania sprzętowe (D, K), kontrakt algorytmu mapowania (E), formaty importu i akordy (F), skróty i dwuklik planu (H), pola dodatkowe i puste warstwy (D), kody Global i presety pilota (I), limity serwera (I, K), licencje zasobów (J), format danych i migracje (C), interfejs tabletu (po K).
