-- Test migracji 555 (czas, urządzenie i gwiazdki w zdarzeniach prośby o ocenę).
--   psql -h /var/tmp/pgfam -p 5499 -U postgres -d fam -v ON_ERROR_STOP=1 -f docs/sql/test-rating-prompt-555.sql
\set ON_ERROR_STOP 1
begin;
alter default privileges grant execute on functions to public;
insert into auth.users(id, email, email_confirmed_at, is_anonymous, raw_app_meta_data) values
  ('b5550000-0000-4000-8000-00000000000b', 'r555-b@probe.test', now(), false, '{}');
insert into public.profiles(id, email, username, is_guest) values
  ('b5550000-0000-4000-8000-00000000000b', 'r555-b@probe.test', 'r555_b', false);
create function pg_temp.as_user(p uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
select pg_temp.as_user('b5550000-0000-4000-8000-00000000000b');
do $$ begin
  -- dotychczasowe wywołanie (strona sprzed 555)
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games') then raise exception 'FAIL: stare wywołanie'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'closed', p_page => 'games', p_ms => 1200, p_device => 'phone') then raise exception 'FAIL: closed'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games', p_device => 'desktop') then raise exception 'FAIL: shown desktop'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'later', p_page => 'games', p_ms => 25000, p_device => 'desktop', p_stars => 4::smallint) then raise exception 'FAIL: later'; end if;
  -- złe wartości pomijane, zapis zostaje
  if not public.app_rating_prompt_log(p_outcome => 'closed', p_page => 'games', p_ms => -5, p_device => 'toaster', p_stars => 9::smallint) then raise exception 'FAIL: złe wartości'; end if;
end $$;
select set_config('role', 'none', true);
do $$ declare f jsonb := public.get_rating_prompt_funnel(); begin
  raise notice 'lejek: %', f->'d7';
  if (f->'d7'->>'closed_fast')::int <> 1 then raise exception 'FAIL: closed_fast'; end if;
  if (f->'d7'->>'abandoned_stars')::int <> 1 then raise exception 'FAIL: abandoned_stars'; end if;
  if (f->'d7'->>'shown_desktop')::int <> 1 then raise exception 'FAIL: shown_desktop'; end if;
  if (f->'d7'->>'closed_median_s')::numeric <> 13.1 then raise exception 'FAIL: mediana %', f->'d7'->>'closed_median_s'; end if;
  if exists (select 1 from public.app_rating_prompt_events where device = 'toaster' or stars = 9 or ms_open < 0) then raise exception 'FAIL: złe wartości zapisane'; end if;
end $$;
rollback;
\echo OK test-rating-prompt-555
