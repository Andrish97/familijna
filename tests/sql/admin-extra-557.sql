-- Migracja 557: get_admin_extra_stats. Lokalna baza wg docs/sql/local-db.md:
--   psql ... -d fam -f tests/sql/admin-extra-557.sql
\set ON_ERROR_STOP 1
begin;
\ir ../../supabase/migrations/2026-12-05_557_admin_extra_stats.sql
insert into auth.users(id, email, last_sign_in_at) values
  ('00000000-0000-4000-8000-0000000556a1', 'a@test.local', now() - interval '40 days'),
  ('00000000-0000-4000-8000-0000000556a2', 'x@test.local', now() - interval '40 days');
insert into public.profiles(id, username, email) values
  ('00000000-0000-4000-8000-0000000556a1', 'ank556', 'a@test.local'), ('00000000-0000-4000-8000-0000000556a2', 'wyk556', 'x@test.local');
insert into public.stats_excluded_users(user_id) values ('00000000-0000-4000-8000-0000000556a2');
insert into public.games(id, owner_id, name, type, status, poll_opened_at) values
  ('00000000-0000-4000-8000-0000000556b1', '00000000-0000-4000-8000-0000000556a1', 'P1', 'poll_text', 'ready', now() - interval '50 days'),
  ('00000000-0000-4000-8000-0000000556b2', '00000000-0000-4000-8000-0000000556a1', 'P2', 'poll_points', 'poll_open', now() - interval '45 days'),
  ('00000000-0000-4000-8000-0000000556b3', '00000000-0000-4000-8000-0000000556a2', 'P3', 'poll_text', 'poll_open', now() - interval '45 days');
insert into public.poll_votes(game_id, question_ord, answer_ord, voter_token) values
  ('00000000-0000-4000-8000-0000000556b1', 1, 1, 'tokenAAAAAAAAAAAAAAAA1'), ('00000000-0000-4000-8000-0000000556b1', 2, 1, 'tokenAAAAAAAAAAAAAAAA1'),
  ('00000000-0000-4000-8000-0000000556b1', 1, 2, 'tokenBBBBBBBBBBBBBBBB2');
insert into public.game_sessions(game_id, started_at, status, stats_detail) values
  ('00000000-0000-4000-8000-0000000556b1', now() - interval '40 days', 'final', '{}');
insert into public.user_logos(user_id, name, type, payload) values
  ('00000000-0000-4000-8000-0000000556a1', 'L', 'GLYPH_30x10', '{}');

do $$ begin
  set local role authenticated;
  perform public.get_admin_extra_stats(); raise exception 'zalogowany ma get_admin_extra_stats';
exception when insufficient_privilege then null; end $$;
reset role;

set role service_role;
do $$
declare s jsonb;
begin
  s := public.get_admin_extra_stats();
  if (s #>> '{polls,total}')::int <> 2 or (s #>> '{polls,ready}')::int <> 1 or (s #>> '{polls,abandoned}')::int <> 1 then raise exception 'ankiety: %', s -> 'polls'; end if;
  if (s #>> '{polls,median_people}')::numeric <> 2 then raise exception 'głosujący: %', s -> 'polls'; end if;
  if (s #>> '{logos,types,GLYPH_30x10}')::int <> 1 then raise exception 'logo: %', s -> 'logos'; end if;
  if (s #>> '{churn,players}')::int <> 1 or (s #>> '{churn,gone_30_90d}')::int <> 1 then raise exception 'rezygnacje: %', s -> 'churn'; end if;
  if s -> 'market' is null or s -> 'mails' is null or s -> 'devices' is null then raise exception 'brak części: %', s; end if;
end $$;
reset role;
rollback;
\echo 'admin-extra-557: OK'
