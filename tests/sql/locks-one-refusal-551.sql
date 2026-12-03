-- Migracja 551: jedna postać odmowy przy blokadzie (wyjątek resource_locked + DETAIL).
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000551a1', 'a551@example.test', now());
insert into public.profiles(id, username, email) values ('00000000-0000-4000-8000-0000000551a1', 'a551', 'a551@example.test') on conflict (id) do nothing;
insert into public.games(id, owner_id, name, type, status) values ('00000000-0000-4000-8000-000000551c01', '00000000-0000-4000-8000-0000000551a1', 'g', 'prepared', 'draft');
insert into public.user_logos(id, user_id, name, type, payload) values ('00000000-0000-4000-8000-000000551b01', '00000000-0000-4000-8000-0000000551a1', 'l', 'GLYPH_30x10', '{}');
insert into public.edit_locks(resource_type, resource_id, holder_tab_id, holder_user_id, holder_context) values
 ('game', '00000000-0000-4000-8000-000000551c01', 'tab-other', '00000000-0000-4000-8000-0000000551a1', 'editor'),
 ('logo', '00000000-0000-4000-8000-000000551b01', 'tab-other', '00000000-0000-4000-8000-0000000551a1', 'logo-editor');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000551a1', true);
create temp table wyniki(nazwa text, msg text, d jsonb);
grant all on wyniki to authenticated;
do $$
declare m text; d text;
begin
  begin perform public.game_content_apply('00000000-0000-4000-8000-000000551c01', '[{"op":"rename","name":"x"}]', 'tab-ai');
  exception when sqlstate 'P0001' then get stacked diagnostics m = message_text, d = pg_exception_detail; insert into wyniki values ('content', m, d::jsonb); end;
  begin perform public.rename_resource_checked('game', '00000000-0000-4000-8000-000000551c01', 'y', 'tab-ai');
  exception when sqlstate 'P0001' then get stacked diagnostics m = message_text, d = pg_exception_detail; insert into wyniki values ('rename', m, d::jsonb); end;
  begin perform public.delete_resource_checked('game', '00000000-0000-4000-8000-000000551c01', 'tab-ai');
  exception when sqlstate 'P0001' then get stacked diagnostics m = message_text, d = pg_exception_detail; insert into wyniki values ('delete', m, d::jsonb); end;
  begin perform public.update_logo_checked('00000000-0000-4000-8000-000000551b01', '{"name":"z"}', 'tab-ai');
  exception when sqlstate 'P0001' then get stacked diagnostics m = message_text, d = pg_exception_detail; insert into wyniki values ('logo', m, d::jsonb); end;
  begin perform public.game_change_type('00000000-0000-4000-8000-000000551c01', 'poll_text', false, false, 'tab-ai');
  exception when sqlstate 'P0001' then get stacked diagnostics m = message_text, d = pg_exception_detail; insert into wyniki values ('type', m, d::jsonb); end;
end $$;
do $$
declare r record; n int := 0;
begin
  for r in select * from wyniki loop
    n := n + 1;
    if r.msg <> 'resource_locked' or r.d->>'type' is null or r.d->>'context' is null or (r.d->>'same_user')::boolean is not true then raise exception '%: % %', r.nazwa, r.msg, r.d; end if;
  end loop;
  if n <> 5 then raise exception 'odmów: % z 5', n; end if;
  -- własna karta: zapis przechodzi
  if not (public.rename_resource_checked('game', '00000000-0000-4000-8000-000000551c01', 'y', 'tab-other')->>'ok')::boolean then raise exception 'własna karta'; end if;
end $$;
reset role;
select 'locks-one-refusal-551: OK' as wynik;
rollback;
