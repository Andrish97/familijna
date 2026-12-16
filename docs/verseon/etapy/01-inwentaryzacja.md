# VO-009 · inwentaryzacja poprzedniego projektu

[Baza pracy](01-baza.md) · [Silniki pracy](../silniki.md) · [ADR-007](../decyzje/007-czysty-start.md)

Źródło: rewizja `eeb2337f` tego repozytorium (aplikacja web, testy, funkcje Supabase). Komponenty serwerowe z prywatnego archiwum opisuje prywatny dziennik pod tym samym VO. Decyzje: **przeniesione**, **wzorzec na później** (z etapem) albo **pominięte** (funkcja dawnego produktu bez odpowiednika w specyfikacji 1.6).

## Przeniesione

| Element | Gdzie teraz | Zmiany |
|---|---|---|
| Style: tokeny, baza, komponenty, układ, narzędzia | `packages/shared-styles/src` | Usunięte odwołania do dawnych dokumentów. Warstwy CSS bez zmian |
| Ikony SVG: akcje, komunikacja, urządzenia, edycja, edytor, pliki, języki, media, nawigacja, udostępnianie | `packages/shared-styles/icons` + `icons.json` | 105 plików. Pominięte kategorie gier i ankiet |
| Wolne kroje pisma z licencjami | `packages/fonts` | Zastąpione zestawem edytora Makietka: 55 krojów z paczek @fontsource, skrypt odtwarzania, test licencji |
| Tłumaczenia pl, en, uk (mechanizm) | `packages/i18n` | Mechanizm w TypeScript. Klucze dawnych ekranów nie wracają, każdy widok dodaje swoje |
| Playwright e2e z blokadą sieci | `tests/e2e` | TypeScript, projekty `site` i `web` |
| Automat zrzutów: mapa scen, tryb zmian, języki, urządzenia, galeria | `tests/screens` | Sceny w `scenes.ts`, `--changed` względem `origin/main` |
| Kontrola dokumentacji i CI z ograniczonymi uprawnieniami | `docs/verseon/sprawdz.py`, `.github/workflows` | Nowe workflowy CI i wydania |

## Do przeniesienia teraz (decyzja właściciela 2026-12-16)

Same style tych elementów są już w `packages/shared-styles`, ale ich działanie zostało w archiwum. Przenosimy je do nowego pakietu `packages/shared-ui` (React, te same klasy CSS), z testami i sceną zrzutów.

| Element w archiwum | Co robi | Stan |
|---|---|---|
| `modal.js`, `modal-sheet.js` | Okno modalne, na telefonie arkusz od dołu, fokus, Escape, warstwy | zrobione (VO-020): `Modal`, `DialogProvider` |
| `ui-select.js` | Własna lista rozwijana zamiast natywnej, klawiatura, pozycja przy brzegu okna | zrobione (VO-020): `Select` |
| `toggle-group.js`, przełączniki i pola wyboru | Własne przełączniki i grupy opcji | zrobione (VO-020): `ToggleGroup`, `Checkbox` |
| `tabs.js`, `split-tabs.js`, `popover.js`, `tooltips.js`, `toast.js`, `drawer.js` | Zakładki, menu, podpowiedzi, powiadomienia, szuflada | zrobione (VO-020): `Tabs`, `Menu`, `TooltipLayer`, `ToastProvider`, `Drawer`; `split-tabs` z edytorem |
| `device-guard.js`, `page-overlay.js`, `blocking-screen.js` | Kontrola rozmiaru okna (min. 980×580 dla ekranów roboczych), „Za małe okno” / „Obróć urządzenie” | zrobione (VO-020): `WindowGuard`, `BlockingScreen`, okno desktopu min. 980×580 |
| `fit-row.js`, `ui-metrics.js`, `list-search.js`, `list-filter.js`, `scroll-fade.js` | Dopasowanie tekstu, odstępy wyskakujących elementów, wyszukiwanie i filtr list | częściowo (VO-020): `SearchField`, odstępy w `position.ts`; dopasowanie tekstu i filtry z listami |
| `translation/translation.js` | Przełącznik języka, zapamiętany wybór, sekcje słownika, tłumaczenie atrybutów | częściowo (VO-020): przełącznik, zapamiętany wybór, `?lang`; tłumaczenie atrybutów z ekranami |
| Skrzynka testowa i konta e2e (`e2e-lease.js`, `e2e-api.js`, odbiór poczty, `mailbox.js`) | Konta i maile testowe zakładane i sprzątane automatycznie, reguły poczty w Cloudflare | do zrobienia, w uproszczonej formie (tylko maile konta) |

## Pozostałe w archiwum (pełny przegląd 2026-12-16)

