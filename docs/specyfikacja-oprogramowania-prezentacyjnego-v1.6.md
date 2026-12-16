# Oprogramowanie do prezentacji nabożeństw — specyfikacja produktu, architektury i realizacji

**Wersja:** 1.6  
**Data:** 15 grudnia 2026 r.  
**Status:** uzgodniona specyfikacja produktu; architektura kierunkowa; elementy wymagające audytu oznaczono wprost.  
**Nazwa:** niezatwierdzona.  
**Zastępuje:** wersje 1.0–1.5 oraz wcześniejsze, sprzeczne z tym dokumentem ustalenia.

Dokument jest źródłem prawdy o produkcie, a nie opisem funkcji już zaimplementowanych. Należy stosować trzy kategorie ustaleń: **wymaganie** (decyzja produktowa), **propozycja techniczna** (kandydat do implementacji), **audyt/POC** (niepotwierdzona wykonalność lub wymagające pomiarów parametry). Nowe decyzje zapisywać w repozytorium i aktualizować ten dokument; nie rozwiązywać sprzeczności samodzielnie w kodzie.

## Spis treści

- 1–3. Produkt, platformy i główna konsola
- 4–9. Zasoby, Biblia, śpiewniki, ogłoszenia, multimedia, plany
- 10–14. Widoki, pola, urządzenia, runtime, piloty i dostęp
- 15–19. Przesyłanie obrazu, magazyn danych, synchronizacja, historia, licencje
- 20–23. Architektura, repozytorium, modele danych, bezpieczeństwo
- 24–28. Infrastruktura, testy, wydania, realizacja i kryteria akceptacji

---

# CZĘŚĆ I. PRODUKT

## 1. Cel i charakter

Nowoczesny system do przygotowywania i prowadzenia prezentacji podczas nabożeństw, spotkań młodzieżowych, konferencji, prób muzycznych i innych wydarzeń kościelnych. Głównymi odbiorcami są zbory protestanckie; początkowo kilkanaście zborów w Polsce, z możliwością późniejszego rozszerzenia zasięgu. Sposób prowadzenia nabożeństwa nie może być narzucony przez program.

Jedna konsola umożliwia wyszukiwanie i wyświetlanie Biblii w wielu przekładach, prowadzenie pieśni w wielu językach, tworzenie ogłoszeń, odtwarzanie multimediów, planowanie kolejności materiałów oraz projektowanie różnych ekranów i widoków dla transmisji. Nie chodzi o system zarządzania zborem, kalendarz wydarzeń, współpracę zespołową nad dokumentami ani o edytor PowerPointa.

### 1.1. Zasady nadrzędne

- Local-First, Offline-Ready i Cloud-Optional: zwykła prezentacja lokalna niezależna od internetu i awarii chmury.
- Desktop-First, wspólny frontend z Web/PWA; pilot responsywny zamiast osobnej aplikacji mobilnej.
- Cztery tryby pracy z treścią: Biblia, Pieśni, Ogłoszenia, Multimedia. Plan jest listą materiałów, nie piątym trybem treści.
- Jeden model danych i renderer HTML; treść, jej układ, logical output i transport są odrębne.
- Użytkownik może używać wielu widoków równocześnie, z różnymi treściami lub wspólnym sterowaniem.
- Dane tekstowe wysyłać jako dane; pliki jako pliki, jeśli można je odtworzyć u odbiorcy; strumień audio-wideo tylko wtedy, kiedy jest potrzebny.
- Brak edycji i konwersji źródłowych multimediów oraz prezentacji.
- Katalog autora wyłącznie po uzyskaniu odpowiednich praw; jego zasoby nie są edytowalne ani eksportowalne.
- Brak współdzielenia bibliotek, kont i przestrzeni roboczych pomiędzy użytkownikami; udostępnianie ograniczone do widoków i pilotów przez kody/linki.
- Maksymalna automatyzacja obsługi, instalacji, testów, synchronizacji, diagnostyki i publikacji; świadome decyzje operatora o wyświetlaniu, synchronizacji i dostępie pozostają jawne.
- Minimalizacja kosztów: istniejący VPS, Cloudflare i infrastruktura poprzedniego projektu, bez zakupu płatnych podpisów aplikacji i bez rozbudowy usług przed pomiarami.

### 1.2. Relacja z poprzednim projektem i nazwą

Nowy produkt jest niezależny tematycznie i nie przejmuje użytkowników, ich kont, haseł ani materiałów poprzedniego projektu. Autor planuje zakończyć stary projekt i ponownie wykorzystać jego infrastrukturę oraz własny kod. Należy zachować kopię źródeł i audyt potrzebnych komponentów, a nie połączyć dwóch produktów ani automatycznie zmigrować danych klientów. Procedura przejścia: rozdział 27.

Nazwa pozostaje otwarta. Preferowana krótka, nowoczesna (około 4–7 liter), najlepiej dostępna jako domena .app, z subtelnym nawiązaniem biblijnym, greckim lub łacińskim do prezentowania/widzenia. SELah był kandydatem, nie jest przyjętą nazwą; Scriptura w starych materiałach również nie jest ostatecznym brandingiem. Nazwa, domena i konfiguracja poczty są pierwszym logistycznym etapem.

## 2. Platformy i dostęp

### 2.1. Macierz funkcjonalna

| Funkcja | Desktop bez konta | Desktop z kontem | Web/PWA po zalogowaniu |
|---|---|---|---|
| Praca na lokalnej bazie, offline | Tak | Tak | Tylko lokalny cache/ograniczenia przeglądarki; nie pełny desktop |
| Własne zasoby, plany, ogłoszenia, widoki | Tak, lokalnie | Tak | Tak, w przestrzeni chmurowej |
| Katalog autora | Nie (poza wcześniej autoryzowanymi zasobami zgodnie z licencją) | Tak | Tak |
| Systemowe wyjście kablowe | Tak | Tak | Nie |
| Hostowanie LAN | Tak | Tak | Nie |
| Global i globalny pilot | Nie, opcje ukryte z ewentualną sugestią logowania | Tak | Tak |
| Synchronizacja z chmurą | Nie | Wybiórcza, opcjonalna | Współdzielony stan chmurowy tego samego konta; wymiana z desktopem tylko włączonych kategorii |
| Osobne okna/karty widoków | Tak | Tak | Tak, ręcznie zarządzane |
| Lokalny natywny silnik prezentacji | Tak, z odpowiednim programem | Tak | Nie; odbiór obrazu z innego źródła lub obsługiwane formaty webowe |

„Web tylko Global” oznacza, że webowy **panel operatora** nie hostuje lokalnej sieci LAN ani nie zarządza monitorami systemowo. Lokalny odbiorca LAN nadal może użyć swojej zwykłej przeglądarki do wejścia na adres serwera desktopowego. Przeciąganie kart/okien nie jest czwartym transportem.

### 2.2. Desktop, web i urządzenia mobilne

Desktop dla Windows, macOS i Linux, z dostępem do lokalnej bazy, plików, monitorów, urządzeń dźwiękowych i lokalnego serwera. Instalacja nie wymaga konta. Desktop może w późniejszym czasie zostać powiązany z kontem bez automatycznego wysyłania całej biblioteki.

Strona główna ma być prosta: pobranie odpowiedniej aplikacji, wejście do Web/PWA, podłączenie pilota lub widoku kodem oraz konieczne odnośniki do wsparcia, pomocy i polityk. Nie jest portalem społecznościowym. PWA to instalowalna wersja webowa, a nie natywna aplikacja desktopowa.

Telefon nie otrzymuje pełnego panelu operatorskiego ani osobnej aplikacji natywnej. Dostępne są strona główna, pilot i odbiornik widoku. Na dużym tablecie można rozważyć uproszczone sterowanie dotykowe; zakres i ergonomia wymagają testu, priorytet ma klawiatura na komputerze.

### 2.3. Moduły widoczne w aplikacji

- **Wyświetlanie** — domyślny widok roboczy z planami, czterema trybami i kartami wyjść.
- **Zasoby** — tylko Biblie i śpiewniki (instalacja/import/tworzenie własnych/eksport własnych).
- **Widoki** — zarządzanie definicjami widoków, przypisaniami i edytor graficzny.
- **Piloty** — zarządzanie pilotami, zakresem uprawnień, dostępem i kodami.
- **Synchronizacja** — centrum synchronizacji, tylko w kontekście konta.
- **Ustawienia** — ustawienia aplikacji, instalacji, konta, pomocy i aktualizacji.

Multimedia i ogłoszenia mają własne tryby w konsoli, a nie oddzielną centralną bibliotekę w module Zasoby. Historia prezentacji jest lokalna; miejsce w UI: sekcja przy planach/widoku roboczym (detale ergonomii podczas projektowania).

## 3. Główny widok roboczy

### 3.1. Układ

```text
┌───────────────────────────────────────────────────────────────────────────────────┐
│ Nawigacja / ustawienia  | Biblia | Pieśni | Ogłoszenia | Multimedia               │
├──────────────────┬───────────────────────────────────────────┬─────────────────────┤
│ Plany            │ Bieżący tryb: wyszukiwanie, nawigacja,     │ Aktywne wyjścia     │
│ lista / otwarty  │ przygotowanie treści, edycja (jeśli        │ karta każdego widoku│
│ plan             │ dozwolona), kontrolki odtwarzania          │ Następnie | Teraz   │
│ (zwijany)        │                                           │ stan i sterowanie   │
└──────────────────┴───────────────────────────────────────────┴─────────────────────┘
```

Lewy panel planów jest otwierany i zamykany, sugerowana regulacja szerokości. Kliknięcie planu otwiera jego elementy. Plan opcjonalny; materiały można prezentować bez niego. Prawy panel pokazuje karty aktywnych **zwykłych** wyjść, po dwa rzeczywiste podglądy: przygotowany **Następnie** (po lewej) i **Teraz** (po prawej). Widoki OBS są zarządzane oddzielnie w module Widoki; nie zaśmiecają domyślnej listy. Operator ma dostęp do ich statusów i może je kontrolować. Ostrzeżenia o przepełnieniu/niezgodności pojawiają się przy właściwej karcie i polu, a nie na ekranie publicznym.

Zaznaczenie przygotowuje podgląd. Nie zmienia niczego na żywo. Enter zatwierdza przygotowaną treść dla wszystkich sprzężonych, aktywnych wyjść (lub jawnie wybranego celu). Podgląd musi renderować tę samą definicję i dane co wyjście, a nie sztuczną miniaturę. Szczegóły praktyczne: ograniczona liczba klatek podglądów dynamicznych, deduplikacja odtwarzania, brak wielokrotnej emisji audio.

### 3.2. Sterowanie klawiaturą

| Klawisz | Biblia | Pieśni | Pozostałe tryby |
|---|---|---|---|
| ← / → | Przejście pomiędzy przekładami, księgami, rozdziałami, wersetami (sekcjami UI) | Śpiewniki → pieśni → części | Nawigacja między sekcjami, jeśli istnieją |
| ↑ / ↓ | Zmiana zaznaczenia w aktywnej sekcji, tylko podgląd | Zmiana zaznaczenia, tylko podgląd | Wybór materiału / nawigacja adekwatna do trybu |
| Shift + ↑ / ↓ | Zaznaczenie zakresu wersetów w ostatniej kolumnie | Nie tworzy zbiorowego pokazu części | Brak zbiorowego wyświetlania |
| Enter w sekcji pośredniej | Otwórz przekład, księgę lub rozdział | Otwórz śpiewnik lub pieśń | Otwórz folder itd. |
| Enter w sekcji końcowej | Wyświetl wybrany werset/zakres | Wyświetl jedną część | Wyświetl gotowe ogłoszenie lub plik (start zgodnie z typem) |
| Ctrl + ↑/↓ (Win/Linux), Cmd + ↑/↓ (macOS) | Zmień werset i bezpośrednio zatwierdź | Zmień część i bezpośrednio zatwierdź | Szybka nawigacja i natychmiastowe wyświetlenie materiału w stosownym kontekście |
| Spacja | Zależnie od kontekstu | Zależnie od kontekstu | Play/pause w aktywnym odtwarzaczu |

Wielokrotne zaznaczanie do **jednego** payloadu jest dopuszczalne wyłącznie dla Biblii. Pieśń wyświetla jedną część (w maksymalnie czterech wersjach językowych). Nie mieszać kilku materiałów naraz w jednym payloadzie; niezależne wyjścia mogą równocześnie otrzymywać różne materiały.

Szybkie skróty do trybów i wyszukiwania: np. B ustawia fokus w wyszukiwarce Biblii, „J 3 16” rozpoznaje referencję Jana 3:16, Enter wyświetla po potwierdzeniu jednoznacznego wyniku. Pełny rejestr skrótów do ustalenia w dedykowanym zadaniu. Skróty nie mogą przechwytywać normalnego wpisywania tekstu w edytorach. Uwzględnić układ klawiatury, IME, dostępność, skróty OS i konfigurację użytkownika. Dwuklik pozycji planu szybko otwiera właściwy tryb i przygotowuje pozycję; możliwość bezpośredniego wyświetlania dwuklikiem była proponowana i wymaga decyzji UX, nie naruszać zasady podgląd/Enter.

### 3.3. Sterowanie globalne a niezależne wyjścia

Standardowo Enter publikuje aktualną treść do wszystkich podłączonych do globalnego sterowania wyjść. „Global” jako typ transportu (Internet) to inne pojęcie niż wspólne/globalne sterowanie w konsoli.

Operator może:
- rozpiąć wyjście od wspólnego sterowania, nadać mu treść niezależnie;
- **zamrozić** aktualną treść (bez dalszych aktualizacji; dla multimediów jawnie zatrzymać odtwarzanie lub zachować stopklatkę zgodnie z konfiguracją);
- **wyczernić/ukryć** widok (dla przezroczystej transmisji ukrycie zamiast czerni odpowiednio do ustawienia);
- wznowić reakcję na globalne sterowanie — wyjście natychmiast pobiera aktualną globalną treść, nie starą kolejkę;
- sterować ręcznie konkretnym widokiem lub grupą; wyświetlić na wybranym wyjściu myszką;
- na karcie widzieć, które wyjście jest sprzężone, zamrożone, niezależne, wyczernione lub rozłączone.

Rozdzielić stan sprzężenia, widoczności i odtwarzania. Wyciszenie audio i emergency blank wymagają jednoznacznego zachowania (nie emitować niezamierzonego dźwięku); szczegóły w runtime.

---

# CZĘŚĆ II. MODUŁY TREŚCI

## 4. Biblioteka zasobów

Dwa typy: **przekłady Biblii** i **śpiewniki**. Nie umieszczać tu multimediów, widoków ani pilotów. Zasób ma własne ID, typ, metadane, wersję, język, wydanie, źródło, stan dostępności, numer licencji/warunki użycia i historię instalacji/aktualizacji.

### 4.1. Własne zasoby

Import bez konta działa lokalnie. Zakładanie własnych śpiewników, import i eksport odbywają się w Bibliotece zasobów; druk własnych śpiewników również tutaj (funkcja opcjonalna). Własne przekłady Biblii importuje się, następnie są sztywne i nieedytowalne; poprawki do samego tekstu wymagają przygotowania poprawionego pliku i ponownego importu jako kontrolowane wydanie. Mapowanie można skorygować niezależnie od treści. Własne śpiewniki i pieśni są edytowalne w roboczym trybie Pieśni.

### 4.2. Katalog autora

Po zalogowaniu zakładka „Zasoby od autora” z wyszukiwaniem, filtrowaniem, podglądem metadanych i przyciskiem dodania do własnej przestrzeni. Autor publikuje przekłady i śpiewniki dopiero po uzyskaniu praw. Dane katalogu obejmują tytuł, skrót, język, opis, wydawcę, autora/tłumacza, wydanie, datę, wersję, status licencji/dostępności i ewentualne wymagania.

**Nie ma eksportu, importu jako otwartego pliku, tworzenia edytowalnej kopii, udostępniania pakietów lub edycji zasobów autora.** Dodanie/aktywacja oznacza możliwość korzystania wewnątrz aplikacji na ustalonych warunkach; nie „pobieranie bazy do dowolnego użycia”. Nieudostępnianie formatu źródłowego i wymuszenie uprawnień również w warstwie danych. Aktualizacja oficjalna nie może nadpisać własnych zasobów. Możliwość offline, wyświetlania i wykorzystania globalnego zależy od licencji (rozdział 19).

## 5. Biblia

### 5.1. Wydania, wyszukiwanie i nawigacja

- Dowolna liczba zainstalowanych przekładów, np. 50. Ograniczenie do czterech dotyczy zestawu sprzężonego, nie biblioteki.
- Każde wydanie zachowuje własną strukturę ksiąg, rozdziałów, wersetów, oznaczenia, oryginalną numerację oraz metadane.
- Zakładki przekładów przed księgami, księgi w kolumnie lub kafelkach, rozdziały i wersety, możliwość wyszukiwania pełnotekstowego oraz szybkich referencji i zakresów.
- Konkretna selekcja (jeden werset lub blok zaznaczonych wersetów) stanowi dane do prezentacji, a nie automatycznie wygenerowaną listę slajdów. Operator decyduje, czy zmniejszyć zakres przy przepełnieniu.
- Równoległe przekłady w jednym widoku (obok siebie, jeden pod drugim, osobne pola) lub na różnych wyjściach. Liczba kolumn nie jest narzucona.

### 5.2. Zestaw sprzężony — zasada ostateczna

Operator wybiera maksymalnie cztery przekłady oraz ich porządek w zestawie (np. polski, angielski, ukraiński, niemiecki). Pierwszy pozostaje głównym względem kolejności pola, ale **sterowanie dowolnym członkiem tego zestawu** aktualizuje pozostałe poprzez mapowanie. To zastępuje wcześniejszą regułę, że tylko przekład 1 uruchamia sprzężenie. Wybranie przekładu spoza zestawu powoduje wyświetlenie tylko tego przekładu. Zestaw nie musi wtedy być zmieniany.

Każdy przekład posiada trwałe ID; slot w bieżącym zestawie może się zmienić. Warstwa wyświetlania otrzymuje dane w uporządkowanych, zwartych slotach. Jeżeli w danej selekcji brakuje odpowiednika w trzecim z czterech przekładów, wejściowy zestaw 1,2,4 po kompaktowaniu staje się 1,2,3 dla widoku. Nie zmienia to zapisanej kolejności zestawu. Wariant wybieramy na podstawie liczby **faktycznie dostępnych kompletnych zestawów**, przed wyborem pól danego widoku. Brak danych danego przekładu traktować jako o jeden przekład mniej. Jeżeli brak dotyczy części wybranego zakresu, zgłosić problem i nie przedstawiać niepełnego dopasowania jako kompletnego; operator może zmniejszyć zakres, zmapować go poprawnie lub prezentować dostępne przekłady.

