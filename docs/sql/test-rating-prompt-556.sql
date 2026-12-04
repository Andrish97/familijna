-- Test migracji 556 (powód pokazania prośby o ocenę: game / poll / fallback).
--   psql -h /var/tmp/pgfam -p 5499 -U postgres -d fam -v ON_ERROR_STOP=1 -f docs/sql/test-rating-prompt-556.sql
\set ON_ERROR_STOP 1
begin;
alter default privileges grant execute on functions to public;
insert into auth.users(id, email, email_confirmed_at, is_anonymous, raw_app_meta_data) values
  ('b5560000-0000-4000-8000-00000000000b', 'r556-b@probe.test', now(), false, '{}');
insert into public.profiles(id, email, username, is_guest) values
  ('b5560000-0000-4000-8000-00000000000b', 'r556-b@probe.test', 'r556_b', false);
create function pg_temp.as_user(p uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
select pg_temp.as_user('b5560000-0000-4000-8000-00000000000b');
do $$ begin
  -- wywołania stron sprzed 556 (2 i 5 parametrów)
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games') then raise exception 'FAIL: 2 parametry'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'closed', p_page => 'games', p_ms => 900, p_device => 'phone') then raise exception 'FAIL: 555'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games', p_trigger => 'game') then raise exception 'FAIL: game'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'sent', p_page => 'games', p_ms => 8000, p_trigger => 'game') then raise exception 'FAIL: sent game'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'account', p_trigger => 'poll') then raise exception 'FAIL: poll'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games', p_trigger => 'fallback') then raise exception 'FAIL: fallback'; end if;
  if not public.app_rating_prompt_log(p_outcome => 'shown', p_page => 'games', p_trigger => 'spam') then raise exception 'FAIL: zły powód'; end if;
end $$;
select set_config('role', 'none', true);
do $$ declare f jsonb := public.get_rating_prompt_funnel(); begin
  raise notice 'lejek: %', f->'d7';
  if (f->'d7'->>'shown_game')::int <> 1 or (f->'d7'->>'sent_game')::int <> 1 then raise exception 'FAIL: game'; end if;
  if (f->'d7'->>'shown_poll')::int <> 1 or (f->'d7'->>'sent_poll')::int <> 0 then raise exception 'FAIL: poll'; end if;
  if (f->'d7'->>'shown_fallback')::int <> 1 then raise exception 'FAIL: fallback'; end if;
  if (f->'d7'->>'shown')::int <> 5 then raise exception 'FAIL: shown %', f->'d7'->>'shown'; end if;
  if (f->'d7'->>'closed_fast')::int <> 1 then raise exception 'FAIL: closed_fast (555)'; end if;
  if exists (select 1 from public.app_rating_prompt_events where trigger not in ('game', 'poll', 'fallback')) then raise exception 'FAIL: zły powód zapisany'; end if;
end $$;
rollback;
\echo OK test-rating-prompt-556
