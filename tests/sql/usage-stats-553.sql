-- Migracja 553: statystyki Wskazówek i stron. Uruchomienie: lokalna baza wg
-- docs/sql/local-db.md (schema.sql bez 553), potem z katalogu repo:
--   psql ... -d fam -f tests/sql/usage-stats-553.sql
\set ON_ERROR_STOP 1
begin;
\ir ../../supabase/migrations/2026-12-04_553_usage_stats.sql
insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-0000000553a1', 'reader@test.local'),
  ('00000000-0000-4000-8000-0000000553a2', 'excluded@test.local');
insert into public.profiles(id, username, email) values
  ('00000000-0000-4000-8000-0000000553a1', 'reader553', 'reader@test.local'),
  ('00000000-0000-4000-8000-0000000553a2', 'excluded553', 'excluded@test.local');
insert into public.stats_excluded_users(user_id) values ('00000000-0000-4000-8000-0000000553a2');

-- anon: zapis, złe dane odrzucone, e2e pomijane, brak odczytu tabel i statystyk
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$
declare r jsonb;
begin
  r := public.manual_log('view', 'toc', 'visitorAAAA1', 'pl');
  if r <> '{"ok": true}'::jsonb then raise exception 'view anon: %', r; end if;
  perform public.manual_log('view', '7', 'visitorAAAA1', 'pl');
  perform public.manual_log('view', '7', 'visitorAAAA1', 'pl');
  perform public.manual_log('entry', 'games', 'visitorAAAA1', 'pl');
  perform public.manual_log('search', 'empty', 'visitorAAAA1', 'pl');
  perform public.manual_log('zoom', '7', 'visitorAAAA1', 'xx');
  r := public.manual_log('view', '7.3', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'zły rozdział: %', r; end if;
  r := public.manual_log('entry', 'evil', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'zła strona: %', r; end if;
  r := public.manual_log('search', 'jak grać', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'fraza zamiast wyniku: %', r; end if;
  r := public.manual_log('view', '1', 'bad id!');
  if r ->> 'error' <> 'invalid' then raise exception 'zły visitor: %', r; end if;
  r := public.manual_log('view', '1', 'e2e-testvisitor');
  if not (r ->> 'skipped')::boolean then raise exception 'e2e nie pominięty: %', r; end if;
end $$;
do $$ begin
  perform 1 from public.manual_daily; raise exception 'anon widzi manual_daily';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform 1 from public.manual_readers; raise exception 'anon widzi manual_readers';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.get_admin_manual_stats(); raise exception 'anon ma statystyki Wskazówek';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.get_admin_page_usage(); raise exception 'anon ma statystyki stron';
exception when insufficient_privilege then null; end $$;
reset role;

-- zalogowany: czytelnik z kontem; ping zapisuje stronę raz dziennie (tylko widoczna karta)
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000553a1', false);
do $$ begin
  perform public.manual_log('view', '9', 'visitorBBBB2', 'uk');
  perform public.manual_log('search', 'pick', 'visitorBBBB2', 'uk');
  perform public.site_activity_ping(gen_random_uuid(), 'games', null, true);
  perform public.site_activity_ping(gen_random_uuid(), 'games', null, true);
  perform public.site_activity_ping(gen_random_uuid(), 'manual', null, true);
  perform public.site_activity_ping(gen_random_uuid(), 'editor', null, false);
end $$;
do $$ begin
  perform 1 from public.site_page_days; raise exception 'zalogowany widzi site_page_days';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.get_admin_page_usage(); raise exception 'zalogowany ma statystyki stron';
exception when insufficient_privilege then null; end $$;
reset role;

-- wykluczony: nic nie zapisuje we Wskazówkach, strona liczona w tabeli, ale nie w statystyce
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000553a2', false);
do $$
declare r jsonb;
begin
  r := public.manual_log('view', '9', 'visitorCCCC3', 'pl');
  if not (r ->> 'skipped')::boolean then raise exception 'wykluczony nie pominięty: %', r; end if;
  perform public.site_activity_ping(gen_random_uuid(), 'games', null, true);
end $$;
reset role;

-- limit dzienny na przeglądarkę
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$
declare r jsonb; i int;
begin
  for i in 1..300 loop perform public.manual_log('view', '2', 'visitorDDDD4'); end loop;
  r := public.manual_log('view', '2', 'visitorDDDD4');
  if r ->> 'error' <> 'rate_limited' then raise exception 'brak limitu: %', r; end if;
end $$;
reset role;

-- statystyki (service_role)
set role service_role;
do $$
declare s jsonb; p jsonb; k jsonb;
begin
  s := public.get_admin_manual_stats();
  if (s #>> '{readers,today}')::int <> 3 then raise exception 'czytelnicy dziś: %', s -> 'readers'; end if;
  if (s #>> '{readers,logged_in_30d}')::int <> 1 then raise exception 'z kontem: %', s -> 'readers'; end if;
  if (s #>> '{readers,uk_30d}')::int <> 1 then raise exception 'uk: %', s -> 'readers'; end if;
  if (s #>> '{totals,view,today}')::int <> 304 then raise exception 'otwarcia: %', s -> 'totals'; end if;
  if (s #>> '{totals,entry,last_30d}')::int <> 1 then raise exception 'wejścia: %', s -> 'totals'; end if;
  select x into k from jsonb_array_elements(s -> 'keys') x where x ->> 'kind' = 'view' and x ->> 'key' = '7';
  if (k ->> 'last_30d')::int <> 2 then raise exception 'rozdział 7: %', k; end if;
  if jsonb_array_length(s -> 'daily') <> 14 then raise exception 'trend: %', s -> 'daily'; end if;
  if (s -> 'daily' -> 13 ->> 'readers')::int <> 3 then raise exception 'trend dziś: %', s -> 'daily' -> 13; end if;

  p := public.get_admin_page_usage();
  if (p #>> '{people,today}')::int <> 1 then raise exception 'osoby: %', p -> 'people'; end if;
  if jsonb_array_length(p -> 'pages') <> 2 then raise exception 'strony (bez niewidocznej karty): %', p -> 'pages'; end if;
  select x into k from jsonb_array_elements(p -> 'pages') x where x ->> 'page' = 'games';
  if (k ->> 'today')::int <> 1 or (k ->> 'person_days_30d')::int <> 1 then raise exception 'games: %', k; end if;
end $$;
reset role;

rollback;
\echo 'usage-stats-553: OK'