Przykład: A,B,C,D → sterowanie B; C nie ma odpowiednika → payload [A,B,D], wariant Biblia 3. Jeżeli sterujemy E spoza A,B,C,D → [E], wariant Biblia 1. Jeśli nie ma żadnych ważnych danych, brak aktywnej warstwy trybu z zachowaniem skonfigurowanym dla pustego widoku. Nie wyświetlać starego tekstu jako nowego.

### 5.3. Mapowanie wersetów

Bible Engine i Verse Mapping są odrębnymi odpowiedzialnościami. Wzorzec: **autorski system planów czytania Biblii**. Audyt jego kodu poprzedza implementację.

- Jawne powiązanie między logiczną referencją/zakresem a lokalnymi wersetami wydania. Nie zakładać równej numeracji.
- Relacje 1:1, 1:wiele, wiele:1, wiele:wiele w razie złożonych podziałów; połączone oraz podzielone wersety; brak/niepewność.
- Powiązania między dowolnymi wybranymi przekładami, w tym odwrotne mapowanie i zachowanie struktury źródłowej; nie powielać wersetów scalonych przy łączeniu zakresów.
- Statusy: exact, split, merged, approximate, unresolved, manually_verified (weryfikację można technicznie przechowywać niezależnie od rodzaju relacji).
- Algorytm może posługiwać się wersją schematu versification, istniejącymi regułami autora i tekstem, ale nie może wymyślać brakujących wersetów.
- Własny import po automatycznym mapowaniu pokazuje wszystkie problematyczne pozycje i pozwala ręcznie wskazać jeden lub kilka odpowiadających fragmentów. Panel diagnostyczny, ręczna korekta, postęp, raport, wersjonowanie mapowań, import/eksport samych mapowań, porównanie rezultatów kolejnych algorytmów.
- Przekłady katalogu autora powinny mieć przygotowane i zweryfikowane mapowania. Własne importy mogą pozostać niedoskonałe; pokazać ostrzeżenia, nie przedstawiać przybliżenia jako zweryfikowanego. Brak mapowania powoduje redukcję liczby dostępnych przekładów zgodnie z 5.2.
- Nie edytować oryginalnego tekstu wydania podczas korekty mapowania.

### 5.4. Import przekładów

Kandydaci: BibleQuote, MySword, własny wersjonowany format oraz dalsze formaty po uzasadnieniu i testach rzeczywistych plików. Eksport do BibleQuote/MySword nie jest wymagany. Własny format wymiany może przechować strukturę przekładu i mapowania, wyłącznie dla własnych danych oraz jeżeli uprawnienia na to pozwalają. Katalog autora bez eksportu. Wspólny pipeline: rozpoznanie, odczyt, podgląd, walidacja, normalizacja metadanych/struktury bez zmiany tekstu, mapowanie, raport i zapis transakcyjny.

## 6. Pieśni i śpiewniki

### 6.1. Śpiewnik

Śpiewnik jest rzeczywistym obiektem, a nie tagiem. Każda pieśń należy do **jednego** śpiewnika. Nie tworzyć relacji wiele-do-wielu ani wspólnej edycji pieśni w kilku śpiewnikach. W razie skopiowania własnej pieśni do innego śpiewnika powstaje niezależna pieśń (możliwość późniejsza, o ile dozwolone). Zasobów autora nie kopiować.

Metadane: tytuł, opis, autor/redaktor/wydawca, edycja, język(i), prawa/licencja, dodatkowe metadane. Numer pieśni jest niezależny od pozycji na liście; możliwość sortowania po numerze, tytule i innych uzasadnionych kluczach. Ręczna zmiana kolejności/numeracji bez automatycznego przepisywania numerów. Walidacja błędnej/zdublowanej numeracji zależnie od przyjętej konwencji importu; nie nadpisywać w ciszy.

Śpiewnik własny: załóż w Zasobach, uzupełnij metadane, edytuj pieśni w module Pieśni. Zaimportowany własny śpiewnik jest edytowalny. Śpiewnik autora: tylko odczyt. Import/eksport/ewentualny druk w Zasobach, nie w konsoli wyświetlania.

### 6.2. Pieśń i kolejność języków

Pieśń ma wspólne ID, numer w śpiewniku, metadane autorów i jedną wspólną, uporządkowaną listę części. Użytkownik wybiera, czy ma wersje językowe, i dodaje je **bezpośrednio w pieśni**, maksymalnie cztery. Każda wersja ma język, własny tytuł, autora/tłumacza, opcjonalne metadane i tekst odpowiednich części.

Kolejność języków pieśni jest trwała i wynika z kolejności dodania/przypisania; można ją zmienić tylko w edytorze pieśni. Nie ma globalnego automatycznego sortowania języków niezależnego od pieśni. Brak tłumaczenia części nie blokuje całej pieśni: zachęcać do uzupełnienia wszystkich języków każdej części, pokazać niekompletność. W chwili prezentowania części puste wersje są usuwane z payloadu, zachowujemy względną kolejność pozostałych (kompaktowanie jak w Biblii). Wariant zależy od liczby danych tej części, nie liczby wersji zadeklarowanych w pieśni.

### 6.3. Części i kolejność prezentacji

Układ wspólnej listy części jest układem **rzeczywistej kolejności prezentacji**. Nie tworzyć dodatkowego zapisu sekwencji typu „V1 C V2 C” na wzór OpenSong. Użytkownik dodaje i przeciąga części; jeśli refren ma się powtórzyć, kopiuje go do miejsca, w którym ma zostać wykonany. Powtórzenie jest pozycją na liście (ewentualne techniczne współdzielenie tekstu kopii wymaga osobnej decyzji; nie zakładać niejawnej wspólnej edycji).

Typy: zwrotka, refren, mostek/bridge, intro, outro, pre-refren, część własna/inny typ. Każda pozycja ma nazwę/typ, numer (np. Zwrotka 1, Refren 2) i teksty poszczególnych języków. Może zawierać różną liczbę wierszy w każdym języku. Nie wymuszać identycznej struktury tekstowej tłumaczeń. Jeśli import ma osobne struktury, na etapie normalizacji jawnie przypisać lub rozdzielić odpowiadające sobie części i zgłosić niezgodności. Nie scalać mechanicznie po numerze.

W czasie prezentacji operator wybiera jedną pozycję listy. Następna/poprzednia porusza się po zapisanej kolejności. Pola kontekstu: **jedna poprzednia i jedna następna** część (nie dwie), aktualna część oraz nazwa z numerem, dla odpowiednich wersji językowych. Brak sąsiedniego tekstu pozostaje brakującym polem, nie zmienia liczby wersji aktualnej części.

Przykład: dwie zwrotki i refren mają PL+EN, trzecia zwrotka tylko PL. Przy trzeciej aplikacja automatycznie wybiera Pieśni 1. Przy następnym refrenie z PL+EN wraca do Pieśni 2.

### 6.4. Widok roboczy i edycja

Trzy sekcje nawigacji: śpiewniki → pieśni → uporządkowana lista części wybranej pieśni. Wyszukiwanie po numerze, tytule i tekście, filtrowanie śpiewnika/języka. Tryb odczytu/prezentowania jest domyślny. Przycisk Edytuj lub wejście w edycję własnej pieśni pozwala w tym samym widoku dodawać, usuwać, kopiować, przeciągać i edytować części oraz wersje językowe, bez oddzielnego rozbudowanego edytora. Edycja metadanych i tytułów w danym języku; zapis/zatwierdzenie lub anulowanie. Edycja draftu nie zmienia treści na żywo bez świadomego zatwierdzenia. Autorowe śpiewniki nigdy nie mają trybu modyfikacji.

### 6.5. Akordy

Opcjonalne; nie wymagać ich każdej pieśni. Jeżeli implementujemy, przypisywać akord do konkretnej pozycji/znaku lub grapheme tekstu (stabilne kotwice i korekta przy zmianie tekstu), a nie mieszać akordów z samym tekstem. Osobne pole tekstu z akordami; można pokazać je na widoku zespołu, a nie dla zboru. Transpozycja dostępna wyłącznie, gdy akordy rzeczywiście istnieją; nie generować akordów na podstawie tekstu. Notacja akordów polska/angielska i inne uzasadnione konwencje jako ustawienie (m.in. rozróżnienie H/B). Test przy imporcie, edycji, transpozycji i eksporcie; sposób interakcji do prototypu.

### 6.6. Import/eksport

Import OpenSong, VisioBible, własnego formatu i innych po audycie plików. Konwertery wzorować na autorskim **OS to VB**. Zachować tytuły, metadane, numerację, języki, części i ich kolejność, akordy tam, gdzie format pozwala; raportować utraty i niejednoznaczność. Przy imporcie sekwencji OpenSong rozwinąć kolejność w listę pozycji z powtórzeniami, nie utrzymywać osobnego DSL w modelu. Eksport własnych śpiewników do natywnego formatu, rozważyć OpenSong i VisioBible oraz PDF/druk. Eksport nie może dotyczyć śpiewników autora.

## 7. Ogłoszenia

Tryb roboczy i edytor w tym samym module. Lewa lista zapisanych ogłoszeń (podręczna biblioteka/historia, nie Zasoby); po prawej edycja lub podgląd wybranego. Dodaj, edytuj, zatwierdź, usuń, ponownie wykorzystaj, dodaj do planu. Zaznaczenie gotowego ogłoszenia daje podgląd; Enter lub przycisk Wyświetl publikuje. W trybie edycji Enter obsługuje dokument, a nie prezentację; jawny zapis/anulowanie.

Edytor tekstu zaawansowany, ale okrojony względem Worda: nagłówki, treść, akapity, pogrubienie, kursywa, podkreślenie, listy, wyrównanie, odstępy; opcjonalne linki jako prezentowany tekst bez niezamierzonej nawigacji na wyjściu. Interfejs wizualnie zgodny ze stylem całej aplikacji, bez konieczności komercyjnego edytora z limitami wywołań. Kandydaci: własny lekki UI nad sprawdzonym silnikiem rich text (np. TipTap/ProseMirror, Lexical po audycie). Fabric.js pozostaje edytorem układu widoków; nie zastępuje automatycznie edytora semantycznego tekstu.

Jedno pole dynamiczne **Announcement.Content** w widoku renderuje cały sformatowany dokument. Nazwa/tytuł listy może być osobną metadaną; opcjonalne pole tytułu dokumentu tylko jeżeli uzasadnione, nie wymuszać dwóch osobnych bloków. Czcionka i domyślny kolor wynikają z widoku. Nie tworzyć dowolnej listy fontów w samym ogłoszeniu. Opcjonalne kolory w treści pozostają decyzją UX (domyślnie przyjmować kolor widoku). Rozmiary tekstu w edytorze są **proporcjami**, np. nagłówek o wielkości 5 i treść 2 zachowują relację 5:2 w widoku. Skalowanie całego dokumentu w zakresie pola nie niszczy proporcji. Jeżeli minimalna wartość się nie mieści — ostrzeżenie przed wyświetleniem. Obrazy w ogłoszeniu były w starszej koncepcji; docelowo tryb jest ogłoszeniem tekstowym, fotografie i wideo są obsługiwane przez Multimedia/widok. Ewentualne osadzanie obrazów rich-text wymaga odrębnej decyzji; nie mieszać modułów bez uzasadnienia.

Zapisane ogłoszenie to zasób edytowalny, oddzielny od historii faktycznej prezentacji. Format rich text to zwalidowana struktura JSON (nie dowolny wykonywalny HTML).

## 8. Multimedia

### 8.1. Zarządzanie materiałami i układ

Multimedia wgrywane przez program, nie przez ręczne kopiowanie do katalogu danych. W lewym drzewie dwa możliwe korzenie:
- **Lokalne**: zarządzany folder aplikacji desktopowej.
- **Chmura**: prywatny bucket i wpisy w bazie, aktywne tylko po zalogowaniu i włączeniu chmurowej obsługi multimediów. Web używa chmurowych materiałów; ewentualne lokalne pliki jednorazowe z przeglądarki wymagają osobnego sprawdzenia, bez obiecywania trwałego lokalnego drzewa.

W korzeniu można stworzyć maksymalnie jeden poziom podfolderów; praktycznie folder w korzeniu, bez folderu wewnątrz folderu. Pliki również mogą być w korzeniu. Środkowa lista pokazuje wybrany folder, metadane (nazwa, data, typ, rozmiar, lokalność i stan synchronizacji), sortowanie, zaznaczenie, dodawanie i usuwanie przez UI. Przenoszenie/kopiowanie między korzeniami jako jawna operacja z informacją o limicie i kopii. Fizyczna struktura folderów nie musi odpowiadać nazwom drzewa, tożsamość pliku zachowana przez ID.

Do planu można dodać konkretny plik albo cały folder. Plan przechowuje źródło (lokalny/chmurowy), ID i odwołanie, nie samą ścieżkę. Folder jest rozwijany w czytelną kolejność zgodną z ustawionym sortowaniem; kolejne pliki przygotowujemy/wyświetlamy osobno. Nie wyświetlamy zbiorczo wielu plików. Rozstrzygnąć podczas implementacji, czy folder w planie ma domyślnie zawartość aktualną, czy snapshot listy plików — zapisać tę regułę w planie, nie zgadywać przy odtwarzaniu.

### 8.2. Obsługa i zachowanie

| Rodzaj | Enter | Kontrola |
|---|---|---|
| Obraz (PNG/JPG/WebP/GIF itd.) | Natychmiast wyświetla | Następny/poprzedni materiał |
| Film | Start odtwarzania | Play/pause/stop, oś czasu, głośność, po zakończeniu zasadą ustawienia |
| Audio | Start audio | Play/pause/stop, przewijanie, głośność |
| PDF | Pierwsza strona lub zapisana pozycja planu | Następna/poprzednia, numer strony |
| Prezentacja slajdowa | Pierwszy slajd lub zapisana pozycja obsługiwana przez silnik | Następny/poprzedni krok animacji/slajd, jeśli silnik pozwala bezpośredni wybór slajdu |

Wyświetlanie, nie edycja, bez konwersji plików do obrazków, PDF, wideo czy nowego formatu dokumentu. Dekodowanie, renderowanie, bufory, miniatury podglądu i kodowanie **strumienia na żywo** nie są zmianą pliku ani eksportem. Nie zapisywać powstałego strumienia jako drugiej kopii filmu.

Zachowanie po zakończeniu filmu/audio do wyboru (np. zatrzymaj na ostatniej klatce, wyczyść/wyczernij, powtórz, przejdź do następnej pozycji jeśli jawnie wybrane). Ustawić zachowanie i pokazać stan. W trybie Multimedia można sterować z panelu i uprawnionego pilota. Głośność i wyciszenie dostępne z panelu/pilota; urządzenie audio przypisane w Widokach.

### 8.3. Silnik i adaptery

Media Engine dostarcza jednolity interfejs możliwości: load, preview, play, pause, stop, seek, next/previous, nextEffect, gotoPage, getState, getCapabilities, release. Niektóre operacje są niewspierane w danym formacie, adapter zgłasza to UI.

| Format | Kandydat/ostateczna zasada |
|---|---|
| Typowe obrazy | HTML img, natywne kodowanie formatów |
| Typowe filmy i dźwięki | HTML5 video/audio; gdy konieczne, zweryfikowany natywny odtwarzacz (libmpv/libVLC lub inny) |
| PDF | PDF.js albo równoważny czytnik stron |
| PPT, PPTX, PPS/PPSX | **Zainstalowany Microsoft PowerPoint**; ewentualnie kompatybilny Impress z jawnie sprawdzonym zakresem |
| ODP i inne zgodne prezentacje | **Zainstalowany OpenOffice lub LibreOffice Impress**, adapter UNO po audycie |
| KEY | **Tylko desktop macOS z zainstalowanym Keynote**, adapter po audycie |

Ostateczna decyzja: akceptujemy konieczność zainstalowania odpowiednich zewnętrznych aplikacji do formatów slajdowych. Nie instalujemy automatycznie pakietów biurowych, nie kupujemy ich usług dla użytkowników. Wykrywamy obecność i możliwości, a w razie braku pokazujemy jasny komunikat przed wydarzeniem. Nie oferujemy po cichu spłaszczenia animacji ani konwersji do zastępczego formatu. Nie obiecujemy uniwersalnej dostępności PPT na Linux/macOS, KEY poza macOS ani bezbłędnej zgodności PPT w Impress. PowerPoint zainstalowany na Windows to główny wariant weryfikacji. Integracje wymagają odrębnych testów Windows/macOS/Linux i zgodności z warunkami licencyjnymi. Kandydaci: Windows COM/Office automation, macOS odpowiednie interfejsy PowerPoint/AppleScript, Impress UNO oraz przechwycenie okna. Istotna funkcja „następny efekt”, nie tylko następny slajd; animacje oryginalne muszą pozostać zachowane w obsługiwanych scenariuszach.

Nie ma edytowania prezentacji wewnątrz naszego programu. Sterujemy rzeczywistym pokazem i przechwytujemy **wyłącznie okno pokazu** w celu kompozycji bloku multimediów. Wymaga POC: utrzymanie fokusu operatora, odtwarzanie podczas pracy w innych oknach, kontrola audio, restart/zakończenie, bezpieczne otwieranie niezaufanych plików (nie uruchamiać makr). Web operator nie uruchamia zainstalowanych programów poprzez zwykłą stronę; może odbierać transmitowany pokaz desktopa, a we własnej niezależnej sesji obsługuje formaty możliwe do odczytu webowo. Kompatybilność formatów, fontów i kodeków publikujemy po testach.

## 9. Plany (listy prezentacyjne)

Plan organizuje kolejność materiałów. Użytkownik może stworzyć, zapisać, skopiować, zmienić nazwę, kategoryzować, zmieniać kolejność przeciąganiem, dodawać/pomijać pozycje i tworzyć szablony. Nie jest rozbudowanym systemem zarządzania wydarzeniami.

Pozycje: referencja i zakres Biblii z zapisanym zestawem przekładów/wyborem; pieśń lub konkretna część pieśni; ogłoszenie; pojedynczy plik lub folder multimediów; opcjonalna początkowa strona/slajd/pozycja. Wspólny typed union z referencjami do trwałych ID, metadanymi podglądu i opcjonalnym przypisaniem celu. Treść planu nie jest niezależną kopią źródła bez wiedzy użytkownika. Brak zasobu lub lokalnego niesynchronizowanego pliku na innym urządzeniu daje jawne ostrzeżenie, a nie pusty pokaz. Możliwość ręcznego uzupełnienia brakującego zasobu.

