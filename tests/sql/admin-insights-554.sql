-- Migracja 554: get_admin_insights (kiedy grają, aktywacja, znajomi i kopie).
-- Lokalna baza wg docs/sql/local-db.md, potem: psql ... -d fam -f tests/sql/admin-insights-554.sql
\set ON_ERROR_STOP 1
begin;
\ir ../../supabase/migrations/2026-12-04_554_admin_insights.sql
insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-0000000554a1', 'a@test.local'), ('00000000-0000-4000-8000-0000000554a2', 'b@test.local'),
  ('00000000-0000-4000-8000-0000000554a3', 'x@test.local');
insert into public.profiles(id, username, email, created_at) values
  ('00000000-0000-4000-8000-0000000554a1', 'akt554', 'a@test.local', now() - interval '20 days'),
  ('00000000-0000-4000-8000-0000000554a2', 'nowy554', 'b@test.local', now() - interval '10 days'),
  ('00000000-0000-4000-8000-0000000554a3', 'wyk554', 'x@test.local', now() - interval '10 days');
insert into public.stats_excluded_users(user_id) values ('00000000-0000-4000-8000-0000000554a3');
insert into public.games(id, owner_id, name, created_at) values
  ('00000000-0000-4000-8000-0000000554b1', '00000000-0000-4000-8000-0000000554a1', 'G1', now() - interval '19 days'),
  ('00000000-0000-4000-8000-0000000554b3', '00000000-0000-4000-8000-0000000554a3', 'G3', now() - interval '9 days');
insert into public.game_sessions(game_id, started_at, status, stats_detail) values
  ('00000000-0000-4000-8000-0000000554b1', now() - interval '18 days', 'final', '{}'),
  ('00000000-0000-4000-8000-0000000554b1', now() - interval '2 days', 'final', '{"settings":{"testMode":true}}'),
  ('00000000-0000-4000-8000-0000000554b3', now() - interval '8 days', 'final', '{}');
insert into public.friendships(requester_id, addressee_id, status) values
  ('00000000-0000-4000-8000-0000000554a1', '00000000-0000-4000-8000-0000000554a2', 'active');

do $$ begin
  set local role authenticated;
  perform public.get_admin_insights(); raise exception 'zalogowany ma get_admin_insights';
exception when insufficient_privilege then null; end $$;
reset role;

set role service_role;
do $$
declare s jsonb;
begin
  s := public.get_admin_insights();
  if (s #>> '{when,total_90d}')::int <> 1 then raise exception 'rozgrywki (bez testowych i wykluczonych): %', s -> 'when'; end if;
  if jsonb_array_length(s #> '{when,heat}') <> 1 then raise exception 'heat: %', s -> 'when'; end if;
  if (s #>> '{activation,cohort}')::int <> 2 then raise exception 'kohorta: %', s -> 'activation'; end if;
  if (s #>> '{activation,game_7d}')::int <> 1 or (s #>> '{activation,play_7d}')::int <> 1 then raise exception 'aktywacja: %', s -> 'activation'; end if;
  if (s #>> '{activation,median_hours_to_game}')::numeric <> 24 then raise exception 'mediana: %', s -> 'activation'; end if;
  if (s #>> '{social,friends_accepted}')::int <> 1 or (s #>> '{social,people_with_friends}')::int <> 2 then raise exception 'znajomi: %', s -> 'social'; end if;
end $$;
reset role;
rollback;
\echo 'admin-insights-554: OK'
