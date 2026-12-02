-- Migracja 549: czy strona jednej rzeczy się otworzy (czat AI przed open_page/show_on_page).
\set ON_ERROR_STOP 1
begin;
insert into auth.users(id, email, email_confirmed_at) values
 ('00000000-0000-4000-8000-0000000549a1', 'a549@example.test', now()),
 ('00000000-0000-4000-8000-0000000549b2', 'b549@example.test', now());
insert into public.profiles(id, username, email) values
 ('00000000-0000-4000-8000-0000000549a1', 'a549', 'a549@example.test'),
 ('00000000-0000-4000-8000-0000000549b2', 'b549', 'b549@example.test') on conflict (id) do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000549a1', true);
create temp table ids as select
  (public.game_create('prepared', 'krótka', '[{"text":"P1?","answers":[{"text":"A","points":50},{"text":"B","points":30},{"text":"C","points":20}]}]'::jsonb)->>'id')::uuid as short_game,
  (public.game_create('prepared', 'pełna', (select jsonb_agg(jsonb_build_object('text', 'P'||i||'?', 'answers', '[{"text":"A","points":50},{"text":"B","points":30},{"text":"C","points":20}]'::jsonb)) from generate_series(1,10) i))->>'id')::uuid as full_game;
do $$
declare s uuid := (select short_game from ids); f uuid := (select full_game from ids); r jsonb;
begin
  r := public.ai_page_entry_check('gameSettings', s, 'tab-ai');
  if r->>'reason' <> 'game_rule' or r->>'action' <> 'play' then raise exception 'krótka gra, ustawienia: %', r; end if;
  r := public.ai_page_entry_check('editor', s, 'tab-ai');
  if not (r->>'ok')::boolean then raise exception 'krótka gra, edytor: %', r; end if;
  r := public.ai_page_entry_check('gameSettings', f, 'tab-ai');
  if not (r->>'ok')::boolean then raise exception 'pełna gra, ustawienia: %', r; end if;
  r := public.ai_page_entry_check('polls', f, 'tab-ai');
  if r->>'reason' <> 'game_rule' then raise exception 'gra przygotowana bez ankiety: %', r; end if;
end $$;
-- gra otwarta w innej karcie (edytor) — otwarcie i ustawienia zablokowane; ta sama karta nie przeszkadza
reset role;
insert into public.edit_locks(resource_type, resource_id, holder_tab_id, holder_user_id, holder_context)
select 'game', full_game, 'tab-other', '00000000-0000-4000-8000-0000000549a1', 'editor' from ids;
set local role authenticated;
do $$
declare f uuid := (select full_game from ids); r jsonb;
begin
  r := public.ai_page_entry_check('gameSettings', f, 'tab-ai');
  if r->>'reason' <> 'open_elsewhere' or r->>'context' <> 'editor' then raise exception 'otwarta gdzie indziej: %', r; end if;
  r := public.ai_page_entry_check('gameSettings', f, 'tab-other');
  if not (r->>'ok')::boolean then raise exception 'własna karta: %', r; end if;
  r := public.ai_page_entry_check('editor', f, null);
  if r->>'reason' <> 'open_elsewhere' then raise exception 'serwer (bez karty): %', r; end if;
end $$;
-- logo: zły edytor; cudza gra i baza bez dostępu = not_found
reset role;
insert into public.user_logos(id, user_id, name, type, payload) values
 ('00000000-0000-4000-8000-000000549c01', '00000000-0000-4000-8000-0000000549a1', 'tekst', 'GLYPH_30x10', '{}'::jsonb);
insert into public.question_bases(id, owner_id, name) values ('00000000-0000-4000-8000-000000549d01', '00000000-0000-4000-8000-0000000549b2', 'cudza');
set local role authenticated;
do $$
declare r jsonb;
begin
  r := public.ai_page_entry_check('logoDraw', '00000000-0000-4000-8000-000000549c01', 'tab-ai');
  if r->>'reason' <> 'wrong_logo_type' or r->>'page' <> 'logoText' then raise exception 'logo: %', r; end if;
  r := public.ai_page_entry_check('logoEdit', '00000000-0000-4000-8000-000000549c01', 'tab-ai');
  if r->>'page' <> 'logoText' then raise exception 'logoEdit: %', r; end if;
  r := public.ai_page_entry_check('baseExplorer', '00000000-0000-4000-8000-000000549d01', 'tab-ai');
  if r->>'reason' <> 'not_found' then raise exception 'cudza baza: %', r; end if;
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000549b2', true);
  r := public.ai_page_entry_check('editor', (select short_game from ids), 'tab-ai');
  if r->>'reason' <> 'not_found' then raise exception 'cudza gra: %', r; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  perform public.ai_page_entry_check('editor', gen_random_uuid(), null);
  raise exception 'anon: dostępne';
exception when insufficient_privilege then null;
end $$;
reset role;
select 'ai-page-entry-check-549: OK' as wynik;
rollback;