Plan może być synchronizowany niezależnie od swoich zasobów. Lista nie wymusza wspólnej treści wszystkich wyjść. Zapisany plan, aktywna pozycja i rzeczywiście pokazany materiał to odrębne stany. Historia wyświetleń lokalna i ograniczona retencją.

---

# CZĘŚĆ III. WIDOKI, WYJŚCIA I STEROWANIE

## 10. System widoków

### 10.1. Definicje i dziesięć warunkowych warstw

Widok to definicja layoutu i pól, a nie ekran, slajd, przekład ani plik wideo. Ma nazwę, przeznaczenie (zwykły lub transmisyjny), rozdzielczość projektu, proporcje, ustawienia tła, skalowania i obsługiwane warstwy. Najpierw użytkownik wybiera, jakie tryby/warianty obsługuje dany widok, następnie projektuje ich warstwy.

| Tryb | Warstwa | Liczba dostępnych zestawów |
|---|---|---|
| Biblia | Biblia 1 | 1 przekład |
| Biblia | Biblia 2 | 2 przekłady |
| Biblia | Biblia 3 | 3 przekłady |
| Biblia | Biblia 4 | 4 przekłady |
| Pieśni | Pieśni 1 | 1 wersja językowa |
| Pieśni | Pieśni 2 | 2 wersje językowe |
| Pieśni | Pieśni 3 | 3 wersje językowe |
| Pieśni | Pieśni 4 | 4 wersje językowe |
| Ogłoszenia | Ogłoszenia | Sformatowane ogłoszenie |
| Multimedia | Multimedia | Wybrany materiał |

To maksymalnie **10 wzajemnie wykluczających się warstw warunkowych + jedna warstwa wspólna** (nie dziesięć trybów operatora i nie dziesięć widoków). Na raz aktywna może być tylko jedna warstwa warunkowa; wszystkie pozostałe znikają w całości. W ramach warstwy elementy mają z-order, grupy itp. Warstwa wspólna zawiera tło, logo, dekoracje i elementy działające niezależnie od wariantu; możliwość pokazywania jej w pustym widoku wynika z jawnej konfiguracji zachowania. Nie tworzyć osobnych warstw dla każdego języka/kombinacji języków ani automatycznego nakładania warstwy Biblia 1 na Biblia 2.

O dostępnej warstwie decyduje tryb i liczba **faktycznie dostarczonych zestawów danych**, po kompaktowaniu i przed filtrowaniem pól przez dany widok. Warstwa może wyświetlić dowolne pola, również tylko jedno, i dowolną ich kolejność. W wariancie 4 widok wskazujący slot 2 i 4 dalej używa warstwy 4. Przykład dwóch równoległych widoków:

| Dane wejściowe | Widok A | Widok B |
|---|---|---|
| Jeden przekład | według warstwy A1 | według warstwy B1 |
| Dwa przekłady | pole 1 | pole 2 |
| Trzy przekłady | według A3 | według B3 |
| Cztery przekłady | pola 2, 4 | pola 1, 3 |

Można na jednym ekranie ułożyć 1,3,2,4. Gdy w zestawie A,B,C,D ginie C, wejściowy payload po kompaktowaniu = A,B,D i aktywna warstwa 3 we wszystkich sprzężonych widokach. Kolejność trwała źródeł nie ulega zmianie. Analogicznie z brakującymi wersjami językowymi pieśni. Projektant otrzymuje podpowiedź: jeżeli zwykle używa trzech języków, przygotuj warstwy 1,2,3 dla Biblii i Pieśni, ponieważ danych może czasem zabraknąć.

### 10.2. Brak warstwy / brak konfiguracji

Zatwierdzona zasada: **konfigurowalne zachowanie**. Jeśli warstwa nie istnieje, została wyłączona, nie ma danych lub jest pusta, wszystkie warstwy warunkowe pozostają nieaktywne. Nie przechodzić niejawnie do innego wariantu ani nie poszukiwać „najbliższego”. Domyślnie pusty/czarny ekran zwykły albo przezroczysty widok transmisyjny; użytkownik może świadomie skonfigurować zachowanie warstwy wspólnej (np. samo tło/logo) albo wskazać utrzymanie ostatniej treści, jeśli potrzebne. Utrzymanie ostatniej treści jawnie oznaczone jako takie, nie jako aktualna. Dokładna lista i UI konfiguracji do prototypu. Brak konfiguracji jest widoczny operatorowi w podglądzie, nie jako komunikat dla widowni.

Brak pojedynczego pola opcjonalnego, np. autora, akordu, tekstu poprzedniej części, nazwy skróconej, nie zmienia wariantu, jeśli tekst aktualnego przekładu/części jest dostępny. Pole ma ustawienie ukryj/puste/określona wartość zastępcza. Brak całego obecnego zestawu tekstowego powoduje kompaktowanie.

### 10.3. Rozdzielczości i skalowanie

| Profil | Wymiary projektu |
|---|---|
| HD | 1280 × 720 |
| Full HD | 1920 × 1080 |
| QHD | 2560 × 1440 |
| UHD 4K | 3840 × 2160 |
| Własny | Dowolne rozsądne wymiary, proporcje, orientacja |

Każdy widok ma własne wymiary; cały widok może być opcjonalnie skalowany do rzeczywistej rozdzielczości i proporcji wyjścia. Nie mylić tego ze skalowaniem szczegółowego bloku multimediów (10.4), rozdzielczością transmisji wideo ani fizyczną rozdzielczością monitora. Widok 4K może korzystać ze strumienia Full HD. Właściwe kolory, proporcje, współrzędne i wymiary w jednostkach projektu. Ustalenie exact DPI/font scaling w POC w celu identycznego podglądu/produkcji.

### 10.4. Blok multimediów

Warstwa Multimedia zawiera element podstawowy — **prostokąt wyświetlania multimediów** — oraz dowolne dodatkowe elementy graficzne. Zdefiniować jego położenie, rozmiar, proporcje/rozdzielczość projektową i tryb wypełnienia: dopasuj (contain, zachowanie proporcji), wypełnij (cover, przycięcie w poziomie/pionie), rozciągnij (fill, świadoma deformacja), ewentualnie bez skalowania (do testów). Te ustawienia dotyczą prostokąta i jego zawartości, nie są wymuszane na całym widoku. Blok może zajmować cały ekran lub niewielkie okno np. obok kaznodziei w kompozycji OBS. Tło pozostałej części Browser Source może być przezroczyste. Nie modyfikujemy pliku przez wybór kadrowania.

Widok przypisuje także ustawienia toru audio (wybrane urządzenie, głośność, wyciszenie, wysyłanie do odbiorcy). Gdy aktywny tryb nie jest Multimedia albo na dany widok nie wysłano pliku, dynamiczny prostokąt jest pusty/ukryty odpowiednio do reguły. Obraz/wideo/strona/slajd to źródło semantyczne, nie odrębne rodzaje widoków.

## 11. Kreator graficzny i pola

### 11.1. Organizacja kreatora

Osobny moduł Widoki: lista definicji, dodaj/kopiuj/usuń/aktywuj/dezaktywuj; wybór przeznaczenia, rozdzielczości, wariantów trybu i transportów. Dla danego widoku otworzyć edytor z canvasem, listą warstw i elementów, panelami właściwości i powiązań danych. Można projektować na danych przykładowych, przełączać dostępność 1–4, testować realne długie teksty, odtworzyć podgląd z obecnych danych. Wspólny model wizualny i semantyczny; zmiana w edytorze nie może usuwać powiązania pola z danymi.

Wzorzec: **autorska wtyczka do VisioBible Remote API** oraz częściowo **Makietka**. Fabric.js lub podobny silnik jest kierunkiem do audytu; przejąć gotowe rozwiązania zamiast przepisywać bez powodu. Canvas może służyć edycji, a docelowy renderer HTML korzysta z tego samego modelu, layoutu i obliczeń dopasowania tekstu. Zweryfikować zgodność (fonty, linie bazowe, wypełnienia, animacje, pozycje). Nie zapisywać wyłącznie surowego obiektu biblioteki bez wersjonowanej semantyki.

Funkcje: przeciąganie, skalowanie, pozycjonowanie, podstawowe kształty, linie, grafiki, obrazy, pola stałe, dynamiczne, grupowanie, kolejność, wyrównywanie, prowadnice, typografia, przezroczystość, kolory, tła, efekty, animacje/przejścia i reguły widoczności. Zapis wersjonowanego widoku, kopiowanie z zachowaniem lub świadomym rozpięciem sprzężeń. Undo/redo w edytorze jako pożądana ergonomia; autosave draftu nie powinien automatycznie zmieniać opublikowanego widoku na żywo.

### 11.2. Sprzęganie pól między różnymi warstwami

Domyślnie **pełne sprzężenie**. Sprzężone pola mają identyczne położenie, szerokość/wysokość, font, krój, grubość, zakres rozmiaru, kolor, przezroczystość, formatowanie, obramowanie, animację i wszystkie współdzielone właściwości wizualno-układowe. Zmiana jednego aktualizuje pozostałe, dopóki użytkownik nie rozepnie sprzężenia. Źródło/typ pola może być inne lub takie samo; semantyczna wartość i źródło nie są automatycznie nadpisywane przez sprzężenie stylu. Różne warstwy nadal są wzajemnie wykluczające; nie aktywować wszystkich sprzężonych pól jednocześnie.

Przykład: pole Biblii 1 oraz pole Biblii 2 mają to samo miejsce i styl, ale w pierwszym wariancie pokazują przekład 1, w drugim mogą pokazać przekład 2. Rozpięcie zachowuje ostatnią konfigurację jako niezależną. Selektywne sprzężenie wybranych właściwości jest opcją dodatkową tylko jeśli proste w realizacji; nie uzależniać podstawowego edytora od tego mechanizmu.

### 11.3. Katalog pól semantycznych

Konwencja publicznego edytora (nie utrwalać nazw zależnych od konkretnego języka). Slot n oznacza 1–4 po kompaktowaniu. Pola mogą być pojedynczym bindingiem lub użyte w składanej etykiecie. Przykład zatwierdzonego pomysłu: `{Bible.1.Reference} ({Bible.1.Abbreviation})`. Tokeny generowane z selektora pól, bez wykonywania kodu, bez eval.

| Tryb/rodzina | Pola |
|---|---|
| Biblia, dla n | `Bible.n.Text` — cały zaznaczony blok tekstu z opcjami numeracji; `Bible.n.Reference`; `Bible.n.Name`; `Bible.n.Abbreviation`; `Bible.n.Language`; opcjonalnie metadane wydania/źródła/licencji |
| Pieśni, dla n | `Song.n.Title`; `Song.n.Language`; `Song.n.Text` — aktualna część; `Song.n.PreviousText`; `Song.n.NextText`; `Song.n.SectionLabel` — nazwa typu z numerem; `Song.n.SectionType`; `Song.n.SectionNumber`; `Song.n.TextWithChords` (gdy dostępne); ewentualnie metadane autora/tłumacza występujące w pieśni |
| Pieśni, wspólne | `Song.Number`, `Song.SongbookName`, `Song.SectionLabel`, ewentualne atrybucje |
| Ogłoszenia | `Announcement.Content` — jeden dokument rich text; ewentualnie nazwa/tytuł jako osobne metadane |
| Multimedia | `Media.Source` — blok wyświetlania; `Media.Title`, `Media.Type`, opcjonalne `Media.Page`, `Media.PageCount` i informacje o odtwarzaniu dla widoków operatorskich |
| Wszystkie | Tekst stały, statyczna grafika, tło, kształty, opcjonalne pola semantyczne wspólne uzasadnione funkcją |

Pola nazw i metadanych mogą być łączone w jednej etykiecie z literalnym tekstem, np. odnośnik i skrót przekładu. Użytkownik może wybrać tylko potrzebne pola albo je powtórzyć. Warianty nie muszą korzystać z wszystkich slotów. Formatowanie brakujących wartości jako reguły pola, np. ukryj cały składany napis jeżeli brakuje kluczowego pola. Pola sąsiednich części odnoszą się do rzeczywistej poprzedniej/następnej pozycji i do odpowiadającego ID wersji językowej aktywnego slotu, nie do numeru po niezależnym kompaktowaniu sąsiedniego fragmentu.

### 11.4. Rozmiary, typografia i przepełnienie

Każde pole ma wymiary, pozycję i typografię. Dla tekstu **stałego** ustawiamy ustalony rozmiar (chyba że użytkownik zmieni projekt). Dla tekstu **dynamicznego** ustawiamy minimalny i maksymalny rozmiar fontu: renderer znajduje możliwie największą czytelną wartość mieszczącą się w prostokącie przy danych regułach. Dla rich text zachować względne rozmiary wewnętrznych elementów i skalować wspólnym współczynnikiem. Nie zmieniać indywidualnie proporcji nagłówka i treści.

Pola tekstu Biblii:
- z numerami wersetów lub bez;
- jeden ciąg tekstu;
- podział wersetami;
- możliwość dzielenia tekstu według interpunkcji, jeśli wybrana;
- dzielenie wyrazów jako opcja (zależna od języka);
- normalne ustawienia odstępów, zawijania i wyrównania.

Pola tekstu pieśni:
- jeden ciąg;
- zachowanie oryginalnego podziału na wiersze;
- podział według interpunkcji;
- opcjonalne dzielenie wyrazów i odstępy. Akordy nie mogą zmienić tekstu bazowego.

Przed zatwierdzeniem podgląd mierzy dopasowanie dla każdego widoku i wskazuje nazwę problematycznego widoku oraz pole. Jeżeli przy minimalnym rozmiarze tekst nie mieści się, **operator otrzymuje ostrzeżenie** i może ograniczyć zakres (np. 5 wersetów → 3), poprawić projekt lub świadomie dopuścić przewidziane zachowanie przepełnienia. Nie ucinać istotnych informacji bez ostrzegania. Wymaga testów różnych fontów, długich wyrazów, interpunkcji, diakrytyków i języków o różnych kierunkach/formatowaniu. Fonty i assety muszą być gotowe przed pomiarem; przy braku fontu jawny fallback/ostrzeżenie.

## 12. Widoki i niezależne wyjścia

### 12.1. Rozdzielenie pojęć

- ViewDefinition — wersjonowany layout oraz semantyczne warstwy i pola.
- ViewProfile — przeznaczenie (zwykły/projektor, sceniczny, transmisyjny), wymiary i właściwości.
- PresentationOutput — logicznie sterowalny stan jednej konfiguracji widoku, treści, audio i sprzężenia.
- OutputEndpoint — konkretne przypisanie kabla, adresu LAN, Global, okna itp. Jeden logiczny output może mieć wiele endpointów odtwarzających ten sam stan. Inna treść wymaga innego outputu (może współdzielić ViewDefinition).
- OutputGroup — opcjonalna grupa sterowania. Jedno polecenie może wskazać wyjście/grupę lub jawnie aktywne sprzężone wyjścia.

Każdy widok może istnieć w wielu instancjach, a jedna instancja może być jednocześnie udostępniona trzema transportami. Przykład: projektor w zborze i drugi komputer przez Global odtwarzają ten sam output; dodatkowy ekran angielski korzysta z innego outputu z tą samą definicją lub inną. Definicja widoku nie jest sprzętowym monitorem.

### 12.2. Kabel (HDMI-like)

System wykrywa **wszystkie niezależne ekrany, które OS zgłasza**, bez sztucznego limitu 2–3. HDMI, DisplayPort, USB-C/Thunderbolt i odpowiednie stacje dokujące obsługiwane przez system; nie kontrolujemy fizycznych portów jako takich. Splitter HDMI klonuje sygnał — kilka fizycznych urządzeń może być widzianych jako jeden ekran, nie da się nadać niezależnej treści przez taki splitter. Hub MST, DisplayLink i stacje mogą zapewnić więcej niezależnych ekranów zgodnie z GPU, sterownikami i ograniczeniami konkretnego komputera. macOS, Windows, Linux X11 i Wayland wymagają osobnych testów.

Moduł Widoki pokazuje wykryte monitory (nazwa/ID, rozdzielczość, pozycja, główny), umożliwia przypisanie widoków, test identyfikacyjny i bezpieczne otwarcie okna bez ramki, na pełen ekran wybranego monitora, bez UI operatora i bez niepotrzebnego przejmowania fokusu. Opcjonalne ręczne przeciąganie okna i tryb okienkowy. Obsługa odłączenia/ponownego podłączenia, uśpienia, zmiany rozdzielczości, niezawodnego zamknięcia; nie otwierać pokazów przypadkowo na głównym ekranie. Zapamiętać dopasowanie monitorów, gdy identyfikacja jest bezpieczna, przy niepewności poprosić operatora o przypisanie.

Zwykłe tworzenie pełnoekranowego okna nie jest nagrywaniem ekranu. Uprawnienia do nagrywania/automatyzacji są potrzebne przy przechwyceniu zewnętrznej prezentacji; nie żądać ich bez potrzeby. Wayland i macOS mogą mieć ograniczenia pozycjonowania lub wielu pełnoekranowych okien — sprawdzić w audycie; nie gwarantować nieobsługiwanej topologii sprzętu.

### 12.3. LAN

Desktop ma wbudowany serwer HTTP i WebSocket/Local API; udostępnia własny frontend odbiornika i pilota oraz zautoryzowane dane/wybrane pliki. Przykład `http://192.168.x.x:PORT/`, na ekranie operatora adres, kod i QR. Inne urządzenie w tej samej sieci otwiera adres i wprowadza kod lub korzysta ze specjalnego linku. LAN nie wymaga internetu/konta. Serwer przy starcie/aktywacji LAN wykrywa odpowiedni adres, informuje o blokadach zapory, zapewnia zarządzanie połączeniami; nie skanować ani nie wystawiać całego systemu plików. HTTP w prywatnej sieci nie jest równoważne bezpiecznemu HTTPS. Sprawdzić wymagania secure context WebRTC, polityki mieszanej treści, lokalne certyfikaty/transport natywny w audycie. Autoryzacja zawsze wymagana także w LAN.

### 12.4. Global

Posiadacz konta może aktywować Global. Inny odbiorca nie musi mieć konta; otwiera publiczną stronę aplikacji, wybiera „Podłącz widok”, wpisuje kod lub korzysta z linku. Frontend globalny pochodzi z Cloudflare. Sygnalizacja, autoryzacja i stan przez istniejący globalny backend. Multimedia P2P-first z awaryjnym TURN, patrz rozdział 15. Nie otwierać portów routera w zborze ani nie publikować lokalnego serwera użytkownika do internetu. Global działa także, gdy plik istnieje jedynie na komputerze operatora, bez uploadu do Storage.

