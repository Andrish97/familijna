# Porządki: zbędne, stare, usunięte i zmienione

Zlecenie właściciela 2026-12-19 po znalezieniu kilku pozostałości naraz (stara kolejka maili, dwa pliki kluczy, nieaktualne dokumenty). Celem jest stan, w którym każdy dokument opisuje to, co działa dziś, a historia jest tylko w dziennikach. [Stan](../STAN.md) · [Plan](../PLAN.md) · [Rejestr decyzji](../decyzje/README.md)

## Zasady

- **Jedno źródło prawdy.** Każda informacja jest w jednym miejscu, reszta do niej odsyła. Dokumenty opisują stan obecny. Przebieg i dowody trafiają do [dziennika](../DZIENNIK.md), a operacje do prywatnego dziennika operacyjnego serwera.
- **Decyzje.** Zastąpiona albo odrzucona decyzja zostaje w rejestrze jako jedna linia ze wskazaniem następcy, a jej plik dostaje na górze notkę „zastąpiona przez …” albo „odrzucona, zob. …”. Decyzja zmieniona później przez właściciela dostaje poprawkę w miejscu z datą, a nie dopisek gdzieś indziej.
- **Usuwanie z dowodem.** Przed usunięciem pliku, kodu, operacji, workflow, sekretu albo zasobu Cloudflare trzeba sprawdzić, że nic go nie używa (wyszukiwanie w obu repozytoriach, listy operacji, logi). Po usunięciu CI ma być zielone, a przy zmianach serwera także `check`. Każde usunięcie ma krótki wpis w dzienniku. Dane produkcji usuwa się tylko z kopią (`migrate` albo `backup`).
- **Małymi krokami.** Jedna grupa naraz. Commit z opisem, co usunięto i dlaczego.

## Lista do zrobienia

### 1. Decyzje (verseon, `docs/verseon/decyzje`)

- ADR-001 (zastąpiona) i ADR-011 (odrzucona): notka na górze pliku, w rejestrze jedna linia z następcą (ADR-006 i ADR-007, ADR-018). Usunąć odwołania do nich z bieżących dokumentów, z wyjątkiem samego rejestru.
- Przejrzeć wszystkie ADR pod kątem późniejszych zmian właściciela, których nie wpisano w miejscu. Znane przypadki:
  - ADR-014: „adresy instalatorów przy pierwszym wydaniu” zastąpione poleceniem działającego pobierania (2026-12-18) i decyzją o instalatorach bez płatnego podpisu (2026-12-18);
  - ADR-017: zalążek z kodami w przeglądarce zastąpiony funkcją serwera (zrobione); sprawdzić, czy opis „Wykonanie” nie ma sprzeczności;
  - ADR-019: odwołania do tabeli `projects` i mostu `projects.*` w innych dokumentach;
  - ADR-020: „włączany jawnie” zastąpione ustawieniem z domyślnym „pytaj” (wpisane); sprawdzić resztę pliku i `silniki.md`;
  - ADR-013: po zasadzie testów na żywym systemie ([plan](../PLAN.md)) dopisać, jak testy na żywym systemie mają się do silnika testów.
- Rejestr: statusy i daty zgodne z plikami, kolumna „Odpowiedzialny” zgodna z rzeczywistością.

### 2. Dokumenty projektu (verseon)

- `STAN.md` (ponad 20 tysięcy znaków): zostawić tylko otwarte kroki i krótki stan środowisk; zamknięte kroki 1–8 przenieść do dziennika jako jeden wpis z odnośnikami.
- `silniki.md`: usunąć opisy rzeczy, których już nie ma (pętla zwrotna logowania z ADR-011, projekty, zalążki zastąpione właściwym kodem); każde polecenie z tabeli sprawdzić uruchomieniem.
- `etapy/00-przejscie.md`, `01-baza.md`, `01-inwentaryzacja.md`, `A-audyty.md`: etapy zamknięte. Zostają jako archiwum z notką na górze; usunąć z nich instrukcje, które dziś wprowadzałyby w błąd.
- `README.md`: tabela pytań bez odsyłania do zamkniętych etapów jako instrukcji.
- Specyfikacja jest w dwóch różnych wersjach: `docs/specyfikacja-oprogramowania-prezentacyjnego-v1.6.md` w verseon i `docs/verseon/specyfikacja-v1.6.md` w serwerze. Porównać, zostawić jedną kopię (z uzupełnieniami właściciela) i w drugim miejscu odnośnik.

### 3. Dokumenty serwera (verseon-server, prywatne)

- `README.md`: stan z 2026-12-16 (poczta „zablokowana do weryfikacji ZeptoMail”, rejestracja zamknięta) zastąpić krótkim, aktualnym stanem albo odnośnikiem do `operacje.md`.
- `wlasciciel.md`: usunąć zrobione czynności, zostawić otwarte.
- `poczta.md`: scalić z `operacje.md` i usunąć.
- `AGENTS.md` i `CLAUDE.md` różnią się treścią: jedna treść dla wszystkich agentów.
- `migracja.md` zostaje dziennikiem; bez instrukcji, które powinny być w `operacje.md`.

### 4. Kod i infrastruktura

- Stara kolejka poczty w bazie: `verseon/auth/queue.sql` (`verseon.mail_queue`, `mail_queue_pick/mark`), `auth/mail-hook.sql` (`enqueue_auth`), `auth/check.sql`, zadanie CI „izolowana próba Auth” testujące tę ścieżkę (`auth/compose.yaml`), nakładanie `mail-hook.sql` przy każdym starcie w `vps.sh`, martwa tabela na produkcji (usunąć z kopią). Sprawdzić, czy `auth/accounts.sql` jest jeszcze potrzebny.
- Operacje VPS: porównać listę w `verseon-vps.yml`, `ops/verseon-ops-root` i `ops/install.sh` z rzeczywistym użyciem; nieużywane usunąć ze wszystkich trzech list.
- Sekrety na serwerze: lista plików w `/srv/verseon*/secrets` porównana z tym, co czytają `compose.yaml` i `vps.sh`; nieczytane usunąć (bez wypisywania wartości).
- Cloudflare: Workery, aplikacje Access, rekordy DNS i reguły bez właściciela w kodzie (`names.mjs`, `panels.mjs`, `cloudflare.mjs`).
- GitHub: nieużywane workflow usuwamy razem z ich przebiegami (zasada z CLAUDE.md), stare gałęzie zdalne i przeterminowane artefakty.
- Kod aplikacji: nieużywane eksporty, komponenty, ikony i klucze tłumaczeń (wyszukiwanie odwołań plus `npm run typecheck`, `lint`, e2e); zalążki z danymi testowymi, które mają zostać, oznaczone jako takie w kodzie i w `STAN.md`.

## Kolejność

Najpierw testy na żywym systemie z [planu](../PLAN.md), bo bez nich usuwanie jest ryzykowne. Potem kolejno: 4 (kod i infrastruktura, od starej kolejki poczty), 1 (decyzje), 2 i 3 (dokumenty). Na końcu przegląd całości: wyszukiwanie słów „dawny”, „stary”, „zalążek”, „tymczasowo”, „TODO” w obu repozytoriach i decyzja dla każdego trafienia.

## Odbiór

Każda pozycja z listy odhaczona w tym pliku z commitem i wpisem w dzienniku. Na koniec `python3 docs/verseon/sprawdz.py`, CI obu repozytoriów i `check` zielone, a w dokumentach nie ma opisów rzeczy, których nie ma w kodzie ani na serwerze.
