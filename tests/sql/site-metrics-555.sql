-- Migracja 555: strony (urządzenie, ładowanie, błędy), źródło nowych, frazy bez wyników,
-- logowanie i goście, rodzaje gier. Lokalna baza wg docs/sql/local-db.md (schema.sql bez 553–555):
--   psql ... -d fam -f tests/sql/site-metrics-555.sql
\set ON_ERROR_STOP 1
begin;
\ir ../../supabase/migrations/2026-12-04_553_usage_stats.sql
\ir ../../supabase/migrations/2026-12-05_555_site_metrics_people.sql
insert into auth.users(id, email, created_at) values
  ('00000000-0000-4000-8000-0000000555a1', 'a@test.local', now() - interval '3 days'),
  ('00000000-0000-4000-8000-0000000555a2', 'g@test.local', now() - interval '5 days'),
  ('00000000-0000-4000-8000-0000000555a3', 'x@test.local', now() - interval '5 days'),
  ('00000000-0000-4000-8000-0000000555a4', 'old@test.local', now() - interval '40 days');
insert into public.profiles(id, username, email, created_at, is_guest) values
  ('00000000-0000-4000-8000-0000000555a1', 'nowa555', 'a@test.local', now() - interval '3 days', false),
  ('00000000-0000-4000-8000-0000000555a2', 'gosc555', 'g@test.local', now() - interval '5 days', false),
  ('00000000-0000-4000-8000-0000000555a3', 'wyk555', 'x@test.local', now() - interval '5 days', false),
  ('00000000-0000-4000-8000-0000000555a4', 'stara555', 'old@test.local', now() - interval '40 days', false);
insert into auth.identities(user_id, provider, created_at) values
  ('00000000-0000-4000-8000-0000000555a1', 'google', now() - interval '3 days'),
  ('00000000-0000-4000-8000-0000000555a2', 'email', now() - interval '4 days'),  -- gość → konto po dniu
  ('00000000-0000-4000-8000-0000000555a4', 'email', now() - interval '40 days');
insert into public.stats_excluded_users(user_id) values ('00000000-0000-4000-8000-0000000555a3');

-- anon: zapis metryk, odrzucanie złych danych, frazy bez wyników
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$
declare r jsonb;
begin
  r := public.site_metric_log('load', 'games', 'phone', 'le1500', 'visitorAAAA1');
  if r <> '{"ok": true}'::jsonb then raise exception 'load: %', r; end if;
  perform public.site_metric_log('load', 'games', 'phone', 'le3000', 'visitorAAAA1');
  perform public.site_metric_log('fail', 'games', 'phone', 'toast', 'visitorAAAA1');
  perform public.site_metric_log('load', 'manual', 'desktop', 'le500', 'visitorBBBB2');
  r := public.site_metric_log('load', 'evil', 'phone', 'le500', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'zła strona: %', r; end if;
  r := public.site_metric_log('fail', 'games', 'phone', 'TypeError', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'błąd skryptu przyjęty: %', r; end if;
  r := public.site_metric_log('load', 'games', 'fridge', 'le500', 'visitorAAAA1');
  if r ->> 'error' <> 'invalid' then raise exception 'złe urządzenie: %', r; end if;
  r := public.site_metric_log('load', 'games', 'phone', 'le500', 'e2e-visitor1');
  if not (r ->> 'skipped')::boolean then raise exception 'e2e: %', r; end if;
  -- frazy: tylko przy braku wyników, normalizacja, bez e-maili i numerów
  perform public.manual_log('search', 'empty', 'visitorAAAA1', 'pl', '  Jak  DODAĆ drużynę ');
  perform public.manual_log('search', 'empty', 'visitorBBBB2', 'pl', 'jak dodać drużynę');
  perform public.manual_log('search', 'empty', 'visitorAAAA1', 'pl', 'jan@kowalski.pl');
  perform public.manual_log('search', 'empty', 'visitorAAAA1', 'pl', 'tel 600123456');
  perform public.manual_log('search', 'hit', 'visitorAAAA1', 'pl', 'finał');
  perform public.manual_log('view', '3', 'visitorAAAA1', 'pl');
end $$;
do $$ begin
  perform public.record_signup_source('search'); raise exception 'anon zapisuje źródło';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.get_admin_site_metrics(); raise exception 'anon ma metryki';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform 1 from public.manual_empty_queries; raise exception 'anon widzi frazy';
exception when insufficient_privilege then null; end $$;
reset role;

-- źródła nowych: nowe konto tak (raz), stare nie
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000555a1', false);
do $$ begin
  perform public.record_signup_source('mail');
  perform public.record_signup_source('search');
  perform public.site_metric_log('load', 'control', 'tablet', 'le2000', 'visitorCCCC3');
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000555a4', false);
do $$ begin perform public.record_signup_source('qr'); end $$;
do $$ begin
  perform public.get_admin_people_stats(); raise exception 'zalogowany ma statystyki osób';
exception when insufficient_privilege then null; end $$;
reset role;

set role service_role;
do $$
declare s jsonb; x jsonb;
begin
  s := public.get_admin_site_metrics();
  if (s #>> '{people,total}')::int <> 3 or (s #>> '{people,logged_in}')::int <> 1 then raise exception 'osoby: %', s -> 'people'; end if;
  if (s #>> '{people,devices,phone}')::int <> 1 then raise exception 'urządzenia: %', s -> 'people'; end if;
  if jsonb_array_length(s -> 'rows') <> 5 then raise exception 'wiersze: %', s -> 'rows'; end if;

  x := public.get_admin_manual_empty_queries();
  if jsonb_array_length(x) <> 1 or x -> 0 ->> 'query' <> 'jak dodać drużynę' or (x -> 0 ->> 'n')::int <> 2 then
    raise exception 'frazy: %', x; end if;

  s := public.get_admin_people_stats();
  if (s #>> '{logins,accounts}')::int <> 3 or (s #>> '{logins,google}')::int <> 1 then raise exception 'logowanie: %', s -> 'logins'; end if;
  if (s #>> '{guests,converted}')::int <> 1 or (s #>> '{guests,median_hours}')::numeric <> 24 then raise exception 'goście: %', s -> 'guests'; end if;
  if (s #>> '{sources,accounts,mail}')::int <> 1 or (s #>> '{sources,accounts,unknown}')::int <> 1 then raise exception 'źródła: %', s -> 'sources'; end if;
  if s #> '{sources,accounts}' ? 'qr' then raise exception 'stare konto dostało źródło: %', s -> 'sources'; end if;

  s := public.get_admin_games_breakdown();
  if s -> 'origins' is null or s -> 'unfinished' is null then raise exception 'gry: %', s; end if;
end $$;
reset role;
rollback;
\echo 'site-metrics-555: OK'