Widok może mieć jednocześnie Kabel, LAN, Global lub dowolną dozwoloną kombinację. W desktopie bez konta Global ukryty/ niedostępny. Web operator tylko Global; może otworzyć kartę i ręcznie przeciągnąć ją do dodatkowego okna/monitora, ale bez systemowego przydzielania monitorów i bez hostowania LAN. Karty/okna są sposobem interfejsu, nie transportem.

### 12.5. Widoki transmisyjne (OBS)

OBS jest odbiorcą tego samego systemu widoków, nie odrębnym trybem prezentacji. Widok typu transmisyjnego może mieć przezroczyste tło, własne rozmiary, animacje, pola i prostokąt multimediów. Kopiowalny, unieważnialny Browser Source URL w module Widoki; bez UI operatora i komunikatów technicznych. Jeśli OBS jest na tym samym komputerze, użyć localhost; na innym w zborze — LAN; tylko poza siecią — Global. Nie przesyłamy programu do YouTube samodzielnie, operator OBS składa scenę i transmituje ją dalej. Ten sam system może dać tekst polski na projektorze i angielski w belce OBS.

Odbiorca Browser Source renderuje HTML z zachowaniem alfa tła, blok streamowanego obrazu zwykle sam nie jest przezroczysty; pozostałe elementy layoutu pozostają transparentne. Osobne audio, autoplay, CEF/codec kompatybilność, przełączanie stanów, zrywanie łącza i odzyskanie aktualnej treści do audytu. Nie publikować poufnego URL w logach ani dokumentacji.

## 13. Presentation Runtime

Centralny lokalny (desktop) lub webowy (odpowiedzialny klient operatorski + autoryzowany backend) runtime posiada aktualny stan sesji/podglądów/wyjść. Nie istnieje jeden przymusowy slajd globalny. Wspólny stan jest tylko świadomie użytym źródłem dla sprzężonych wyjść; każde ma własny stan. Zmiana trybu UI nie publikuje treści.

Przykładowy model (nazwy techniczne robocze):

```ts
type ContentMode = "bible" | "song" | "announcement" | "media";
type OutputEndpointKind = "cable" | "lan" | "global";
type FollowMode = "follow-global" | "independent" | "frozen";
type Visibility = "visible" | "blank" | "hidden";
type OutputPayload =
  | { mode: "bible"; editions: BibleDisplaySlot[]; selectionId: string }
  | { mode: "song"; versions: SongDisplaySlot[]; songId: string; partId: string }
  | { mode: "announcement"; document: RichTextDocument; id: string }
  | { mode: "media"; sourceId: string; playback: PlaybackState };
interface PresentationOutput {
  id: string;
  viewDefinitionId: string;
  profileId: string;
  followMode: FollowMode;
  visibility: Visibility;
  livePayload: OutputPayload | null;
  previewPayload: OutputPayload | null;
  revision: number;
  endpointIds: string[];
  settings: OutputSettings;
}
```

Każde polecenie zawiera docelowe wyjście/ grupę lub jawne wszystkie sprzężone, identyfikator sesji, uprawnienie, ID polecenia i rewizję. Porządek poleceń, idempotencja, aktualny snapshot przy reconnect; nie wznawiać starej kolejki slajdów. Runtime rozstrzyga dostępność danych/warstw, generuje preview, wykrywa przepełnienie i zatwierdza treść wraz z wersją materiału i timestampem. Minimalizować payload, nie wysyłać całej biblioteki lub niewykorzystanych licencjonowanych danych. Odbiorca renderuje wyłącznie autoryzowany widok; nie ma API do zmiany materiałów.

Dla multimediów jeden autorytatywny zegar odtwarzania i stan: mediaId, position, timeBase, play/pause, volume (per output), revision. Programy zewnętrzne raportują krok, indeks slajdu i stan, gdy dostępne. Wiele fizycznych endpointów tego samego logicznego outputu może subskrybować wspólne źródło (bez odpalania dodatkowego PowerPointa). Niezależne materiały wymagają osobnych źródeł, o ile silnik wspiera równoległe odtwarzanie. Szczegóły synchronizacji A/V, dryftu, seek i zachowania dźwięku po freeze/blank do testów.

Przy utracie łączności: kabel/LAN działają niezależnie od chmury. Odbiorca Global sygnalizuje status operatorowi, stosuje jawne zachowanie utraty źródła (utrzymaj ostatni stan lub ukryj; nigdy nie udawaj, że materiał jest aktualny). Po reconnect pobiera bieżącą rewizję. Bez konta brak połączeń Global. Prezentacja nie ustaje przy błędzie synchronizacji lub sprawdzania aktualizacji.

## 14. Piloty, kody i udostępnianie

Osobny moduł Piloty podobny ideowo do Widoków: tworzenie nazwanych definicji pilota, uprawnienia, wybrane cele (wyjście/grupa/globalne sterowanie), wygenerowany kod/link, dostęp LAN i/lub Global zgodnie z platformą, widoczne urządzenia, aktywacja i dezaktywacja. Definicja/kod trwałe do świadomej zmiany lub dezaktywacji, można je rotować; tokeny połączeń ograniczone czasowo i zakresem. Właściciel nie tworzy kont dla gości.

### 14.1. Podłączenie

- LAN: wejście na adres serwera lokalnego → „Podłącz pilot” lub „Podłącz widok” → wprowadzenie kodu albo QR/link.
- Global: wejście na stronę publiczną → „Podłącz pilot” / „Podłącz widok” → kod albo link. Posiadacz konta udostępnia; odbiorca bez konta.
- OBS: bezpośrednio kopiowany URL widoku do Browser Source.
- Spójny wygląd obu formularzy LAN/Global. Krótki, np. czterocyfrowy kod jest **wygodnym identyfikatorem parowania, nie wystarczającym samodzielnym zabezpieczeniem publicznego API**. Jeśli publiczna przestrzeń kodów jest mała, konieczne: ograniczenie prób, scope aktywnej sesji, krótko ważny token po kodzie, możliwość rotacji/dezaktywacji, opcjonalna akceptacja w panelu lub dłuższy kod/link dla większej skali. Długość i zakres kodu Global do audytu bezpieczeństwa; nie publikować stałych przewidywalnych tokenów. Zakaz anonimowego przeglądania listy sesji.
- Oddzielne uprawnienia do odczytu ekranu i do sterowania. Znajomość ID wyjścia nie daje dostępu. Natychmiastowe odcięcie unieważnionego pilota/linku.

### 14.2. Zakresy pilota

Uprawnienia przypisywane do konkretnego pilota, możliwie prosty wybór presetów (proponowane trzy poziomy, szczegółowe etykiety UI do zatwierdzenia):
1. Podgląd bez sterowania.
2. Ograniczony pilot materiału/aktywnego wyjścia (np. prezentacja misjonarza: krok/slajd/strona, play/pause/stop, opcjonalna głośność).
3. Pilot operatora z dopuszczonymi trybami i celami (Biblia, pieśni, plan, ogłoszenia, multimedia, aktywacja/ukrywanie, emergency blank).

Właściciel może doprecyzować zakres akcji. Pilot widzi tylko dostępne możliwości, np. dla PDF następna/poprzednia, dla filmu play/pause i głośność, dla bieżącego planu pozycje. Nie ma funkcji edycji biblioteki, konta ani konfiguracji serwera. Dostęp do własnych/licencjonowanych danych ograniczony do tego, co niezbędne i dozwolone. Konflikt pilotów rozstrzygany przez autorytatywny runtime, kolejność i uprawnienia; globalny operator może odebrać dostęp.

Praktyczny scenariusz: gość przyniósł PDF, operator Import → Enter → aktywny materiał. Tworzy/aktywuje pilot „Prezentacja gościa”, udostępnia kod, gość klika z telefonu następną stronę; nie otrzymuje dostępu do innych treści/kont. Po spotkaniu operator dezaktywuje pilot. Analogicznie dla natywnej prezentacji i filmu.

---

# CZĘŚĆ IV. TRANSMISJA, DANE I PRAWA

## 15. Architektura przesyłania treści i multimediów

### 15.1. Model P2P-first

Zatwierdzony kierunek: komputer operatora jest wbudowanym lokalnym hostem prezentacji; nie używamy VPS do renderowania filmów czy prezentacji. Istnieją dwa kanały: **sterowania/danych** (JSON/WebSocket/Realtime, małe komunikaty i snapshoty) oraz **multimedialny** (oryginalny plik w przypadku obsługi u odbiorcy lub strumień WebRTC w przypadku dynamicznego materiału). Nie przesyłać całego widoku jako wideo, o ile wystarczy przekazanie layoutu/danych i źródła bloku.

```text
                               Cloudflare (frontend)
                                          │
                                  VPS: Supabase
                                Realtime / signaling
                                          │
Desktop: runtime ───── bezpośrednie WebRTC P2P ── Global renderer
    │  │                      ╲
    │  │                       ╲ awaryjny relay: coturn na VPS
    │  └── HTTP/WS + media ── LAN renderer / LAN pilot / OBS lokalny
    └──── lokalne okna ────── fizyczne ekrany
```

Globalny renderer i pilot mogą otrzymywać dane z VPS przez Realtime, jednak dynamiczny obraz lokalnego źródła preferuje bezpośrednie WebRTC. ICE/STUN próbuje znaleźć trasę; TURN (coturn) pośredniczy, jeżeli bezpośrednia nie działa. Zaszyfrowany transport WebRTC i krótkotrwałe autoryzowane dane dostępowe do TURN; nie uruchamiać publicznego otwartego relaya. Nie obiecujemy zawsze bezpośredniego P2P. Nie wymagamy port forwarding na routerze użytkownika. VPS z coturn wymaga odpowiedniej publicznej konfiguracji TCP/UDP/TLS i portów; Cloudflare proxy HTTP nie jest pośrednikiem WebRTC. Wydzielony DNS-only dla TURN według konfiguracji i audytu sieci; zachować ochronę usług HTTP i osobne uprawnienia.

**LiveKit/SFU nie wchodzi do wdrożenia początkowego.** Pozostaje alternatywą rozbudowy, gdy wielu odbiorców jednego strumienia nadmiernie obciąża wysyłanie operatora lub liczba sesji wymaga innej architektury. LiveKit przekazuje zakodowane strumienie, nie musi transkodować. Po POC zmiana technologii nie może zmienić semantyki wyjść. Wydzielić MediaTransport/unified stream interface od runtime.

### 15.2. Strategia dostarczania

| Treść | Kabel | LAN | Global |
|---|---|---|---|
| Biblia, pieśni, ogłoszenie | Render HTML lokalnie | Dane JSON, lokalny renderer | Autoryzowany stan danych Realtime, renderer |
| Tła, logo, zdjęcia | Lokalny asset | HTTP z lokalnego hosta | Autoryzowany asset z Storage, cache lub dostarczenie wybranego assetu z hosta w sesji |
| PDF | PDF.js lokalnie | HTTP Range + numer strony | Uprawniony plik z chmury/tymczasowe dostarczenie z hosta + numer strony; ewentualnie tylko zrenderowana aktualna strona jako obraz, jeśli konieczne i dozwolone |
| Audio/wideo obsługiwane bezpośrednio | Lokalny odtwarzacz | Oryginalny plik z hosta (HTTP Range) + polecenia/zegar | Zasób chmurowy przez HTTPS + zegar; dla wyłącznie lokalnego filmu w razie potrzeby stream WebRTC z komputera |
| Prezentacja PPT/ODP/KEY | Pokaz przez zewnętrzny silnik, przechwycenie i lokalna kompozycja | Obraz pokazu ze źródła lokalnego | WebRTC obraz pokazu + dźwięk jeśli potrzebny |

Obraz i statyczny layout to HTML/CSS, np. img; własne animacje tekstu/tła realizuje renderer. Oryginalne pliki nie są modyfikowane. Dostarczanie lokalnych statycznych assetów/podglądu PDF do Global wymaga POC (np. autoryzowany DataChannel dla niewielkich danych, tymczasowy bezpieczny relay z żądaniem fragmentów przy większych, bez publicznych ścieżek i bez trwałego uploadu). Jeżeli odbiorca dostaje oryginalne bajty, technicznie może je zachować; nie używać tej drogi, jeśli prawa zabraniają odbiorcy dostępu do pliku źródłowego. Wtedy tylko dozwolony render/strumień; brak absolutnej ochrony także tutaj. Nie podawać Global bezpośrednio prywatnego adresu IP lokalnego hosta jako URL pliku ani zakładać, że przeglądarka publicznej HTTPS strony pobierze lokalne HTTP.

Dla filmów i audio przez lokalny HTTP obsłużyć range requests, sprawdzenie uprawnień, wczytanie fragmentów, seek i podtrzymanie synchronizacji odtwarzaczy. Dla chmurowego pliku bezpośrednie dostarczenie HTTPS obciąża Storage/VPS transferem; nie wymaga re-enkodowania na komputerze. Global Live nie wymaga synchronizacji. Wyłączenie synchronizacji nie blokuje udostępnienia **wyłącznie wybranego** materiału w żywej sesji, jeśli licencja pozwala. Nie zapisujemy nagrania na serwerze.

### 15.3. Obciążenie komputera i odbiorców

- Jeden silnik odtwarzania na aktywne źródło w tym samym stanie/danej pozycji; współdzielenie podglądów i strumienia pomiędzy wyjściami. Inny niezależny czas/materiał może potrzebować osobnego odtwarzacza. Nie uruchamiać kopii PowerPointa na każde wyjście.
- Kabel: lokalna kompozycja, zwykle bez kodowania sieciowego; zewnętrzny pokaz może wymagać capture do bloku.
- LAN/Global: preferować odtworzenie oryginalnego pliku przez odbiorcę, gdy to możliwe. Dynamiczne przechwycenie i kodowanie tylko jeśli co najmniej jeden aktywny odbiorca rzeczywiście potrzebuje strumienia.
- CPU obsługuje runtime, sterowanie, serwer lokalny, dekodowanie/kodowanie programowe, gdy brak sprzętowego wsparcia. GPU/układ multimedialny może renderować, skalować, dekodować i kodować sprzętowo; sprawdzać Intel/AMD/NVIDIA/Apple Silicon, kodeki i WebView. Nie gwarantować hardware acceleration, dopóki nie zweryfikowano. Odbiorca dekoduje i renderuje własny widok. RAM: okna, tekstury, bufory, zewnętrzny program. Dysk: odczyt oryginału, nie tworzenie kopii filmu.
- Podglądy niskiej rozdzielczości/ograniczone FPS; nie dublować emisji dźwięku. Oszczędzać źródło przy nieaktywnych, zamrożonych i ukrytych endpointach. Kilka PeerConnection może wymagać kilku enkoderów; wspólne kodowanie nie jest gwarantowane, sprawdzić POC. SFU może w przyszłości zmniejszyć uplink nadawcy, ale zwiększa zależność od serwera.
- Automatycznie wybierać transport, profil jakości, dostosowywać bitrate/FPS do łącza/CPU, próbować odzyskać połączenie. Nie wymagać ręcznej konfiguracji STUN/TURN przez operatora. Wyświetlać informację, gdy jakość spada lub brak możliwości emisji. Widok 4K może wyświetlać strumień 720p/1080p.
- Proponowane początkowe profile transmisji (do pomiaru, nie gwarancja): HD ~2 Mb/s, Full HD ~4 Mb/s, 4K ~15 Mb/s tylko po sprawdzeniu; typowo animacje/filmy do 30 FPS, statyczne fragmenty pokazu z ograniczonym FPS. Oddzielny narzut dźwięku/protokołu.

### 15.4. Audio i synchronizacja

Ustawienia audio widoku mają wskazywać urządzenie/tor, volume, mute oraz zachowanie po końcu, ukryciu, zmianie materiału i odłączeniu. Na komputerze operatora nie odtwarzać dźwięku równocześnie przez każdy lokalny podgląd; zaplanować jedno fizyczne wyjście/dedykowany routing. OBS otrzymuje dźwięk zgodnie z konfiguracją Browser Source; uniknąć dublowania systemowego audio. Odbiorca zdalny odtwarza na urządzeniu, którym jego system/przeglądarka pozwala sterować. Natywna selekcja urządzeń audio, browser API, loopback i audio konkretnego okna wymagają audytu platformowego (uprawnienia, autoplay, PipeWire, macOS ScreenCaptureKit, Windows Graphics Capture / audio API). Nie emitować całego dźwięku pulpitu, jeśli obejmowałby niezamierzoną treść; dopuścić wyłącznie jawnie wybrane źródło. Celem jest możliwie spójny czas odtwarzania, nie gwarantowana zerowa latencja; zmierzyć różnicę między kablem/LAN/Global, dryft, zachowanie przy seek i reconnect.

## 16. Dane lokalne, pliki i chmura

### 16.1. Lokalne dane aplikacji

SQLite lokalnie, wersjonowane migracje, kontrola transakcji i indeksów. Większość danych to wpisy/JSON: własne Biblie, mapowania, śpiewniki, ogłoszenia, plany, definicje widoków, piloty, ustawienia, role i historia. Import logicznych modułów parsuje strukturę do bazy; oryginalny plik importowy nie jest wymagany do dalszej pracy, poza ustalonym zachowaniem ochrony zasobu. Ochrona katalogu autora może wymagać oddzielnego zaszyfrowanego kontenera lokalnego, nie zwykłych jawnych rekordów.

Duże pliki fizycznie w zarządzanym folderze danych użytkownika, nie w katalogu instalatora i nie jako blob całego wideo w SQLite.

```text
ApplicationData/
  database/workspace.sqlite
  assets/
    media/              # oryginalne pliki multimediów
    view-assets/        # tła, grafiki, inne binarne assety widoków
    protected/          # zainstalowane zasoby chronione, jeżeli licencja pozwala
  cache/
  temp/
  backups/
```

Przy imporcie plik jest kopiowany do zarządzanego magazynu, dostaje ID, metadane, rozmiar i checksum/hash; aplikacja nie jest zależna od pendrive'a ani ścieżki Pobrane. Zapis metadanych i pliku spójny; cleanup częściowo wgranych obiektów, deduplikacja jeśli bezpieczna, refcount/powiązania i ostrzeżenie przy usunięciu pliku używanego w planach/widokach. Zarządzanie przez UI. Storage klas Local/Cloud w drzewie Multimedia oznacza politykę dostępności/synchronizacji, nie ręczne operowanie na dysku. Pliki tylko lokalne pozostają lokalne do wybrania synchronizacji/przeniesienia lub zakończenia sesji live.