| Element | Do czego w VerseOn | Kiedy |
|---|---|---|
| `web/login` (logowanie, potwierdzenie, reset hasła), `web/account` (konto, usunięcie) | Ekrany konta | z kontami (J), po shared-ui |
| `web/maintenance`, `maintenance.yml`, `maintenance-bypass.js` | Przerwa techniczna z przełącznikiem w KV (przestrzeń KV już istnieje) | z panelem admina |
| `web/privacy`, `web/404.html` | Polityka prywatności, strona błędu | przed premierą |
| `web/manual` + `scripts/manual/*` | Silnik podręcznika: rozdziały, wyszukiwanie, zrzuty pl/en/uk | po zrzutach desktopu |
| `scripts/css-dead.cjs`, `css-audit.mjs` | Wykrywanie martwych klas CSS w CI | z shared-ui |
| `scripts/i18n-unused.mjs`, `i18n-prune.mjs` | Nieużywane i brakujące klucze tłumaczeń w CI | z tłumaczeniami |
| `scripts/app-icons.cjs` | Ikony aplikacji z jednego SVG (desktop, web, admin) | z identyfikacją wizualną |
| `scripts/screens/compare.cjs`, `audit-layout.cjs`, `check-keyboard.cjs`, `perf.cjs` | Porównanie zrzutów, audyt układu i klawiatury, pomiar wydajności | z automatem stagingu |
| `lighthouse.yml`, `lighthouse-run.cjs` | Pomiar wydajności i dostępności strony | przed premierą |
| `vendor-updates.yml`, `vendor-update.mjs` | Cotygodniowe aktualizacje zależności z testami | wkrótce (w formie npm) |
| `db-read.yml`, `scripts/db-read/*` | Odczyt bazy dla agenta: tylko SELECT, tylko liczby i daty | z panelem admina |
| `sql-gate.sh`, `tests/sql/abuse-probes.sql` | Bramka SQL: sondy nadużyć i krzyżowej autoryzacji przed migracją produkcji | z pierwszymi tabelami użytkowników |
| `cloudflare-token-check.yml` | Kontrola ważności tokenu Cloudflare | wkrótce |
| `security-headers.js`, `rate-limit.js`, `turnstile.js` (Worker) | Nagłówki, limity, ochrona rejestracji przed botami | z kontami |
| `mail-document.js`, `html-to-text.js`, szablony maili | Wygląd maili konta pl/en/uk | z pocztą |
| `security-warning.js` | Ostrzeżenie w konsoli przed wklejaniem kodu (self-XSS) | zrobione (VO-020): `consoleWarning` |
| `wake-prompt.js`, `keep-awake.*` | Blokada wygaszania ekranu na telefonach i tabletach (pilot, odbiorniki) | I |
| `image-viewer.js`, `file-picker.js`, `color-picker.js`, `empty-state.js`, `scroll-fade.js`, `swipe.js`, `pinch-zoom.js` | Elementy interfejsu | shared-ui (empty-state, scroll-fade), reszta z edytorem |

Pominięte dodatkowo: wsparcie „postaw kawę”, dziennik sesji gry, oceny aplikacji, push, PWA i service worker, lead-finder, generator gier, czat AI, MCP, dźwięki gry.

## Wzorce na później

| Element w archiwum | Do czego | Etap |
|---|---|---|
| `web/shared/js/core/auth.js`, `supabase.js`, `guest-mode.js` | Logowanie i praca bez konta | J, z VO-015 |
| `realtime-socket-close.js`, `direct-retry-backoff.js`, `network-probe.js`, `keep-alive.js` | Odporność połączeń, wznowienie po zerwaniu | I |
| `device-code.js`, `device-lease.js`, `device-guard.js`, `qr-code.js` | Parowanie pilota i odbiorników | I |
| `fullscreen.js`, `tv-layout.js`, `geometry.js` | Okna wyjść | D |
| `text-import.js`, `base-transfer-format.js` | Import treści | E–F |
| `supabase/functions/_shared/mail-providers.ts`, `send-mail`, `mail-worker` | Poczta ZeptoMail, kolejka już jest w verseon-server | po odpowiedzi Zoho |
| `delete-account`, `storage-cleanup` | Usuwanie konta i porządki w Storage | J |
| `tests/unit`, `tests/sql` (wzorce testów RLS) | Testy uprawnień w bazie | J |
| `web/shared/themes`, `display-themes` | Motywy widoków | D |

## Pominięte

Gry i ich edytory, ankiety, buzzer, logotypy i ich edytor, rynek treści, wyszukiwarka leadów, semantyczne wyszukiwanie rynku, czat AI, generator gier, MCP dawnego produktu, push, treść podręcznika dawnych ekranów (mechanizm podręcznika ze zrzutami wraca dla nowych ekranów), migracje bazy dawnego produktu (594 pliki), workery Cloudflare dawnych domen. Nie wnoszą funkcji opisanych w specyfikacji 1.6. W razie potrzeby zostają w historii Git.

## Zależności i licencje

Nowa przestrzeń robocza używa React, Vite, Electron, electron-builder, esbuild, Vitest, Playwright, ESLint i TypeScript. Licencje: MIT, poza Playwright i TypeScript (Apache 2.0). Kroje: SIL OFL 1.1, Roboto Slab na Apache 2.0. Ikony i style to kod własny poprzedniego projektu. `npm audit` zgłasza ostrzeżenia w narzędziach pakowania (tar, glob, minimatch w łańcuchu electron-builder). Nie trafiają do paczki aplikacji. Sprawdzamy je przy aktualizacji electron-builder.
