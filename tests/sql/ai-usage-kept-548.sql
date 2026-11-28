-- Migracja 548: zużycie AI zostaje w statystykach po czyszczeniu konta
-- (_delete_user_data, jak e2e_reset_identity) i po usunięciu konta.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email, email_confirmed_at, raw_app_meta_data) values
 ('00000000-0000-4000-8000-0000000548a1', 'zwykly548@example.test', now(), '{}');
insert into public.profiles(id, username, email, is_guest) values
 ('00000000-0000-4000-8000-0000000548a1', 'zwykly548', 'zwykly548@example.test', false)
 on conflict (id) do nothing;
create temp table przed as select public.admin_ai_limits_get()->'totals' as t;

-- licznik limitu jak ai_quota_take: wstawienie, potem przyrosty
insert into public.ai_usage(user_id, day) values ('00000000-0000-4000-8000-0000000548a1', public._ai_today());
update public.ai_usage set messages = messages + 1, steps = steps + 1 where user_id = '00000000-0000-4000-8000-0000000548a1';
update public.ai_usage set steps = steps + 2 where user_id = '00000000-0000-4000-8000-0000000548a1';
update public.ai_usage set messages = messages + 1, steps = steps + 1 where user_id = '00000000-0000-4000-8000-0000000548a1';
insert into public.ai_own_usage(user_id, day, provider, messages) values ('00000000-0000-4000-8000-0000000548a1', public._ai_today(), 'openai', 4);
insert into public.mcp_usage(user_id, day, kind, client_name, tool, calls, errors) values ('00000000-0000-4000-8000-0000000548a1', public._ai_today(), 'oauth', 'Claude', 'list_games', 5, 0);

do $$
declare l public.ai_usage_ledger;
begin
  select * into l from public.ai_usage_ledger where user_id = '00000000-0000-4000-8000-0000000548a1';
  if l.messages <> 2 or l.steps <> 4 then raise exception 'dziennik: % %', l.messages, l.steps; end if;
end $$;

-- czyszczenie konta (jak przy każdym wypożyczeniu konta testowego), potem usunięcie konta
select public._delete_user_data('00000000-0000-4000-8000-0000000548a1');
do $$ begin
  if exists (select 1 from public.ai_usage where user_id = '00000000-0000-4000-8000-0000000548a1') then raise exception 'limit nie wyczyszczony'; end if;
end $$;
delete from public.profiles where id = '00000000-0000-4000-8000-0000000548a1';
delete from auth.users where id = '00000000-0000-4000-8000-0000000548a1';

do $$
declare a jsonb := (select t from przed); t jsonb := public.admin_ai_limits_get()->'totals'; d record;
begin
  if (t->>'today_messages')::int - (a->>'today_messages')::int <> 2 then raise exception 'asystent: % → %', a->>'today_messages', t->>'today_messages'; end if;
  if (t->>'today_steps')::int - (a->>'today_steps')::int <> 4 then raise exception 'kroki: %', t; end if;
  if (t->'own'->>'today_messages')::int - (a->'own'->>'today_messages')::int <> 4 then raise exception 'własne: %', t->'own'; end if;
  if (t->'mcp'->>'today_calls')::int - (a->'mcp'->>'today_calls')::int <> 5 then raise exception 'łącznik: %', t->'mcp'; end if;
  select * into d from public.agent_ai_usage_check() x where x.day = public._ai_today();
  if d.messages_all < 2 then raise exception 'diagnoza: %', d; end if;
end $$;

-- limit nadal liczy tylko ai_usage: nowy przyrost po czyszczeniu startuje od zera
do $$ begin
  if (select count(*) from public.ai_usage where user_id = '00000000-0000-4000-8000-0000000548a1') <> 0 then raise exception 'limit'; end if;
end $$;
select 'ai-usage-kept-548: OK' as wynik;
rollback;