### 16.2. Dane w chmurze

PostgreSQL/Supabase na własnej infrastrukturze; tekst, metadane, stany i reguły jako relacje/JSON. Binaria użytkownika w prywatnym Supabase Storage (bucket lub logiczne przestrzenie użytkowników z RLS i izolacją ścieżek). Oddzielna obsługa plików w widokach. Nie przechowywać zwykłych tekstowych zasobów użytkowników jako osobnych dużych plików w bucketach. Materiały globalne udostępniać autoryzowanymi krótkotrwałymi URL/API, nie publicznym katalogiem wszystkich plików. Obiekt w chmurze może posiadać lokalną kopię/cache do pracy offline, zgodną z wybraną synchronizacją, wersją i licencją.

### 16.3. Limity

Zatwierdzony kierunek: **5 GB na konto na start**, jako wspólna pula dla multimediów i binarnych materiałów w widokach (np. grafiki, tła, wideo). Tekstowe rekordy, plany, śpiewniki, ogłoszenia, ustawienia itp. nie podlegają temu limitowi rozliczeniowemu, choć technicznie wymagają limitów antynadużyciowych i walidacji. Osobno kontrolować limit pojedynczych plików i uploadów, liczbę operacji, rozmiary dekompresji, zajętość globalnego dysku, transfer plików oraz transfer live. Wartości limitów ustawia backend/admin, nie stałe klienta.

Obecny VPS ma około 75 GiB wolnego miejsca w momencie audytu; 15 kont po 5 GB = 75 GB (~70 GiB). Sama suma przydziałów może więc wyczerpać dysk. Propozycja, nie zatwierdzony limit: początkowo globalna pula binariów np. 40 GB oraz rezerwa dla systemu, DB, backupów i testów; monitorować automatycznie, nie dopuścić do zapełnienia root FS. Gdy brak miejsca, odmówić nowego uploadu z komunikatem; prezentacji lokalnej nie blokować. Global Live z pliku lokalnego nie zużywa trwałej pojemności bucketa, ale wykorzystuje transfer i zasoby połączenia.

## 17. Konta, praca web/desktop i synchronizacja

### 17.1. Model

Konta opcjonalne lokalnie. Zakładamy osobistą przestrzeń roboczą konta, wiele własnych urządzeń/instalacji, nie system współdzielonych przestrzeni, grup lub członkostw innych użytkowników. Zarejestrowany użytkownik może pracować w Web/PWA i w wielu własnych desktopach. Logowanie późniejsze nie wysyła całej zawartości automatycznie. Prywatne lokalne dane nie stają się publiczne przez użycie Global.

- Desktop ma lokalną bazę jako źródło prawdy dla bieżącej pracy. Działanie offline niezależne od utraty synchronizacji.
- Web pracuje na przestrzeni chmurowej tego samego konta; nie uzyskuje automatycznego dostępu do lokalnego dysku desktopa.
- Web widzi dane z desktopa **tylko zsynchronizowane**; desktop widzi dane z Web **tylko w kategoriach synchronizowanych/pobranych**. Samo konto nie jest połączeniem dysków.
- Przy wyłączonej synchronizacji obie strony mają stan z chwili rozłączenia (z zastrzeżeniem wcześniejszego pełnego uzgodnienia i dostępności cache), dalej zmiany są niezależne. Nie usuwamy po cichu kopii.
- Wylogowanie/zakończenie konta odcina Global, katalog i synchronizację; własne dane lokalne pozostają według jawnej decyzji użytkownika. Prawa do wcześniej aktywowanych zasobów autora egzekwowane zgodnie z licencją.

### 17.2. Centrum synchronizacji

Tylko zalogowany użytkownik. Ustawienia tekstowe włącz/wyłącz per kategoria: własne przekłady/mapowania, własne śpiewniki, plany, ogłoszenia, widoki, piloty, wybrane ustawienia (nie wszystko systemowe). Zasoby autora udostępniane przez katalog z osobnym entitlement i wersją, nie synchronizacja wyeksportowanych źródeł. Multimedia rozdzielone na Lokalne/Chmura; wybieramy pliki do chmurowej puli, kontrolujemy powiązane grafiki widoków. Dostępny osobny wykaz synchronizowanych plików i ich stanów, wykorzystanie limitu, kolejka, błędy, zależności, postęp, opcja pauzy/wznowienia i ponowienia.

Stany: tylko lokalny, tylko chmurowy, czeka, synchronizuje, zsynchronizowany, brak lokalnej kopii, konflikt, błąd. Synchronizacja działa automatycznie **po świadomym włączeniu** wskazanych kategorii/plików, po zapisaniu poprawnych danych lub powrocie sieci, w tle, z retry/backoff i ograniczeniem transferu podczas prezentacji. Duże pliki wznawiane po przerwaniu; transakcja metadanych nie oznacza, że asset już lokalnie dostępny. Nie wstrzymywać runtime z powodu błędu sync. Preferencje sieci/pauza w ustawieniach; cache i prefetch można zrobić automatycznie dla wybranych danych (np. potrzebny plan przed nabożeństwem) z widocznym statusem i kontrolą limitów.

### 17.3. Konflikty i ponowne sprzęganie

Każdy synchr. obiekt ma trwałe ID, rewizję lokalną/chmurową, ostatnią wspólną wersję/stan, typ, powiązania i znaczniki usunięcia. Porównanie trzech stanów (ostatnia zgodna wersja, obecna lokalna, obecna chmurowa). Nie opierać decyzji wyłącznie na timestampie ani nie stosować last-write-wins dla równoległych zmian bez wiedzy użytkownika.

| Lokalny stan / chmura od ostatniej zgody | Wynik |
|---|---|
| Nowy tylko lokalnie lub tylko w chmurze | Przenieś brakujący obiekt |
| Zmiana po jednej stronie, druga bez zmian | Wyrównaj do nowej wersji |
| Identyczna zmiana po obu stronach | Uznaj za zgodne |
| Różne zmiany po obu stronach | Konflikt w Centrum synchronizacji |
| Usunięcie kontra zmiana | Konflikt, nie kasuj zmienionej kopii bez decyzji |

Zatwierdzone rozstrzygnięcia konfliktu: zachowaj lokalną, zachowaj chmurową, **zachowaj obie jako osobne zasoby**. Trzecia opatrzona nowym trwałym ID i czytelnym oznaczeniem; zależności i plany nie zmieniają się samoczynnie na przypadkową kopię. Ręczne rozstrzygnięcie powoduje nową wspólną rewizję. Gdy nie ma wspólnej historii (np. pierwsze łączenie istniejących danych), podgląd i konflikt według identyfikatorów/checksum. Usuwanie z chmury-only różni się od usunięcia zasobu wszędzie; wyłączenie synchronizacji nie jest operacją kasowania. Tombstones, potwierdzanie destrukcyjnych zmian, zasady retencji i kopii zapasowych do projektu sync engine.

### 17.4. Zależności

Plan zawierający lokalny film, widok z niesynchronizowaną grafiką lub materiał chroniony może być zsynchronizowany jako tekstowa definicja z ID zależności. Inne urządzenie pokazuje brakujący materiał (np. „plik lokalny, niezsynchronizowany”) i oferuje odpowiednie pobranie/przeniesienie, jeśli dostępne i dozwolone. Nie uploadować wszystkich zależności automatycznie bez zgody polityki. Po zmianie wersji zasobu sygnalizować utratę odpowiednika, nie przedstawiać błędnego materiału. Widoki i piloty jako konfiguracje mogą się synchronizować, ale konkretne przypisanie fizycznego monitora, lokalny adres, tokeny i urządzenia audio są instalacyjne; nie kopiować sekretów, aktywnych połączeń ani historii między komputerami.

## 18. Historia, ustawienia i pomoc

### 18.1. Historia lokalna

Rozdzielić historię rzeczywiście pokazanych materiałów, historię zmian edytowalnych zasobów i podręczne listy zapisanych ogłoszeń/multimediów. Historia jest przypisana **do danej instalacji aplikacji lub konkretnego profilu przeglądarki**, nie synchronizowana w koncie. Retencja ograniczona, automatyczne czyszczenie i przycisk ręcznego wyczyszczenia; proponowany domyślny okres 30 dni (konfigurowalny, ostateczna retencja do ustawienia). Nie bezterminowa. Zapisane ogłoszenie/plan pozostaje normalnym zasobem, nie znika tylko wskutek czyszczenia historii.

Dziennik zdarzeń relacyjny + snapshoty dozwolonej faktycznie wyświetlonej treści/wersji, timestamp, outputId, sessionId, itemId, sourceId, aktywny wariant i istotne ustawienia. Późniejsze zmiany biblioteki nie zmieniają historycznego rekordu, o ile dane można legalnie zachować. Dla pakietów chronionych ograniczyć zapis do ID, referencji, wersji i informacji o wyświetleniu, jeśli licencja nie dopuszcza utrwalania tekstu; nie tworzyć alternatywnej kopii całego przekładu w historii. Nie nagrywać materiałów audio/wideo w historii, utrzymywać jedynie metadane/pozycję/zdarzenie, dostęp do oryginału jeśli nadal istnieje. Pełne odtworzenie usuniętego pliku albo niedozwolonego tekstu nie jest gwarantowane. Zdarzenia np. PresentationStarted/Ended, OutputCreated, OutputContentChanged, BiblePassageDisplayed, SongDisplayed, MediaStarted, PlaybackChanged, ViewActivated, OutputHidden, TemplateChanged. Nie wymaga pełnego Event Sourcing.

### 18.2. Ustawienia

Wykorzystać system z poprzedniego projektu po audycie: wygląd, język, preferencje, skróty, notacja akordów, opcje domyślne widoków, historia/retencja, lokalne kopie zapasowe (własne dane) i stan synchronizacji, diagnostyka/aktualizacje. Ustawienia konta (logowanie/rejestracja, bezpieczeństwo, reset, powiadomienia i zgody), wsparcie i pomoc. Wylogowanie nie narusza danych własnych; zakres licencjonowanych zgodny z uprawnieniami.

Pomoc aktualizowana wraz z produktem, odnośniki do odpowiednich modułów, automatyczne zrzuty z testowych danych; działanie opisane dokładnie w rozdz. 25. Szczególne instrukcje: przypisanie monitorów, ustawienia LAN/firewalla, parowanie pilotów, instalatory bez certyfikatu, formaty prezentacji, odzyskanie aktualizacji, tryby licencji. Spójność CSS i ikonografia.

## 19. Prawa do treści i ochrona zasobów autora

Cel: uczciwa dystrybucja tylko w uzyskanym zakresie praw do przekładów, śpiewników, tłumaczeń, tekstów, akordów i potencjalnie grafik. Autor sam występuje do posiadaczy praw. Nie zakładać, że plik dostępny w sieci, prawo do użycia w zborze lub możliwość importu oznacza zgodę na publikowanie w katalogu, kopiowanie, transmisję globalną czy udostępnianie pakietu.

### 19.1. Tryby licencyjne

Dla każdego oficjalnego zasobu macierz: kto może aktywować, liczba instalacji, okres ważności, online-only vs dozwolone offline, zakres odczytu, wyświetlanie fizyczne/LAN/Global, ewentualna transmisja OBS, wymagane atrybucje i możliwość odwołania. Brak uzyskanej zgody = zasób niepublikowany lub niedostępna funkcja. Katalog autora bez importu do własnego formatu, edycji, eksportu, druku i edytowalnych kopii w UI/API; zwykłe odczytanie i prezentacja zgodnie z licencją. Wymuszenie także w backendzie, desktopie i adapterach. Własne zasoby mają odrębne uprawnienia oraz źródło.

### 19.2. Techniczna ochrona

- Prywatne pakiety/buckety, RLS/autoryzacja, niepubliczne klucze i URL-e z krótką ważnością. Nie udostępniać pełnych tabel katalogu w API klienta, sprawdzać entitlement i ograniczać zakres odczytu.
- Online-only: autoryzowane porcje danych/aktualna treść; bez masowego jawnego cache. Offline jeśli licencja pozwala: zaszyfrowany pakiet/lokalna baza, klucz powiązany z kontem lub instalacją i bezpiecznym magazynem OS, kontrola ważności aktywacji i okresowego odświeżenia, reguły unieważnienia po powrocie sieci. Podpis/integralność pakietu, wersjonowanie, licencja i możliwość usunięcia wygasłej kopii zgodnie z umową. Nie umieszczać uniwersalnego klucza deszyfrującego w publicznym bundle.
- Nie udostępniać pakietu poprzez export, backup własnych modułów, API pilotów, surowe download links, historię ani niepotrzebne payloady Global. Sprawdzić cache, debugger, DevTools, lokalne pliki i logi jako wektory niezamierzonego ujawnienia. Zabezpieczyć wydania autora również przed modyfikacją. Ograniczać masową automatyczną ekstrakcję; nie obiecywać, że wyłączenie DevTools lub Rust zapewniają DRM.
- Pokazywać wymagane atrybucje również na widokach, jeśli wymaga tego licencja. Poprawnie rozróżnić uprawnienia do wyświetlenia i do kopiowania danych. Chronione treści na odbiorniku nie mogą zawierać więcej danych niż wymaga widok.
- **Nie można zagwarantować absolutnego zakazu pozyskania danych przez osobę mającą kontrolę nad urządzeniem, na którym treść jest odczytywana/wyświetlana.** Można utrudnić ekstrakcję i nie udostępniać mechanizmu pobrania źródła; istnieją zrzuty, odczyt renderowanych treści, pamięć i inne metody. Podczas negocjowania praw przedstawiać rzeczywiste możliwości, nie obietnicę stuprocentowego DRM. Jeżeli licencja wymaga niemożliwego do zapewnienia poziomu ochrony, nie włączać danego zasobu w takim trybie.

### 19.3. Import, eksport i native format

Adaptery osobno od logiki domenowej: BibleQuote, MySword, OpenSong, VisioBible, native, mapowania; PDF/PowerPoint/Impress/Keynote/video jako adaptery **odtwarzania**, a OBS jako odbiornik integracyjny. Pipeline importu: wybór pliku → identyfikacja → bezpieczny odczyt → podgląd → walidacja → normalizacja do domeny → mapowanie (Biblia) / rozwinięcie kolejności (Pieśni) → raport → zapis. Obsługa limitów, przerw, błędów i cofnięcia nieudanej transakcji. Własny format wymiany z wersją, manifestem, danymi i dozwolonymi powiązanymi assetami, czytelny bez programu. Raportować utratę informacji w formacie docelowym, nie udostępniać chronionych zasobów w archiwum. Eksport mapowania bez nieuprawnionego tekstu źródłowego. Nie eksportować własnych plików do BibleQuote/MySword jako cel pierwszej wersji. Druk/eksport wyłącznie własnych śpiewników w Zasobach, nie katalog autora.

---

# CZĘŚĆ V. ARCHITEKTURA TECHNICZNA

## 20. Architektura i technologie

### 20.1. Modularny monolit, jeden frontend

Nie rozpoczynać od mikroserwisów. Domeny mają czytelne granice, nie duplikują logiki w czterech aplikacjach. Jeden repozytorium lub uporządkowane istniejące repozytoria (decyzja po audycie), wspólne kontrakty i renderer. Komponenty logiczne:

- Desktop Application (pełny panel i lokalny host).
- Web/PWA (panel Global).
- Remote Controller i Output Renderer (małe, odrębne punkty wejścia w tym samym frontendzie).
- Bible Engine, Verse Mapping, Song Engine, Announcement Engine, Media Engine, Presentation List Engine.
- View Studio / Template Engine, renderowanie danych i layoutu, Screen Manager, Output Manager, Presentation Runtime.
- Native Media Adapters, Media Distribution, Local API i Local WebSocket.
- Cloud API, katalog autora, konta, Sync Engine, autoryzacja sesji, Realtime/signaling i coturn.
- Historia, pomoc, administracja, diagnostyka, poczta, aktualizacje.

Desktop uruchamia lokalny backend i serwer wraz z aplikacją, bez ręcznego startowania usług przez użytkownika. Przy aktywowaniu LAN automatycznie publikuje dozwolone endpointy. Web korzysta z cloud API. Adaptery storage/transportu pozwalają zachować wspólną domenę i interfejs. Przykładowo repozytorium danych śpiewników ma ten sam kontrakt przy odczycie z SQLite i przy odczycie z PostgreSQL, ale nie powinno udawać, że lokalne/chmurowe dane są zawsze identyczne.

### 20.2. Stos technologiczny — decyzje i kandydaci

| Warstwa | Decyzja/kierunek |
|---|---|
| Interfejs | Wspólny HTML/CSS/TypeScript, React + Vite jako rekomendowany kierunek po audycie kodu poprzedniego projektu; wykorzystać istniejące komponenty i style bez przepisywania działającej logiki bez potrzeby |
| PWA | Wspólna aplikacja webowa i odpowiednie manifesty/cache; nie traktować jej jak natywnego desktopa |
| Desktop | Tauri 2 + Rust **albo** Electron + TypeScript/Node; rozstrzygnięcie po POC najtrudniejszych funkcji |
| Edytor widoków | Fabric.js lub inny silnik po audycie autorskiego edytora VisioBible/Makietki |
| Rich text ogłoszeń | Spójny własny UI nad silnikiem rich text do wyboru; nie przenosić automatycznie TinyMCE |
| Baza lokalna | SQLite, migracje, lokalny katalog plików |
| Backend globalny | Istniejący self-hosted Supabase (PostgreSQL, Auth, REST, Storage, Realtime, funkcje i odpowiednie polityki) |
| Hosting web | Cloudflare, tak jak w poprzednim projekcie; użyć działającego mechanizmu wdrażania po sprawdzeniu (Pages/Workers/aktualna konfiguracja) |
| LAN | Wbudowany HTTP/WS/API z desktopa, offline |
| Global Live | WebRTC P2P-first + STUN/TURN (coturn); sygnalizacja i kontrola w Supabase/backendzie |
| Rozbudowa skali | SFU/LiveKit dopiero po uzasadniających pomiarach |
| PDF | PDF.js kandydat |
| Wideo/audio | HTML5; natywny adapter, jeśli format/urządzenia tego wymagają |
| Pokazy slajdów | Integracja z zainstalowanymi PowerPoint, OpenOffice/LibreOffice Impress, Keynote tylko na macOS |
| Testy i wydania | Istniejące Playwright, GitHub Actions, nowe testy natywne/obciążeniowe |

