-- Migracja 550 (E31): funkcje zmian same sprawdzają blokady stron.
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email, email_confirmed_at) values
 ('00000000-0000-4000-8000-0000000550a1', 'a550@example.test', now()),
 ('00000000-0000-4000-8000-0000000550b2', 'b550@example.test', now());
insert into public.profiles(id, username, email) values
 ('00000000-0000-4000-8000-0000000550a1', 'a550', 'a550@example.test'),
 ('00000000-0000-4000-8000-0000000550b2', 'b550', 'b550@example.test') on conflict (id) do nothing;
insert into public.question_bases(id, owner_id, name) values ('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-0000000550a1', 'baza');
insert into public.qb_categories(id, base_id, name) values ('00000000-0000-4000-8000-000000550e01', '00000000-0000-4000-8000-000000550d01', 'F');
insert into public.qb_questions(id, base_id, category_id, payload) values ('00000000-0000-4000-8000-000000550f01', '00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-000000550e01', '{"text":"Q?","answers":[]}');
insert into public.games(id, owner_id, name, type, status) values ('00000000-0000-4000-8000-000000550c01', '00000000-0000-4000-8000-0000000550a1', 'g', 'poll_text', 'poll_open');
-- pytanie edytowane w Eksploratorze w innej karcie tego samego użytkownika; gra otwarta w edytorze
insert into public.edit_locks(resource_type, resource_id, holder_tab_id, holder_user_id, holder_context) values
 ('base_question', '00000000-0000-4000-8000-000000550f01', 'tab-other', '00000000-0000-4000-8000-0000000550a1', 'base-explorer'),
 ('game', '00000000-0000-4000-8000-000000550c01', 'tab-other', '00000000-0000-4000-8000-0000000550a1', 'editor');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000550a1', true);
do $$
declare d text;
begin
  -- inna karta: odmowa z opisem przeszkody
  begin
    perform public.qb_save_question('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-000000550f01', '{"text":"Zmiana?","answers":[]}', 'tab-ai');
    raise exception 'qb_save_question: brak odmowy';
  exception when sqlstate 'P0001' then
    get stacked diagnostics d = pg_exception_detail;
    if sqlerrm <> 'resource_locked' or (d::jsonb)->>'context' <> 'base-explorer' then raise exception 'qb: % %', sqlerrm, d; end if;
  end;
  -- usunięcie folderu z tym pytaniem (poddrzewo) — też odmowa
  begin
    perform public.qb_delete_items('00000000-0000-4000-8000-000000550d01', null, array['00000000-0000-4000-8000-000000550e01']::uuid[], 'tab-ai');
    raise exception 'qb_delete_items: brak odmowy';
  exception when sqlstate 'P0001' then if sqlerrm <> 'resource_locked' then raise; end if;
  end;
  -- ankieta przy grze otwartej w edytorze
  begin
    perform public.poll_stop('00000000-0000-4000-8000-000000550c01', 'tab-ai');
    raise exception 'poll_stop: brak odmowy';
  exception when sqlstate 'P0001' then if sqlerrm <> 'resource_locked' then raise; end if;
  end;
  -- własna karta przechodzi; bez karty (stara strona) — blokuje tylko inny użytkownik (D1)
  perform public.qb_save_question('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-000000550f01', '{"text":"Z karty?","answers":[]}', 'tab-other');
  perform public.qb_save_question('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-000000550f01', '{"text":"Bez karty?","answers":[]}');
  -- wywołanie nazwane bez p_tab_id (jak dotąd strona) działa
  perform public.qb_rename_folder(p_base_id => '00000000-0000-4000-8000-000000550d01', p_id => '00000000-0000-4000-8000-000000550e01', p_name => 'G');
end $$;
-- inny użytkownik (współpracownik) trzyma pytanie: bez karty też odmowa
reset role;
insert into public.question_base_shares(base_id, user_id, role) values ('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-0000000550b2', 'editor');
update public.edit_locks set holder_user_id = '00000000-0000-4000-8000-0000000550b2' where resource_type = 'base_question';
set local role authenticated;
do $$ begin
  begin
    perform public.qb_save_question('00000000-0000-4000-8000-000000550d01', '00000000-0000-4000-8000-000000550f01', '{"text":"X?","answers":[]}');
    raise exception 'współpracownik: brak odmowy';
  exception when sqlstate 'P0001' then if sqlerrm <> 'resource_locked' then raise; end if;
  end;
end $$;
-- cudze zasoby nie zdradzają blokad (ai_resources_busy, _locks_assert)
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000550b2', true);
do $$ begin
  if (public.ai_resources_busy('[{"type":"game","id":"00000000-0000-4000-8000-000000550c01"}]', 'x')->>'busy')::boolean then raise exception 'cudza gra zdradzona'; end if;
  perform public._locks_assert('[{"type":"game","id":"00000000-0000-4000-8000-000000550c01"}]', 'x', 'resource_locked');
end $$;
reset role;
select 'locks-in-db-550: OK' as wynik;
rollback;
