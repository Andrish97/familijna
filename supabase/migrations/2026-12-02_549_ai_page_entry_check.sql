-- 549: czat AI sprawdza, czy strona jednej rzeczy (gra, baza, logo) się otworzy,
-- zanim ją otworzy albo coś na niej wskaże (zgłoszenie właściciela 2026-12-02:
-- „ta gra / to logo / ta baza nie jest gotowa — a nie otwierać strony, która
-- się nie otworzy”). Te same warunki co strony przy wejściu, tylko odczyt
-- (bez zakładania blokad):
--   editor        gra właściciela; blokada game (wyłączna) gdzie indziej; reguła edit
--   gameSettings  jw. + pula logo (logos, współdzielona); reguła play; trwająca rozgrywka
--   polls         gra właściciela; blokada game; reguła poll_entry
--   baseExplorer  dostęp do bazy (właściciel / udostępnienie); edytujący — base trzymana wyłącznie
--   logoText / logoDraw / logoImage / logoEdit  logo właściciela; rodzaj = edytor
--                 (logoEdit: dowolny edytor, wynik podaje właściwy); blokada logo
-- p_tab: karta czatu (jej własne blokady nie przeszkadzają; NULL = każda karta).
-- Wynik: { ok, page } albo { ok:false, reason, … } — reason: not_found,
-- open_elsewhere (context: gdzie otwarte), game_rule (code, params),
-- game_in_progress, wrong_logo_type (page: właściwy edytor), unknown_page.
CREATE OR REPLACE FUNCTION public.ai_page_entry_check(p_page text, p_id uuid, p_tab text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  v_uid uuid := auth.uid();
  v_tab text := coalesce(nullif(p_tab, ''), 'ai-page-check');
  v_rules jsonb;
  v_action text;
  v_block public.edit_locks;
  v_logo public.user_logos;
  v_mode text;
  v_base_owner uuid;
  v_role text;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;

  if p_page in ('editor', 'gameSettings', 'polls') then
    if not exists (select 1 from public.games g where g.id = p_id and g.owner_id = v_uid and g.type <> 'market') then
      return jsonb_build_object('ok', false, 'reason', 'not_found');
    end if;
    select * into v_block from public.edit_lock_blockers('game', p_id, 'exclusive', v_tab) limit 1;
    if found then return jsonb_build_object('ok', false, 'reason', 'open_elsewhere', 'context', v_block.holder_context); end if;
    if p_page = 'gameSettings' then
      select * into v_block from public.edit_lock_blockers('logos', v_uid, 'shared', v_tab) limit 1;
      if found then return jsonb_build_object('ok', false, 'reason', 'open_elsewhere', 'context', v_block.holder_context, 'resource', 'logos'); end if;
    end if;
    v_action := case p_page when 'editor' then 'edit' when 'gameSettings' then 'play' else 'poll_entry' end;
    v_rules := public.game_validate(p_id);
    if coalesce((v_rules -> v_action ->> 'ok')::boolean, true) is false then
      return jsonb_build_object('ok', false, 'reason', 'game_rule', 'action', v_action,
        'code', v_rules -> v_action ->> 'code', 'params', v_rules -> v_action -> 'params', 'readiness', v_rules -> 'readiness');
    end if;
    if p_page = 'gameSettings' and exists (
      select 1 from public.game_session_active a
        join public.game_sessions gs on gs.id = a.session_id and gs.game_id = a.game_id
       where a.game_id = p_id and gs.ended_at is null) then
      return jsonb_build_object('ok', false, 'reason', 'game_in_progress');
    end if;
    return jsonb_build_object('ok', true, 'page', p_page);
  end if;

  if p_page = 'baseExplorer' then
    select owner_id into v_base_owner from public.question_bases where id = p_id;
    if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    if v_base_owner = v_uid then v_role := 'owner';
    else select s.role::text into v_role from public.question_base_shares s where s.base_id = p_id and s.user_id = v_uid;
    end if;
    if v_role is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    if v_role in ('owner', 'editor') then
      select * into v_block from public.edit_lock_blockers('base', p_id, 'shared', v_tab) limit 1;
      if found then return jsonb_build_object('ok', false, 'reason', 'open_elsewhere', 'context', v_block.holder_context); end if;
    end if;
    return jsonb_build_object('ok', true, 'page', p_page, 'role', v_role);
  end if;

  if p_page in ('logoText', 'logoDraw', 'logoImage', 'logoEdit') then
    select * into v_logo from public.user_logos where id = p_id and user_id = v_uid;
    if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    -- jak editModeFor (web/logos/js/routes.js)
    v_mode := case
      when v_logo.type = 'GLYPH_30x10' then 'logoText'
      when v_logo.payload -> 'source' ->> 'mode' = 'IMAGE' or (v_logo.payload -> 'source') ?| array['imageUrl', 'imageData'] then 'logoImage'
      else 'logoDraw' end;
    if p_page <> 'logoEdit' and p_page <> v_mode then
      return jsonb_build_object('ok', false, 'reason', 'wrong_logo_type', 'page', v_mode);
    end if;
    select * into v_block from public.edit_lock_blockers('logo', p_id, 'exclusive', v_tab) limit 1;
    if found then return jsonb_build_object('ok', false, 'reason', 'open_elsewhere', 'context', v_block.holder_context); end if;
    return jsonb_build_object('ok', true, 'page', v_mode);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_page');
end;
$$;
REVOKE ALL ON FUNCTION public.ai_page_entry_check(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_page_entry_check(text, uuid, text) TO authenticated;

-- Czy zasoby, które czat chce zmienić, są otwarte gdzie indziej (te same
-- blokady co strony: Eksplorator — pytania, foldery z zawartością, tagi, baza;
-- strona ankiety, edytor, ustawienia, Control — gra; demo — wszystko demo).
-- Funkcje bazy dla tych zmian (qb_*, poll_*, game_change_type, restore_my_demo)
-- blokad nie sprawdzają — strona zakłada je przy wejściu, czat przed zmianą.
-- p_resources: [{type, id, mode?, subtree?}] — type: game, base, base_question,
-- base_folder (subtree: z podfolderami i pytaniami), base_tag, logo, my_demo.
-- Wynik: { busy:false } albo { busy:true, type, id, context }.
CREATE OR REPLACE FUNCTION public.ai_resources_busy(p_resources jsonb, p_tab text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  v_uid uuid := auth.uid();
  v_tab text := coalesce(nullif(p_tab, ''), 'ai-page-check');
  r jsonb;
  v_type text;
  v_id uuid;
  v_mode text;
  v_base uuid;
  v_block public.edit_locks;
  v_items jsonb := '[]'::jsonb;
  it jsonb;
begin
  if v_uid is null then return jsonb_build_object('busy', false); end if;
  -- rozwinięcie: poddrzewo folderu, demo użytkownika
  for r in select * from jsonb_array_elements(coalesce(p_resources, '[]'::jsonb)) loop
    v_type := r->>'type';
    v_mode := coalesce(nullif(r->>'mode', ''), 'exclusive');
    if v_type = 'my_demo' then
      v_items := v_items
        || coalesce((select jsonb_agg(jsonb_build_object('type', 'game', 'id', g.id)) from public.games g where g.owner_id = v_uid and g.is_demo), '[]')
        || coalesce((select jsonb_agg(jsonb_build_object('type', 'base', 'id', b.id)) from public.question_bases b where b.owner_id = v_uid and b.is_demo), '[]')
        || coalesce((select jsonb_agg(jsonb_build_object('type', 'logo', 'id', l.id)) from public.user_logos l where l.user_id = v_uid and l.is_demo), '[]');
      continue;
    end if;
    begin v_id := (r->>'id')::uuid; exception when others then continue; end;
    if v_id is null then continue; end if;
    if v_type = 'base_folder' and coalesce((r->>'subtree')::boolean, false) then
      select base_id into v_base from public.qb_categories where id = v_id;
      if v_base is null then continue; end if;
      v_items := v_items
        || coalesce((select jsonb_agg(jsonb_build_object('type', 'base_folder', 'id', s.id, 'mode', v_mode)) from public._qb_folder_subtree(v_base, array[v_id]) s), '[]')
        || coalesce((select jsonb_agg(jsonb_build_object('type', 'base_question', 'id', q.id, 'mode', v_mode))
                       from public.qb_questions q where q.base_id = v_base and q.category_id in (select s.id from public._qb_folder_subtree(v_base, array[v_id]) s)), '[]');
    else
      v_items := v_items || jsonb_build_array(jsonb_build_object('type', v_type, 'id', v_id, 'mode', v_mode));
    end if;
  end loop;
  for it in select * from jsonb_array_elements(v_items) loop
    select * into v_block from public.edit_lock_blockers(it->>'type', (it->>'id')::uuid, coalesce(it->>'mode', 'exclusive'), v_tab) limit 1;
    if found then
      return jsonb_build_object('busy', true, 'type', it->>'type', 'id', it->>'id', 'context', v_block.holder_context);
    end if;
  end loop;
  return jsonb_build_object('busy', false);
end;
$$;
REVOKE ALL ON FUNCTION public.ai_resources_busy(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_resources_busy(jsonb, text) TO authenticated;