Jeśli istniejące CSS oraz komponenty są w strukturze bez React, najpierw przeprowadzić audyt. React nie jest pretekstem do totalnego przepisywania. Wspólne tokeny wizualne, klasy, formularze, menu, dialogi i i18n przenosić selektywnie. Możliwy podział CSS: tokens, base, components, layout, themes, style domenowe. Kod zależny od konkretnych elementów DOM wymaga adaptacji. Nie narzucać Tailwind, jeśli obecny system stylów poprzedniego projektu jest wystarczający.

### 20.3. Decyzja desktopowa: Tauri vs Electron

Tauri wykorzystuje systemowe WebView (Windows WebView2, macOS WKWebView, Linux WebKitGTK), warstwę natywną Rust i kontrolowane IPC/capabilities. Korzyści: niewielki instalator, dobra separacja, systemowe okna i API, wbudowany mechanizm aktualizacji. Ryzyko: różnice WebView, odtwarzanie/streaming, kod natywny do capture/sterowania.

Electron wykorzystuje własny Chromium i Node.js, spójniejszy silnik renderowania między platformami, gotowe mechanizmy przechwytywania ekranów/okien i zarządzanie ekranami; zwykle cięższy instalator i większe zużycie pamięci. Sandbox, context isolation i ograniczony preload/IPC konieczne. Oba rozwiązania mogą współdzielić frontend, kontrolować monitory i lokalne pliki. Oba podlegają ograniczeniom natywnym systemów i Wayland.

**Kryterium wyboru to niezawodność wyświetlania, capture prezentacji, audio, WebRTC, kompatybilność wyjść i koszt utrzymania, nie sam rozmiar instalatora.** Dwa minimalne prototypy porównawcze na tych samych plikach i sprzęcie (rozdz. 26). Nie inicjować produkcyjnego frameworka desktopowego przed weryfikacją. Wspólny model domenowy, frontend i kontrakty nie mogą być silnie przywiązane do konkretnego wrappera.

### 20.4. Przejęcie istniejących projektów

| Element | Plan |
|---|---|
| Panel administratora, wsparcie, ustawienia konta i aplikacji | Przejąć, dostosować nazewnictwo i wyłączyć elementy właściwe tylko poprzedniego projektu |
| Maile i infrastruktura pocztowa | Przejąć kolejkę i system szablonów/powiadomień, konfiguracja ZeptoMail dla nowej domeny, nowe sekrety, zdarzenia rejestracji, resetu, powiadomień; nie wysyłać automatycznych wiadomości do dawnych kont |
| Baza danych, backend, sekrety | Przejąć rozwiązania i procedury, nie dane użytkowników ani stare wartości sekretów; nowe schematy, auth, polityki, migracje i parametry |
| Strona, jej silniki i style | Wykorzystać frontend i logikę odpowiednią dla nowego produktu, Cloudflare jak obecnie, i18n, routing, komponenty i dostępność |
| Testy | Przejąć system Playwright i GitHub Actions, scenariusze dostosować, dokładać testy domenowe/natywne |
| Dokumentacja/screenshot automation | Przejąć istniejący mechanizm selektywnych zrzutów i aktualizacji dokumentacji |
| Realtime i połączenia | Wykorzystać doświadczenia i kod komunikacyjny poprzedniego projektu, dopasować kontrakty do niezależnych wyjść/pilotów i nowych uprawnień |
| Edytor widoków | Wzorzec własna wtyczka do VisioBible Remote API i częściowo Makietka |
| Import pieśni | Wzorzec własny konwerter OS to VB; inne konwertery wspólne adaptery |
| Mapowanie Biblii | Wzorzec własny system planów czytania, po audycie modelu referencji i algorytmów |

Własne projekty to konkretne źródła, nie abstrakcyjne inspiracje. Pierwsze zadanie Codexa powinno zlokalizować ich repozytoria/kod, sprawdzić licencje i zależności, wskazać komponenty do zachowania, adaptacji, zastąpienia i usunięcia. **Kod tych projektów nie został jeszcze zweryfikowany w ramach redakcji dokumentu.** Nie deklarować gotowego przeniesienia. Zmieniać brand, teksty i nazwy tam, gdzie jest to bezpieczne; automatyczne masowe find/replace w kluczach DB, API, adresach, historii migracji lub systemie mailowym może uszkodzić działanie. Osobna mapa zależności i test po każdej zmianie.

## 21. Repozytorium, modele danych i API

### 21.1. Proponowana struktura (dopasować po audycie)

```text
project/
  AGENTS.md
  apps/
    desktop/
    web/
    remote/
    output/
  packages/
    core/
    shared-contracts/
    bible-engine/
    verse-mapping/
    song-engine/
    announcements/
    media-engine/
    resource-library/
    presentation-lists/
    slide-engine/
    template-engine/
    output-studio/
    screen-manager/
    output-manager/
    presentation-runtime/
    import-export/
    sync-engine/
    history-engine/
    shared-ui/
    shared-styles/
  adapters/
    biblequote/
    mysword/
    opensong/
    visiobible/
    powerpoint/
    impress/
    keynote/
    pdf/
    media/
    obs/
  services/
    local-api/
    local-websocket/
    cloud-api/
    cloud-sync/
    signaling/
    media-distribution/
  infra/
    production/
    staging/
    migrations/
  tests/
    unit/
    integration/
    e2e/
    native/
    performance/
    screenshots/
  docs/
    PRODUCT_AND_ARCHITECTURE.md
    DECISIONS.md
    ROADMAP.md
    STATUS.md
    AUDIT.md
    TEST_MATRIX.md
    RUNBOOK.md
    tasks/
```

Nie tworzyć pustej rozbudowanej struktury wyłącznie dlatego, że istnieje na schemacie. Moduły dopasować do realnego kodu; utrzymać odpowiedzialności oraz granice zależności. Adapter zależy od domeny, nie odwrotnie. Kluczowe modele i kontrakty w core/shared-contracts. Pliki infrastruktury nie zawierają rzeczywistych sekretów. Repozytorium może zachować działające nazwy katalogów poprzedniego projektu po planowym refaktorze.

### 21.2. Główne encje

| Domena | Modele (roboczo) |
|---|---|
| Lokalność i konto | Installation, Device, User, PersonalWorkspace, AccountSettings, DeviceSettings |
| Katalog i zasoby | Resource, ResourceVersion, ResourceInstallation, ResourceEntitlement, ResourceLicense, ResourcePackage |
| Biblia | BibleEdition, BibleBook, BibleChapter, BibleVerse, LogicalVerse, VerseMapping, VerseMappingVersion, BibleSelection, CoupledEditionSet |
| Pieśni | Songbook, Song (songbookId, numer, metadane), SongVersion (language, order, title), SongSection (position, type, number, name), SongSectionText (sectionId, versionId, text, chordAnchors), SongMetadata |
| Ogłoszenia | Announcement (richTextDocument, status, revision), AnnouncementCategory |
| Multimedia | MediaAsset (checksum, originalFile, storageClass, size, mediaType), MediaFolder (maxDepth=1), MediaMetadata, MediaPlaybackState, MediaSource, MediaAdapter, ViewAsset |
| Plany | PresentationList, PresentationListItem (typed reference + konfiguracja), PresentationListCategory |
| Widoki | ViewDefinition, ViewRevision, ModeConfiguration, CommonLayer, ConditionalLayer, ViewElement, DataBinding, ElementStyle, Animation, CouplingGroup, ViewProfile |
| Wyjścia | PresentationOutput, OutputEndpoint, OutputAssignment, OutputGroup, OutputState, OutputContent, OutputSettings |
| Piloty i sesje | RemoteDefinition, RemoteCapabilities, PairingCode, AccessGrant, RemoteConnection, LiveSession, TransportConnection |
| Synchronizacja | SyncPolicy, SyncRecord, SyncVersion, SyncBaseVersion, SyncConflict, TransferJob, Tombstone |
| Historia | PresentationSession, PresentationEvent, PresentationSnapshot, ContentChangeHistory (lokalna, ograniczona retencją i licencją) |

Używać trwałych stabilnych identyfikatorów, jawnych metadanych wersji i źródła, walidacji schematu oraz migracji. Relacje w SQLite/PostgreSQL powinny uniemożliwiać nieprawidłowe zależności, np. więcej niż cztery wersje językowe utworu czy edycję chronionej treści przez niedozwolone API. Typ nazwy w edytorze użytkownika nie musi odpowiadać nazwie tabeli. Baza nie ma przechowywać całych filmów. Uzgodnić usuwanie i zależności; przy usunięciu assetu plan musi pokazać brak, nie wskazywać losowego pliku.

### 21.3. Przykładowe API i kanały

Nazwy robocze, dopracować po audycie Realtime poprzedniego projektu. Local API i Cloud API mają zgodną semantykę, ale inne mechanizmy transportu i autoryzacji.

```text
GET  /api/v1/views
GET  /api/v1/outputs
POST /api/v1/outputs/{id}/commands
GET  /api/v1/presentation-lists
GET  /api/v1/resources
POST /api/v1/pairing/claim
POST /api/v1/access/revoke
GET  /api/v1/assets/{id}      # tylko dozwolony plik/fragment, Range jeśli potrzebne
GET  /output/{outputId}
GET  /output/{outputId}/preview
GET  /remote/{pilotId}
WS   /ws/session/{sessionId}  # autoryzowane zdarzenia/snapshoty/polecenia
WS   /ws/output/{outputId}
```

Wymagania: typowane/versionowane schematy komend, błędy przewidywalne, reconnect, autoryzacja każdego polecenia, ograniczenie scope po stronie serwera, odróżnienie preview/live, rewizja stanu i idempotencja, lekki handshake, sygnalizacja WebRTC tylko pomiędzy uczestnikami tej samej autoryzowanej sesji. Supabase Realtime kanały prywatne/odpowiednie polityki, nie broadcast całej bazy. Publiczne strony odbiorcze nie zawierają kluczy service-role, sekretów TURN czy plików innych kont. Ochrona kompatybilności desktopa z nowym backendem podczas aktualizacji (wersjonowanie API i rollout).

## 22. Bezpieczeństwo i prywatność

- Role administratora tylko dla autora/obsługi administracyjnej; użytkownik posiada własne konto i własne instalacje. Nie implementować współdzielenia bibliotek poprzez role członków zespołu. Uprawnienia pilotów oddzielnie od kont.
- RLS, oddzielne klucze i ścieżki, test poziomego dostępu pomiędzy kontami; autoryzacja repozytoriów i instalacji, tokeny sesyjne ograniczone zakresem. Sekrety tylko po stronie zaufanych usług/bezpiecznym magazynie, nie w repozytorium, frontendzie ani promptach Codexa. Oddzielny staging i produkcja. Rotacja starych kluczy przy migracji.
- Bezpieczne parowanie i kontrola prób, możliwość unieważnienia, brak dostępu na podstawie ID, widoczna lista połączeń, minimalny scope. TURN z krótkotrwałymi poświadczeniami i limitami; nie zamieniać go w otwarty relay HTTP/UDP.
- Lokalny host dostępny w uzasadnionych interfejsach (localhost i jawny LAN); nie wystawiać DB ani danych całego dysku, blokować path traversal, CORS/origin odpowiednio ograniczone. Lokalna sieć nie jest automatycznie zaufana. Weryfikacja secure context, TLS/HTTPS, firewalla, CORS i mieszanej treści przed wyborem mechanizmu LAN.
- Walidacja plików (rozszerzenie nie wystarcza), parserów XML/ZIP bez external entity i z limitami ekspansji, rozmiar, ścieżki, formaty, brak uruchamiania makr/skryptów i niezaufanego HTML. Rich text sanitizowany, brak dowolnego JS/CSS z danych. Otwieranie zewnętrznego pakietu w trybie read-only i zgodnie z mechanizmami bezpieczeństwa OS/Office; nie wymagać wyłączania antywirusów czy zabezpieczeń.
- Oddzielenie rendererów od uprzywilejowanego procesu desktop (capabilities Tauri lub sandbox/context isolation/preload w Electron). Endpoint publiczny i karty bez uprawnień do plików/uruchamiania procesów. Przechwytywanie wyłącznie dozwolonego okna prezentacji, uprawnienie na żądanie, nie nagrywać całego pulpitu w tle.
- Ochrona bibliotek według rozdz. 19; polityki prywatności, informacje o telemetrii/monitoringu i warunki udostępniania adekwatne do nowego projektu. Nie przenosić ani nie ujawniać prywatnych danych starego projektu. Nie logować tekstów licencjonowanych, pełnych kodów, URL-i z tokenami i kluczy. Minimalizacja retencji i możliwość ręcznego czyszczenia historii.
- Kopie zapasowe, odtwarzanie, usuwanie zgodne z przyjętymi zasadami; rozdzielić kopie kodu/konfiguracji od danych osobowych. Nie deklarować absolutnej ochrony treści wyświetlanych. Wydać aplikację bez płatnych podpisów zgodnie z decyzją autora; integralność aktualizacji sprawdzana kryptograficznie, odpowiednie instrukcje dla zaufanego źródła pobrania.

## 23. Wymagania niefunkcjonalne i mechanizmy automatyczne

1. **Niezawodność:** offline, reconnect, brak przejęcia fokusu ekranu, rozpoznanie braku danych, zasobu/mapowania/warstwy, możliwości audio/video i programu zewnętrznego. W trakcie nabożeństwa nie restartować aplikacji, nie wdrażać wymuszonych migracji, nie przerywać runtime synchronizacją.
2. **Wydajność:** szybkość wyszukiwania po dużej bibliotece, podgląd z rzeczywistym layoutem, wiele monitorów, optymalizacja kompozycji i powtórne użycie źródeł mediów, pomiary na typowych starszych komputerach, brak zbędnych kopii i transferu. Nie gwarantować niezmierzonego FPS/latencji.
3. **UX:** operator koncentruje się na treści, nie na technologiach transportu. Wyraźne tryby i focus, klawiatura i szybka nawigacja, komunikaty w odpowiednich miejscach, spójne style, responsywny pilot, dostępność, i18n (wykorzystać istniejący system językowy), brak dekoracyjnego nadmiaru.
4. **Automatyzacja:** wykrywanie ekranów, silników, plików, możliwości urządzeń, wybieranie transportu, start/stop strumienia przy aktywnych odbiorcach, dostosowanie jakości, odzyskanie połączenia, porządkowanie temp/cache. Autoryzowany upload tylko wybranych danych, automatyczny sync/retry, wykrycie konfliktu i jawny wybór. Wymagane manualne decyzje o licencjach, publikacji, destrukcyjnych migracjach, konfliktach i Enter pozostają jawne.
5. **Konserwacja:** migracje z testem, wersjonowane modele i natywny format, monitoring, rotacja logów, backup z testem odtworzenia, testy E2E i platformowe, możliwość rollback/forward fix, dokumentacja generowana razem z produktem.
6. **Koszty:** prostota i obecna infrastruktura. Nie kupować mocniejszego VPS ani płatnego certyfikatu przed uzasadnieniem i zmianą decyzji autora.

---

# CZĘŚĆ VI. INFRASTRUKTURA, WYDANIA I ROZWÓJ

## 24. Infrastruktura i środowiska prod/staging

### 24.1. Obecny VPS — pomiar dostarczony przez autora

Serwer KVM x86_64, AMD EPYC Processor (with IBPB), 4 vCPU, 7,8 GiB RAM (Docker limit 7,755 GiB), 4 GiB swap; partycja główna ~96 GiB, około 22 GiB użyte i 75 GiB dostępne. W dniu 15.12.2026 przy działającym poprzednim projekcie: RAM 3,9 GiB użyte i 3,8 GiB dostępne, swap 512 KiB, load 1,25 / 0,80 / 0,70. Próbka vmstat 1 10: CPU idle około 91% średnio, chwilami 77–97%, wa/st 0 w tym krótkim pomiarze. Nie jest to pomiar maksymalnego niedzielnego obciążenia ani przepustowości VPS. Stan hipernadzorcy/CPU może zmieniać się wraz z innymi klientami dostawcy.

| Grupa usług z docker stats | RAM (MiB, przybliżony) |
|---|---:|
| Supabase: edge functions, storage, pooler, meta, auth, rest, envoy, db, studio, imgproxy, realtime | 1829 |
| Portainer | 24 |
| SearXNG | 455 |
| Poprzedni projekt: Question Finder | 54 |
| Poprzedni projekt: Lead Finder | 103 |
| Poprzedni projekt: Market Semantic | 626 |
| Wszystkie wymienione kontenery | 3091 |

Usługi SearXNG, Question Finder, Lead Finder, Market Semantic zużywały razem ~1239 MiB. Jeśli nie są potrzebne nowemu projektowi ani innym usługom, po audycie zależności można je wyłączyć. Teoretyczny zapas po zwolnieniu ~1,2 GiB to około 5 GiB dostępnej pamięci przy porównywalnym obciążeniu; nie jest to gwarancja na przyszłość. Pomiary Docker to chwilowe zużycie, NET I/O jest licznikiem kumulowanym i może obejmować ruch wewnętrzny, nie miarą chwilowego transferu zewnętrznego. Nie sumować wyświetlanych limitów pamięci kontenerów jako rezerwacji RAM.

Obecny VPS zostawiamy. Brak danych o realnym gwarantowanym łączu i miesięcznej puli transferu; sprawdzić plan dostawcy i pomierzyć. Nie generować testów nasycenia na działającej produkcji bez uzgodnionego okna. Frontend na Cloudflare zgodnie z poprzednim projektem; nie umieszczać renderowania ani kodowania na VPS.

### 24.2. Obciążenie TURN i alternatywy

Przy 15 zborach i 2 odbiorcach Global na zbór, bitrate 4 Mb/s, jeżeli wszystkie relacje są bezpośrednio P2P, VPS nie przesyła strumienia (jedynie sygnalizacja/dane). Jeżeli całość będzie relayowana przez coturn, przy założeniu pojedynczej drogi relay na relację: około 120 Mb/s przychodzące i 120 Mb/s wychodzące, przed doliczeniem audio/narzutu i sytuacji wielokrotnego relay. Przy SFU 15 strumieni nadawanych raz: ok. 60 Mb/s przychodzące i 120 Mb/s wychodzące. SFU bez transkodowania jest routerem strumieni; nie oznacza zerowego zużycia CPU/RAM. W TURN istotne pakiety/s, łącze, UDP vs TCP/TLS, bufory i liczba połączeń; nie określać dokładnego procentu CPU bez pomiaru.

Przykładowe 4 Mb/s = 1,8 GB/h na odbiorcę, 15 minut = 450 MB. Dla 30 odbiorców 15 minut około 13,5 GB egress, jeśli wszyscy przechodzą przez TURN, plus podobny ingress; w najgorszym równoczesnym momencie nadal ok. 120 Mb/s. 2 Mb/s to 60 Mb/s dla 30 odbiorców; 15 Mb/s (4K) to 450 Mb/s. Są to scenariusze obliczeniowe, nie obietnica osiągów. Zbory w okolicy rozpoczynają nabożeństwa w podobnych godzinach, projektować pod peak, nie średnią tygodnia. OBS lokalny/LAN, piloty i treści tekstowe nie potrzebują tego strumienia.

coturn: kontrola maksymalnego ruchu per sesja, połączeń/użytkownika i łącznej puli (np. max-bps, total-quota, user-quota, bps-capacity; jednostki i działanie zweryfikować w wersji wdrożonej). Krótkie tymczasowe dane uwierzytelniające, ograniczenie nadużyć i połączeń, preferencja P2P, adaptacyjny bitrate, automatyczne wyłączanie zbędnych transmisji. Docker/Cgroups CPU i RAM jako dodatkowa izolacja, nie jedyny limit sieci. Dobór limitów po benchmarku. Domyślna propozycja 720p, opcja 1080p i wyższe dopiero po pomiarach. Na awaryjnym łączu komunikat o degradacji jakości/rozłączeniu.

Priorytet zasobów: baza, auth i komunikacja sterowania (w tym piloty); potem dynamiczny Global; później sync dużych plików i pomocnicze zadania. W razie przeciążenia ograniczyć transfer sync, bitrate i liczbę relay; nie blokować pracy lokalnej. Nie zmniejszać jakości zwykłego tekstu poprzez obniżanie jakości całego widoku (HTML działa niezależnie). Automatyczne monitorowanie i ostrzeganie o ryzyku, możliwość ręcznej administracyjnej interwencji.

### 24.3. Docelowy podział

Cloudflare: strona główna, statyczny web/PWA, globalne renderery, piloty, frontend admina i pomocy. Wykorzystać istniejący pipeline poprzedniego projektu z izolacją projektów/testów. Desktop zawiera lokalne kopie zasobów frontendu dla offline i LAN.

VPS: Supabase self-host/Auth/PostgreSQL/Storage/Realtime, Caddy/aktualny routing, API, funkcje, kolejka poczty i wsparcie, sygnalizacja i coturn, metryki, dystrybucja manifestu aktualizacji (pliki instalatorów mogą być publikowane na serwerze lub odpowiednim publicznym magazynie/release, po audycie kosztów). Nie trzymać na VPS procesów renderowania/transkodowania, nagrywania multimediów, CI kompilacji desktopa ani niepotrzebnych usług starego projektu.

Produkcja zawsze dostępna. **Środowisko testowe uruchamiane automatycznie na czas aktywnych prac/testów, wyłączane gdy niepotrzebne.** Testowy frontend w odrębnej przestrzeni wdrożeń/domenie, dostęp ograniczony np. Cloudflare Access lub równoważne uwierzytelnienie. Nie publiczna beta. Odrębne instancje/usługi lub w sposób sprawdzony odizolowany backend testowy, oddzielna baza, Auth, buckety, Realtime, endpointy, klucze, tokeny i dane. Same różne adresy URL na wspólnej produkcyjnej bazie nie stanowią środowisk testowych. Przykład test.nazwa.app, oddzielne adresy API i updater. Nie kopiować rzeczywistych danych klientów; odtwarzać strukturę z migracji i syntetycznych fixture. Wspólne fizyczne zasoby VPS tylko z limitami i bez zakłócania prod. Jeśli pełne staging nie mieści się w RAM, uruchamiać zależnie od zadania (np. testy integracyjne w CI, staging backend w oknie prac). Nie zakładać, że dwa pełne Supabase i TURN zawsze jednocześnie zmieszczą się z rezerwą.

### 24.4. Automatyczny monitoring i administracja

Panel admina na wzór poprzedniego projektu: konta nowego projektu (nie cudze dane bez potrzeby), status usług, katalog autora i entitlement, limity, stan Storage, dotychczasowe i chwilowe zajęcie dysku (globalna pula), CPU/RAM, swap/IO, throughput i błędy, sesje prezentacyjne, liczba P2P/TURN (bez zbędnych treści), relay/egress, kolejki maili i sync, status wydania i środowiska, stan certyfikatów TLS/semaforów wdrożenia. Źródła metryk początkowo lekkie, nie uruchamiać rozbudowanego stosu telemetrycznego bez potrzeby. Alerty przy przekroczeniu budżetu; automatyczne rotacje logów, cleanup temp, backupy, expiracja nieaktywnych sesji/tokenów, wstrzymywanie niekrytycznych zadań, wznawianie transferu, healthcheck, standardowy restart uszkodzonej usługi bez kasowania danych i bez pętli restartów. Backupy i odtworzenie testować, nie zostawiać tylko niezweryfikowanego dumpa na tym samym dysku.

## 25. CI/CD, dystrybucja, dokumentacja i aktualizacje

### 25.1. Workflow

Dwie linie: prywatny staging i publiczna produkcja. Propozycja techniczna branch develop (lub PR branch z deploy preview) → main. Każde zadanie ma własny branch/PR, testy, raport i review; main chroniony przed niezatwierdzonymi zmianami. Zmiana trafia na testy, weryfikacja funkcjonalna, dopiero jawne zatwierdzenie autora/merge lub tag wydania uruchamia automatyczny pipeline produkcyjny. Nie publikować publicznej wersji beta. Testowe aplikacje desktopowe są prywatnymi artefaktami CI z innym app ID, osobną bazą lokalną, innymi endpointami i kanałem aktualizacji; nie aktualizować stabilnej aplikacji do wersji testowej.

```text
branch zadania → unit/lint/typecheck → integracja → e2e/screenshot
    → staging na żądanie → test i akceptacja
    → merge/release na main
    → przygotuj artefakty web/desktop + sprawdź migracje i backup
    → wszystkie wymagane buildy/testy poprawne
    → kontrolowany deploy produkcji + manifest wersji
    → healthcheck + test dymny + alert / plan naprawy
```

Automatyczne: uruchomienie/zatrzymanie staging, wdrożenia testowe, migracje, dane fixture, testy, budowa web/desktop na runnerach CI, publikacja odpowiednich plików i metadanych, zrzuty, informacje o wydaniu, healthchecks i powiadomienia. Jawny gate na publikację prod, nie każda zmiana develop automatycznie wypuszcza wydanie do użytkowników. Jeżeli tylko frontend publicznej strony się zmieni, można nie budować nowego desktopa, pod warunkiem że rozdział wersji i kompatybilność są jawne (do decyzji pipeline).

Wersjonować aplikację, schemat DB, API, definicje widoków i format wymiany. Build z tym samym ustalonym commitem/tagiem i zablokowanymi zależnościami; metadane i sumy kontrolne instalatorów od wersji. CI buduje Windows, macOS (Intel/Apple Silicon) i Linux dla zweryfikowanych architektur. GitHub Actions + odpowiednie runner Windows/macOS/Linux; wykorzystać aktualne mechanizmy poprzedniego projektu, możliwość prywatnych artefaktów. Nie zużywać VPS na kompilację i e2e. Sprawdzić dostępne darmowe minuty/limity przed rozbudową CI, optymalizować testy selektywne. Nie publikować sekretnych logów ani testowych danych.

### 25.2. Podpisy i dystrybucja — decyzja kosztowa

**Nie kupujemy płatnych podpisów kodu, w tym członkostwa Apple za 99 USD rocznie.** Aplikacja adresowana początkowo do małej grupy, autor godzi się na konieczność czytelnej instalacji z zaufanej strony.

| Platforma | Kierunek |
|---|---|
| Windows | Własny EXE/MSI, bez zaufanego certyfikatu OS; może wywoływać SmartScreen lub blokadę administratora |
| Microsoft Store | Opcja, bezpłatna rejestracja i podpisywanie MSIX przez Store po spełnieniu wymagań; sprawdzić pakowanie, kompatybilność natywnych funkcji i procedurę publikacji; nie automatycznie podpisuje niezależny EXE/MSI |
| macOS | DMG/app z podpisem ad-hoc (w szczególności Apple Silicon), bez notaryzacji/Developer ID; Gatekeeper może wymagać świadomej zgody, niektóre urządzenia zarządzane nie dopuszczą instalacji |
| Linux | AppImage/DEB lub odpowiednia paczka, za darmo |
| Web/PWA | HTTPS i standardowe mechanizmy strony/aplikacji |

Na stronie automatyczne wskazanie sugerowanej platformy i architektury z możliwością wyboru ręcznego. Jasna instrukcja instalacji z oficjalnej zaufanej domeny, dokładne sumy kontrolne i informacja o podpisach. Nigdy nie zalecać wyłączania antywirusa, Gatekeeper globalnie ani mechanizmów bezpieczeństwa. Koszt, procedura, ostrzeżenia i dystrybucja Store zweryfikować przed rzeczywistym wydaniem; nie zakładać automatycznej akceptacji sklepu.

**Podpis aktualizacji** to oddzielna funkcja, nie płatny OS certyfikat. Jeśli Tauri: darmowa para kluczy aktualizatora, klucz publiczny w aplikacji, prywatny w ograniczonym sekrecie CI + oddzielna chroniona kopia. Jeśli Electron: dobrać podpisany manifest i mechanizm weryfikacji aktualizacji, także dla niepodpisanego systemowo instalatora; nie przyjmować niezweryfikowanej aktualizacji. Rozdzielne klucze produkcji/testów; test integralności przed instalacją. Manifest wersji, kanał stable i endpointy pobrań; przy sklepie aktualizuje mechanizm sklepu. Użytkownik przy internetowym starcie dostaje informację o nowej wersji, opcje aktualizuj/później; aplikacja nigdy nie przerywa aktywnej prezentacji, nie wymaga internetu do zwykłego otwarcia. Instalacja aktualizacji nie usuwa magazynu/bazy; migracja i możliwość odzyskania danych po niepowodzeniu muszą być przetestowane.

### 25.3. Testy i automatyczne zrzuty

Przejąć istniejący system poprzedniego projektu, który uruchamia Playwright, loguje się na konto testowe, przechodzi scenariusze i robi zrzuty do dokumentacji. Nie zastępować go ręcznymi zrzutami. Automatyczna mapa scenariusz → widok → pliki screenshotów; po zmianie konkretnej funkcji uruchomić odpowiedni zestaw, porównać, zaktualizować konkretne zrzuty, możliwość ręcznego zlecenia ponownego wygenerowania. Deterministyczne fixture, ustalony viewport/locale/fonty/stan, bez danych rzeczywistych, tokenów i prywatnych zawartości.

Testy webowe: wyszukiwanie, edycja, klawisze, podgląd/live, katalog, warianty, pilot, połączenia, sync, brakujące dane, autoryzacja, responsive, screenshot regression. Desktop ma wspólny frontend, lecz sam Playwright nie zweryfikuje natywnego wyświetlania, rzeczywistej topologii monitorów, capture i audio. Wydzielić natywny smoke test, test integracji przez IPC i runner/realny sprzęt. Strategia screenshotów desktopowych: web z fiksturą tych samych stanów dla wspólnego interfejsu; zrzuty natywne dla różnic platformowych i okien/instalacji przy użyciu odpowiedniego mechanizmu testowego po POC (nie przypadkowe zrzuty całego pulpitu). Utrwalić tylko potrzebne zrzuty z testowych danych. Nie obiecywać, że zautomatyzowane CI zastąpi wszystkie próby na rzeczywistym sprzęcie.

Produkcję chronić gate: poprawny lint/typecheck, testy domeny, integracja/API/bezpieczeństwo, E2E, smoke właściwych formatów/platform, poprawne artefakty i migracje. Przy awarii nie aktualizować manifestu na niedostępne pliki, nie uruchamiać destrukcyjnej migracji bez sprawdzonej odwracalności/planów naprawy. Deploy stopniowy, zachowanie kompatybilności starszych desktopów, alarm po błędzie.

## 26. Etap zerowy — audyt i testy wykonalności

Przed zbudowaniem pełnego produktu przeprowadzić małe prototypy; zaliczenie wymaga raportu z testów realnych plików/sprzętu i parametrów, nie samego istnienia API w dokumentacji. Przykładowa macierz (wszystkie pozycje są do audytu, nie potwierdzoną implementacją):

| Priorytet | Eksperyment | Wynik do udokumentowania |
|---|---|---|
| Krytyczny | Tauri vs Electron: jeden panel + 3–4 okna widoków | Wykrycie monitorów, przypisanie, pełny ekran, focus, hotplug, 1–n ekranów, RAM/CPU/GPU, OS Intel/ARM, Wayland/X11 |
| Krytyczny | PowerPoint Windows, PowerPoint macOS, Impress na obsługiwanych systemach, Keynote macOS | Otwórz bez zmiany pliku, nextEffect, back, automatic timing, animacje, Morph/efekty jeśli silnik obsługuje, embedded media, fonty, brak przejmowania operatora, przechwycenie okna, zakończenie, odmowa przy braku silnika |
| Krytyczny | Blok multimediów: pokaz i film w prostokącie, OBS | Skalowanie, kadrowanie, overlay przezroczysty, różne rozdzielczości, audio, CEF, brak UI operatora |
| Krytyczny | P2P/TURN | Film lokalny bez bucketa; remote na innym internecie przez link, dwa routery, CGNAT, UDP blokowane, TURN/TLS, automatyczny fallback/reconnect, autoryzacja i cofnięcie dostępu, adaptacja |
| Krytyczny | Wydajność przesyłania | 15/30/50 nadawców w oddzielnych sesjach z 1–3 odbiorcami, bezpośrednie i wymuszone relay, włączanie równocześnie, przejście na 720p, CPU/RAM/pps/egress/ingress, stabilność Supabase, oddzielnie latency, dropped frames, zmiana pozycji, prawe podglądy; pomiar poza szczytem produkcji lub w kontrolowanym środowisku |
| Wysoki | Pliki i audio | HTTP Range, lokalny video/audio, dozwolone formaty i kodeki, sprzętowe decode/encode, wybór outputu audio, echo/duplikacja, dryft, niezależny stan dwóch filmów jeśli wspierany |
| Wysoki | LAN offline | Uruchom bez internetu i konta, serwer lokalny, pilot i odbiornik przeglądarkowy (również OBS), secure context, firewall, IPv4/IPv6, bez zbędnych uprawnień |
| Wysoki | Import i mapowanie Biblii | Rzeczywiste BibleQuote, MySword, przykłady 1:1, split, merge, approximate, unresolved; ręczna korekta, dowolny członek sprzężenia, piąty samodzielny, brak jednego/kompaktowanie |
| Wysoki | Import śpiewników | OS to VB, realne pliki OpenSong/VisioBible, rozwinięcie sekwencji, numeracja i 1 śpiewnik na pieśń, wersje/tytuły, brak tłumaczenia części |
| Wysoki | Fabric/renderer i pola | 10 warstw + wspólna, pełne sprzężenie i rozpięcie, przykład 2/4, zmiana slotów, ostrzeżenie min/max, różne proporcje, proporcje ogłoszeń, screenshot na różnych WebView |
| Wysoki | Sync i Storage | Local vs cloud, offline, zależności, upload dużego pliku i wznowienie, trzy wybory konfliktu, quota konta/global, rozłącz/ponownie włącz, web/desktop |
| Wysoki | Zasoby autora | Umowy/licencje, entitlement, ukrycie i wymuszenie eksportu/edycji, cache, revocation, offline, ochrona i atrybucje, wyciek przez backup/logi/history/pilot |
| Średni | Wydania desktopowe | Prywatne i stabilne artefakty, instalacja bez zaufanego certyfikatu, ad-hoc, MSIX, aktualizacja podpisanym manifestem, rollback/migracje |
| Średni | Wydajność VPS i staging | Zasoby po usunięciu usług poprzedniego projektu, faktyczne łącze i quota, limity coturn, brak wpływu staging na prod, monitoring, recovery |

Wymagane metryki: CPU całego hosta i kontenerów, available RAM, swap/IO/steal, bitrate i pps, liczba P2P vs TURN, packet loss, RTT, FPS, czas konfiguracji, dropped frames, czas reakcji na polecenie i jakość obrazu. Jeżeli scenariusz nie działa, nie zastępować go niejawnie inną funkcją; raport, ograniczenie udostępnionych platform/formatów lub jawna decyzja autora. Wydajność przy realnej, skokowej liczbie sesji decyduje o limitach; SFU tylko jeśli uzasadnione. Ustalić minimalne wymagania sprzętowe dopiero po pomiarach. Dokumentować zakres oficjalnie obsługiwanych kombinacji i odróżniać wynik testu od aspiracji.

## 27. Plan przejścia z poprzedniego projektu i organizacja pracy

### 27.1. Etap logistyczny — przed implementacją

1. Wybrać nazwę (sprawdzenie dostępności partii nazw i domen .app, odrzuconych wariantów nie powtarzać, nie przyjmować braku znaku towarowego bez weryfikacji).
2. Kupić wybraną domenę po potwierdzeniu przez autora; nie rejestrować cudzych znaków ani uruchamiać wydatków bez decyzji. Utworzyć konfigurację nowej domeny w Cloudflare.
3. Wystąpić do ZeptoMail o dodanie/zweryfikowanie nowej domeny do maili transakcyjnych (rejestracja, potwierdzenie, reset, powiadomienia i pomoc). Wykorzystać istniejące konto/usługę i system mailowy poprzedniego projektu o ile dozwolone, ale nowe wartości sekretów, nowe szablony/branding/domeny wysyłkowe. Zweryfikować DNS SPF/DKIM/DMARC i warunki dostawcy, callbacki/reset links, adres nadawcy, kolejkę oraz środowisko testowe bez wysyłki do osób trzecich. Nie zakładać automatycznej akceptacji przez dostawcę.
4. Ustalić ostateczną nazwę repozytorium, domeny i mapę adresów produkcji/testów; zaplanować nowe ID aplikacji (staging i prod) oraz wersje.

### 27.2. Audyt Codex — bez wdrażania

Po wyborze nazwy/domeny udostępnić Codexowi właściwe repozytoria i kod projektów autora: poprzedni projekt, wtyczka VisioBible Remote API, Makietka, OS to VB, system planów czytania Biblii. Nazwy/URL repozytoriów poza znanym poprzednim projektem trzeba potwierdzić. Nie udostępniać zbędnych sekretów produkcyjnych, zrzutów danych użytkowników ani uprawnień wdrażania na tym etapie.

Zadania audytu wykonywać niezależnie:
- **A1** inwentaryzacja poprzedniego projektu: moduły, frontend/CSS/i18n, auth, ustawienia, admin, wsparcie, poczta, realtime, testy, screenshot, routing, CI, schemat DB i licencje zależności; mapa zachowaj/adaptuj/usuń.
- **A2** audyt serwera: usługi Docker, wolumeny, DB, backup, konfiguracja Caddy/Cloudflare, DNS, maile, GitHub Actions, deployment, sekrety (nazwy i sposób zarządzania, bez wypisywania wartości), monitoring i zależności.
- **A3** audyt edytora i Makietki: model Fabric, serializacja, algorytmy dopasowania, fonty, pozycjonowanie i bindingi; ocena wykorzystania istniejącego kodu.
- **A4** audyt konwertera OS to VB i planów czytania: formaty, przykłady, mapowania, typowe błędy, możliwości reuse. Testy na reprezentatywnych plikach bez nieuprawnionego publikowania tekstów.
- **A5** audyt technologiczny POC z rozdz. 26 oraz podsumowanie architektoniczne. Każdy prototyp oddzielny, w izolowanym środowisku, nie na produkcji.

### 27.3. Kopia kodu, wyłączenie i przejęcie infrastruktury

Autor zamierza zamknąć poprzedni projekt natychmiast po przygotowaniu, bez okresu przejściowego i bez przenoszenia kont lub materiałów klientów. Nie dokonywać automatycznego, nieodwracalnego usunięcia przez samo uruchomienie audytu. Najpierw ukończyć inwentaryzację, przygotować plan i **zabezpieczyć kod/konfigurację**. Dozwolone działania techniczne zrealizować w jawnie zatwierdzonym oknie migracji. Kwestie obowiązków związanych z danymi użytkowników, usuwaniem i retencją sprawdzić osobno przed operacją; niniejsza specyfikacja nie rozstrzyga prawnego dopuszczalnego terminu zamknięcia.

Checklist:
- lokalna zapasowa kopia repozytorium wraz z historią Git, tagami i potrzebnymi artefaktami (np. clone --mirror/bundle, później test odczytu), ewentualnie bezpieczne archiwum kodu; źródła autorskich narzędzi zabezpieczyć osobno. Nie mieszać kopii kodu z bazą użytkowników.
- Kopia konfiguracji technicznej, manifestów Docker, migracji, routingu, DNS, workflow, szablonów maili, listy sekretów i procedur. Wrażliwe pliki przechowywać szyfrowane, poza repo; nie publikować tokenów.
- Zatwierdzony plan postępowania z dawną bazą, plikami, logami i backupami; autor nie potrzebuje danych klienta nowego projektu. Nie importować ich. Nie pozostawić równoległych backupów danych osobowych bez podstawy/ustalonej retencji; zrealizować zatwierdzone usuwanie i udokumentować jego zakres.
- Wyłączyć publiczny dostęp poprzedniego projektu, zatrzymać stare deploymenty, worker/cron/webhooki, pocztę i zadania, które mogłyby dalej korzystać z dawnych kont. Sprawdzić, które komponenty są współdzielone z innymi własnymi usługami przed ich zatrzymaniem. Nie wyłączyć całego VPS bez potrzeby.
- Po potwierdzeniu kopii kodu i zgodności z polityką usuwania: usunąć stare dane, odciąć stare API/Auth/Storage, rozdzielić produkcję i staging nowej aplikacji, utworzyć czysty schemat i nową tożsamość produktową. Nie odtwarzać bazy poprzedniego projektu jako danych nowej aplikacji.
- Dostosować Cloudflare (DNS, deployment, domeny, maintenance/access, test domain, TLS), GitHub (repozytorium lub nowa gałąź/projekt po decyzji, ochrony gałęzi, GitHub Actions, secrets o nowych wartościach), Caddy i routing, Supabase, ZeptoMail i adresy callback. Rotacja starych kluczy, cofnięcie zbędnych dostępów.
- Zachować działające własne rozwiązania tam, gdzie można bezpiecznie zmienić nazewnictwo i parametry; usunąć silniki quizów, marketplace, wyszukiwarek pytań/leadów i inne elementy niepotrzebne dopiero po sprawdzeniu ich zależności. Nie usuwać przypadkowo współdzielonych komponentów admin/mail/test/hosting.
- Uruchomić testowe środowisko nowego projektu, healthcheck i smoke, potem prod na nowej domenie dopiero po gotowości. Stara domena nie powinna bez wyjaśnienia przekierowywać użytkowników poprzedniego projektu do niepowiązanego systemu; zatwierdzić jej dalszy status. Nie deklarować, że nowy produkt to migracja klientów z poprzedniego.

### 27.4. Jak podpiąć Codexa i podzielić rozmowy

Codex Cloud: w interfejsie desktop/web utworzyć środowisko kodowania, połączyć GitHub i wybrać właściwe repozytoria, przygotować zależności i zweryfikować test bazowy, zapisać/opublikować konfigurację środowiska; następne zadania uruchamiać na wybranym środowisku. Dla pracy lokalnej można użyć Codex desktop/CLI na kopii roboczej. Dodatkowy zwykły connector GitHub wystarcza do odczytu i researchu, ale nie zastępuje przygotowanego środowiska kodowania i testów. Oficjalny przewodnik: https://help.openai.com/en/articles/20001545-using-codex-cloud. Nie nadawać szerokich praw do produkcyjnego VPS/Cloudflare/GitHuba bez potrzeby. Dostęp do usługi wymagający autoryzacji właściciela przygotować w stosownym etapie. Nie przenosić sekretów do historii czatu.

**Jedna obszerna specyfikacja, wiele małych zadań i rozmów.** Po zakończeniu zadania stan pracy utrwalamy w repo, a nie tylko w konwersacji. Dokument ten skopiować pod `docs/PRODUCT_AND_ARCHITECTURE.md` bez konieczności wklejania go w każdy prompt. Stworzyć krótki `AGENTS.md` dla Codexa (źródła dokumentacji, polecenia testowe i zakazy), `docs/ROADMAP.md`, `docs/DECISIONS.md` (ADR), `docs/STATUS.md` i osobne karty `docs/tasks/<id>-<slug>.md`.

Każda karta zadania zawiera: ID i cel, kluczowe rozdziały specyfikacji, zależności, pliki/zakres, co poza zakresem, kroki, testy i kryteria akceptacji, ryzyka, wynik i handoff. Po zakończeniu: commit w osobnym branchu/PR, raport zmian, wyniki testów, wskazanie otwartych problemów, aktualizacja STATUS i decyzji. Nie polegać na pamięci Codexa między rozmowami ani na zmianach niezatwierdzonych w osobnym środowisku. Rozpoczynać nowe zadanie od przeczytania tylko odpowiednich rozdziałów i aktualnego statusu. Problemy wymagające decyzji wracają do autora; nie zmieniać samodzielnie wymagań. Przykład promptu:

```text
Zadanie A1 — audyt komponentów poprzedniego projektu.
Przeczytaj AGENTS.md (jeśli jest), docs/PRODUCT_AND_ARCHITECTURE.md
(rozdz. 20.4, 27.2) oraz bieżący status. Tylko analiza repozytorium,
bez zmian produkcyjnych i bez odczytywania wartości sekretów.
Przygotuj docs/tasks/A1-audyt.md: mapa modułów, zależności,
propozycje zachowania/adaptacji/usunięcia, ryzyka, testy i kolejne
małe zadania. Nie wdrażaj nowych funkcji. Zapisz rezultat w branchu/PR.
```

### 27.5. Etapy wykonania po audycie

Każdy z poniższych etapów dzielimy dalej na małe zadania (np. pojedynczy model, adapter, sceneria testowa lub fragment UI). Nie zlecać Codexowi implementacji całego etapu monolitycznie. Implementacja kolejnych modułów po przyjęciu odpowiedniego POC i zależności; etapy mogą się przeplatać w kontrolowany sposób.

| Etap | Zakres | Kryterium ukończenia |
|---|---|---|
| 0. Nazwa i środowisko | nazwa, zakup domeny, ZeptoMail, repozytoria/bezpieczny dostęp Codexa | wybrana nazwa/domena, wnioski pocztowe i mapa środowisk |
| A. Audyty i prototypy | A1–A5, porównanie Tauri/Electron, testy sprzętu, prezentacji i sieci | raporty, wybór techniczny i lista ryzyk/ograniczeń |
| B. Migracja infrastruktury | bezpieczna kopia kodu, zamknięcie poprzedniego projektu zgodnie z decyzją autora, osobna czysta prod/staging, routing i rebrand | zweryfikowane archiwum, odseparowane środowiska, test bazowy |
| C. Fundament | modele, SQLite, migracje, adaptery FS, shared UI/CSS, Local API/WS, upr. i test runner | desktop offline uruchamia się bez konta; Web niezależnie |
| D. Runtime i widoki | niezależne outputy, preview/live, przypisywanie ekranów, renderer i 10+1 warstw, sprzęganie | działający pokaz danych testowych na wielu ekranach |
| E. Biblia | import, biblioteka, wyszukiwanie, zestaw sprzężony i mapowanie, warianty | 1–4, piąty samodzielny, dowolny członek zestawu, brak danych i overflow |
| F. Śpiewniki | Zasoby własne, edytor pieśni, wersje/części, import/eksport, akordy w uzasadnionym zakresie | prawidłowy porządek, brakujące tłumaczenia, odczyt/edycja własnych |
| G. Ogłoszenia i multimedia | rich text, folder Local/Cloud, audio/video, PDF, adaptery pokazów, transport media | odtworzenie lokalnego filmu i animowanego pokazu, sterowanie |
| H. Plany i ergonomia | lewy panel, pozycje i zależności, skróty, karty, lokalna historia | sprawna praca przygotowanie→Enter i szybka nawigacja |
| I. LAN/Global/OBS/pilot | parowanie, autoryzacja, endpointy, P2P/TURN, source OBS, testy reconnect | niezależne źródła, płynna sesja z urządzeń, Global z pliku lokalnego |
| J. Konta, synch., licencje | adaptacja auth/admin/mail/support, własne dane, Sync Center, konflikty, katalog autora po zgodach | selektywny sync offline/online i chroniony katalog zgodny z licencjami |
| K. Stabilizacja i wydanie | automatyzacja, screenshots, pomoc, instalatory, aktualizacje, load tests, monitoring | prywatne testy realnych nabożeństw, gotowa wersja stable |

Fundament i runtime przetestować na syntetycznych danych przed inwestowaniem w rozbudowane biblioteki. Katalog autora nie może zablokować realizacji własnych importów; publikujemy oficjalne zasoby dopiero po prawach. CI/CD, admin/wsparcie i testy mają działać przyrostowo wcześniej, nie dopiero ostatni tydzień. Zmianę frameworka/transportu wprowadzać zgodnie z decyzją ADR i testami regresji.

## 28. Kryteria akceptacji produktu i pozostałe decyzje

### 28.1. Scenariusze E2E

- Desktop bez logowania odłącza internet, importuje własną Biblię i śpiewnik, tworzy plan, przypisuje projektor i udostępnia widok/pilot LAN; nadal działa bez Supabase.
- Operator ma 50 przekładów, zestaw czterech, steruje dowolnym członkiem; brak przekładu 3 kompaktuje 1,2,4 i aktywuje warstwę 3. Piąty spoza zestawu daje jeden. Biblioteka nie jest ograniczona liczbą slotów. Konfiguracje 2/4 układają pola różnie dla dwóch widoków.
- Pieśń z trzema językami i stałą kolejnością, jedna część ma tylko dwa. Wyświetlana jest jedna część, z dwoma wersjami, poprzedni/następny tekst poprawny, refren skopiowany na właściwą pozycję. Numer niezależny od sortowania. Edytor własnego śpiewnika działa; zasób autora nie ma edycji/eksportu/kopii nawet poza UI.
- Kreacja widoku 4K i transparentnego OBS, jedna wspólna + do 10 warunkowych, jedna aktywna; pole sprzężone zachowuje wszystkie właściwości, rozpięcie pozwala zmieniać osobno; brak warstwy nie włącza innego wariantu; zbyt długi zakres pokazuje operatorowi konkretny problem.
- Strzałki prawo/lewo zmieniają sekcję, góra/dół tylko podgląd, Enter terminalny publikuje; Shift+strzałka wybiera zakres tylko Biblii, Ctrl/Cmd+strzałka publikuje kolejny materiał. Zamrożony/wyczerniony widok nie reaguje, ponowne sprzężenie pokazuje obecny payload.
- PDF, wideo, audio i animowany pokaz odtwarzane bez konwersji źródła, gość przez pilot klika kolejną stronę/animację, zgodny zainstalowany silnik; brak silnika daje jawny komunikat. Audio z odpowiedniego urządzenia, OBS lokalny nie obciąża Global.
- Global wyświetla lokalny film bez trwałego uploadu do Storage, P2P jeśli możliwe, relay jeśli trzeba; zanik internetu nie zatrzymuje kabla/LAN. Odebranie uprawnienia kończy dostęp. Podglądy nie mnożą strumieni bez potrzeby.
- Web i desktop po wyłączeniu sync rozwijają się samodzielnie, włączenie wyrównuje nowe/zmienione obiekty i oferuje trzy możliwości konfliktu. Folder lokalny nie pojawia się bez jawnego sync, brakująca zależność planu widoczna. 5 GB dotyczy binariów, nie historii czy tekstu.
- Autor może dodać do katalogu wyłącznie licencjonowane wersje, dostęp według umowy; ograniczenie eksportu i edycji potwierdzone testem backendu. Brak absolutnego DRM komunikowany uczciwie; chronione dane nie wyciekają poprzez podgląd/backup/logi.
- Osobny staging na żądanie, automatyczne Playwright/screenshoty, wydanie po zatwierdzeniu, nowe pliki na stronie, stabilna aktualizacja z autoryzowanego źródła bez przerywania nabożeństwa, odzyskanie kopii. Panel monitoruje szczytową liczbę połączeń i limity.

### 28.2. Kwestie rzeczywiście otwarte

- Nazwa/domena i konfiguracja poczty, status starej domeny, konkretne repozytoria źródłowe.
- Wyboru desktopa Tauri/Electron, zakres OS/wersji i minimalne wymagania sprzętowe po POC; test konkretnych engine adapterów, kodeków, audio, secure context LAN, Wayland i macOS.
- Szczegółowy kontrakt algorytmu mapowania i etykiety statusów, konwersja importowej struktury pieśni, dokładna lista formatów import/eksport, uzupełnianie braków, sposób obsługi akordów i transpozycji, zgodność fontów.
- Szczegółowe skróty i opcja dwukliku w planie, czy folder planu dynamicznie odświeża zawartość, opcje bogatego formatowania ogłoszenia, konkretna retencja; podstawowe decyzje zapisane w rozdz. 3–9 i 18 nie są otwarte ponownie.
- Lista pól dodatkowych i UI reguł pustych warstw, selektywne sprzężenie opcjonalne, sposób zachowania audio przy freeze/blank, mierzenie i skalowanie tekstu w rendererze.
- Bezpieczna długość/zakres kodów Global, szczegółowe presety pilota, mechanizm transportu lokalnych statycznych assetów do Global, synchronizacja A/V. LiveKit tylko ewentualnie po benchmarku.
- Rzeczywiste limity serwera, transferu i kodeków, globalna pula dysku, metryki i polityka logów/backupów, izolacja prywatnego staging na posiadanym VPS. Wszystko po testach, bez sztywnych obietnic wydajności.
- Dokładny zakres licencji poszczególnych zasobów i ochrona techniczna, wariant offline/online; licencje wymagają zgód posiadaczy praw przed udostępnieniem.
- Dobór wersjonowanego formatu danych i migracji; szczegóły MSIX/dystrybucji ad-hoc, kluczy aktualizatora oraz kompatybilności starych klientów.
- Szczegółowy interfejs mobilny na tabletach i przyszłe opcjonalne dodatki — telefon nadal przede wszystkim pilot.

### 28.3. Wybrane źródła techniczne do audytu

To wskazówki do rozpoczęcia prototypów, nie potwierdzenie integracji ani prawa do konkretnego zasobu:
- Tauri Architecture i window API: https://v2.tauri.app/concept/architecture/ oraz https://v2.tauri.app/reference/javascript/api/namespacewindow/
- Tauri Updater / macOS ad-hoc: https://v2.tauri.app/plugin/updater/ oraz https://v2.tauri.app/distribute/sign/macos/
- Electron screen i desktopCapturer: https://www.electronjs.org/docs/latest/api/screen oraz https://www.electronjs.org/docs/latest/api/desktop-capturer
- PowerPoint read-only/pokaz: https://learn.microsoft.com/en-us/office/vba/api/powerpoint.presentations.open oraz https://learn.microsoft.com/en-us/office/vba/api/powerpoint.slideshowsettings.run
- Impress XSlideShowController: https://api.libreoffice.org/docs/idl/ref/interfacecom_1_1sun_1_1star_1_1presentation_1_1XSlideShowController.html
- Keynote pokaz w oknie: https://support.apple.com/guide/keynote/play-a-presentation-tan72233051/mac
- PDF.js: https://mozilla.github.io/pdf.js/
- WebRTC/STUN/TURN: https://webrtc.org/getting-started/turn-server i https://github.com/coturn/coturn
- Pomiary i opcjonalne SFU: https://docs.livekit.io/transport/self-hosting/benchmark/ oraz https://docs.livekit.io/reference/internals/livekit-sfu/
- Cloudflare statyczny frontend: https://developers.cloudflare.com/pages/
- Microsoft Store/podpisy: https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options
- Codex Cloud: https://help.openai.com/en/articles/20001545-using-codex-cloud

## Zasada końcowa

Budujemy jedno spójne środowisko operatorskie, które jest wygodne już bez konta i bez internetu. Każdy zbór hostuje własną prezentację na komputerze operatora; istniejąca centralna infrastruktura dostarcza frontend, tożsamość, katalog, synchronizację i połączenia Global z możliwie małym obciążeniem. Widoki reagują na rodzaj i dostępność danych, a nie na konkretne nazwy języków. Pełne prawa do treści, jawne decyzje operatora, niezawodność i automatyzacja są równie ważne jak nowoczesny wygląd. Rozwój krokami, ze stanem zapisanym w repozytorium, pozwala prowadzić osobne rozmowy Codex bez utraty kontekstu.

**Koniec specyfikacji 1.6.**
