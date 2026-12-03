-- 550 (E31, blokady-w-bazie-plan.md): funkcje zmian baz pytań (qb_*), ankiet
-- (poll_*), zmiana typu gry i przywrócenie demo same sprawdzają blokady stron
-- (edit_locks) — jak game_content_apply / game_settings_save. Dotąd ufały, że
-- strona założyła blokadę; czat AI i łącznik MCP wołają je bezpośrednio.
--   p_tab_id (nowy, ostatni, DEFAULT NULL): karta wołającego — jej własne
--   blokady nie przeszkadzają. Bez karty (stara strona w pamięci przeglądarki)
--   blokują tylko inni użytkownicy (D1, decyzja 2026-12-03).
--   Odmowa: wyjątek 'qb:locked' (Eksplorator) albo 'resource_locked' (reszta),
--   DETAIL = { type, id, context } — kto trzyma blokadę.
-- Zasoby jak na stronach: Eksplorator — baza współdzielona, pytanie / folder
-- z zawartością / tag wyłącznie, miejsce docelowe współdzielone; ankieta, zmiana
-- typu — gra wyłącznie (zaproszenia też, D2); demo — wszystkie demo gry, bazy, logo.
-- Zgodna wstecz: nowe sygnatury z domyślnym p_tab_id (wywołania nazwane bez
-- zmian działają), DROP starej sygnatury w tej samej transakcji.

-- 1. Pierwsza przeszkoda dla listy zasobów (wspólne z ai_resources_busy, 549);
--    tylko zasoby wołającego — ai_resources_busy z 549 przestaje zdradzać cudze blokady --
CREATE OR REPLACE FUNCTION public._locks_first_blocker(p_resources jsonb, p_tab text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  v_uid uuid := auth.uid();
  r jsonb;
  v_type text;
  v_id uuid;
  v_mode text;
  v_base uuid;
  v_block public.edit_locks;
  v_items jsonb := '[]'::jsonb;
  it jsonb;
begin
  if v_uid is null then return null; end if;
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
    v_id := (it->>'id')::uuid;
    -- tylko zasoby, do których wołający ma prawo (bez zdradzania, co inni mają otwarte)
    continue when not case it->>'type'
      when 'game' then exists (select 1 from public.games g where g.id = v_id and g.owner_id = v_uid)
      when 'logo' then exists (select 1 from public.user_logos l where l.id = v_id and l.user_id = v_uid)
      when 'base' then public.base_can_access(v_id, v_uid)
      when 'base_question' then exists (select 1 from public.qb_questions q where q.id = v_id and public.base_can_access(q.base_id, v_uid))
      when 'base_folder' then exists (select 1 from public.qb_categories c where c.id = v_id and public.base_can_access(c.base_id, v_uid))
      when 'base_tag' then exists (select 1 from public.qb_tags t where t.id = v_id and public.base_can_access(t.base_id, v_uid))
      else false end;
    -- gra: ten sam zamek co _game_edit_refusal (sprawdzenie i zmiana bez wyścigu)
    if it->>'type' = 'game' then
      perform pg_advisory_xact_lock(hashtextextended('game:' || (it->>'id'), 0));
    end if;
    select * into v_block from public.edit_lock_blockers(it->>'type', (it->>'id')::uuid, coalesce(it->>'mode', 'exclusive'), p_tab) limit 1;
    if found then
      return jsonb_build_object('type', it->>'type', 'id', it->>'id', 'context', v_block.holder_context, 'same_user', v_block.holder_user_id = v_uid);
    end if;
  end loop;
  return null;
end;
$$;
REVOKE ALL ON FUNCTION public._locks_first_blocker(jsonb, text) FROM PUBLIC, anon, authenticated;

-- 2. Odmowa przed zmianą (wyjątek z kodem i opisem przeszkody) -----------------
CREATE OR REPLACE FUNCTION public._locks_assert(p_resources jsonb, p_tab text, p_code text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  b jsonb := public._locks_first_blocker(p_resources, nullif(p_tab, ''));
begin
  if b is not null then
    raise exception '%', p_code using errcode = 'P0001', detail = b::text;
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public._locks_assert(jsonb, text, text) FROM PUBLIC, anon;
-- wołana także z funkcji bez SECURITY DEFINER (qb_*); bierze pod uwagę tylko zasoby wołającego
GRANT EXECUTE ON FUNCTION public._locks_assert(jsonb, text, text) TO authenticated;

-- 3. Czat (549): ta sama przeszkoda; bez karty — blokuje każda karta ------------
CREATE OR REPLACE FUNCTION public.ai_resources_busy(p_resources jsonb, p_tab text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  b jsonb := public._locks_first_blocker(p_resources, coalesce(nullif(p_tab, ''), 'ai-page-check'));
begin
  if b is null then return jsonb_build_object('busy', false); end if;
  return jsonb_build_object('busy', true) || (b - 'same_user');
end;
$$;
REVOKE ALL ON FUNCTION public.ai_resources_busy(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_resources_busy(jsonb, text) TO authenticated;

-- 4. Funkcje zmian z parametrem karty i sprawdzeniem blokad -------------------
DROP FUNCTION IF EXISTS public.qb_create_question(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.qb_create_question(uuid, uuid, jsonb, text);
CREATE FUNCTION "public"."qb_create_question"("p_base_id" "uuid", "p_category_id" "uuid", "p_payload" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_id uuid;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_category_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_folder(p_base_id, p_category_id);
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001';
  END IF;

  INSERT INTO public.qb_questions (base_id, category_id, ord, payload, updated_by)
  VALUES (p_base_id, p_category_id,
    (SELECT coalesce(max(ord), 0) + 1 FROM public.qb_questions
      WHERE base_id = p_base_id AND category_id IS NOT DISTINCT FROM p_category_id),
    p_payload, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_create_question(uuid, uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_create_question(uuid, uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_save_question(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.qb_save_question(uuid, uuid, jsonb, text);
CREATE FUNCTION "public"."qb_save_question"("p_base_id" "uuid", "p_id" "uuid", "p_payload" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_old jsonb;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_question','id',p_id)), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001';
  END IF;
  SELECT payload INTO v_old FROM public.qb_questions WHERE id = p_id AND base_id = p_base_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001'; END IF;
  UPDATE public.qb_questions SET payload = p_payload, updated_by = auth.uid() WHERE id = p_id;
  RETURN v_old;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_save_question(uuid, uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_save_question(uuid, uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_set_question_text(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.qb_set_question_text(uuid, uuid, text, text);
CREATE FUNCTION "public"."qb_set_question_text"("p_base_id" "uuid", "p_id" "uuid", "p_text" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_text text := btrim(coalesce(p_text, ''));
  v_old text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_question','id',p_id)), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  IF v_text = '' THEN RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001'; END IF;
  SELECT coalesce(payload->>'text', '') INTO v_old FROM public.qb_questions
    WHERE id = p_id AND base_id = p_base_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001'; END IF;
  UPDATE public.qb_questions
     SET payload = jsonb_set(CASE WHEN jsonb_typeof(payload) = 'object' THEN payload ELSE '{}'::jsonb END,
                             '{text}', to_jsonb(v_text)),
         updated_by = auth.uid()
   WHERE id = p_id;
  RETURN v_old;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_set_question_text(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_set_question_text(uuid, uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_create_folder(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.qb_create_folder(uuid, uuid, text, text);
CREATE FUNCTION "public"."qb_create_folder"("p_base_id" "uuid", "p_parent_id" "uuid", "p_name" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_name text := left(btrim(coalesce(p_name, '')), 80);
  v_id uuid;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_parent_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_folder(p_base_id, p_parent_id);
  IF v_name = '' THEN RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001'; END IF;

  INSERT INTO public.qb_categories (base_id, parent_id, name, ord)
  VALUES (p_base_id, p_parent_id, v_name,
    (SELECT coalesce(max(ord), 0) + 1 FROM public.qb_categories
      WHERE base_id = p_base_id AND parent_id IS NOT DISTINCT FROM p_parent_id))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_create_folder(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_create_folder(uuid, uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_rename_folder(uuid, uuid, text);
DROP FUNCTION IF EXISTS public.qb_rename_folder(uuid, uuid, text, text);
CREATE FUNCTION "public"."qb_rename_folder"("p_base_id" "uuid", "p_id" "uuid", "p_name" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_name text := left(btrim(coalesce(p_name, '')), 80);
  v_old text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_id)), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  IF v_name = '' THEN RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001'; END IF;
  SELECT name INTO v_old FROM public.qb_categories WHERE id = p_id AND base_id = p_base_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001'; END IF;
  UPDATE public.qb_categories SET name = v_name WHERE id = p_id;
  RETURN v_old;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_rename_folder(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_rename_folder(uuid, uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_reorder_folders(uuid, uuid, uuid[]);
DROP FUNCTION IF EXISTS public.qb_reorder_folders(uuid, uuid, uuid[], text);
CREATE FUNCTION "public"."qb_reorder_folders"("p_base_id" "uuid", "p_parent_id" "uuid", "p_ordered_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_before jsonb;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_parent_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_items(p_base_id, NULL, p_ordered_ids);
  PERFORM public._qb_assert_folder(p_base_id, p_parent_id);
  PERFORM public._qb_assert_no_cycle(p_base_id, p_ordered_ids, p_parent_id);

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'parent_id', parent_id, 'ord', ord)), '[]')
    INTO v_before
    FROM public.qb_categories WHERE base_id = p_base_id AND id = ANY(p_ordered_ids);

  UPDATE public.qb_categories c SET parent_id = p_parent_id, ord = x.n
    FROM unnest(p_ordered_ids) WITH ORDINALITY x(id, n)
   WHERE c.id = x.id AND c.base_id = p_base_id;

  RETURN jsonb_build_object('folders', v_before);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_reorder_folders(uuid, uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_reorder_folders(uuid, uuid, uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_move_items(uuid, uuid[], uuid[], uuid);
DROP FUNCTION IF EXISTS public.qb_move_items(uuid, uuid[], uuid[], uuid, text);
CREATE FUNCTION "public"."qb_move_items"("p_base_id" "uuid", "p_question_ids" "uuid"[], "p_folder_ids" "uuid"[], "p_target" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_before jsonb;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || coalesce((select jsonb_agg(jsonb_build_object('type','base_question','id',x)) from unnest(p_question_ids) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_folder','id',x,'subtree',true)) from unnest(p_folder_ids) x), '[]'::jsonb) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_target,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_items(p_base_id, p_question_ids, p_folder_ids);
  PERFORM public._qb_assert_folder(p_base_id, p_target);
  PERFORM public._qb_assert_no_cycle(p_base_id, p_folder_ids, p_target);

  SELECT jsonb_build_object(
    'questions', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'category_id', category_id, 'ord', ord))
       FROM public.qb_questions WHERE base_id = p_base_id AND id = ANY(coalesce(p_question_ids, '{}'))), '[]'),
    'folders', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'parent_id', parent_id, 'ord', ord))
       FROM public.qb_categories WHERE base_id = p_base_id AND id = ANY(coalesce(p_folder_ids, '{}'))), '[]')
  ) INTO v_before;

  UPDATE public.qb_questions SET category_id = p_target, updated_by = auth.uid()
   WHERE base_id = p_base_id AND id = ANY(coalesce(p_question_ids, '{}'));
  UPDATE public.qb_categories SET parent_id = p_target
   WHERE base_id = p_base_id AND id = ANY(coalesce(p_folder_ids, '{}'));

  RETURN v_before;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_move_items(uuid, uuid[], uuid[], uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_move_items(uuid, uuid[], uuid[], uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_copy_items(uuid, uuid[], uuid[], uuid, text);
DROP FUNCTION IF EXISTS public.qb_copy_items(uuid, uuid[], uuid[], uuid, text, text);
CREATE FUNCTION "public"."qb_copy_items"("p_base_id" "uuid", "p_question_ids" "uuid"[], "p_folder_ids" "uuid"[], "p_target" "uuid", "p_copy_label" "text" DEFAULT 'kopia'::"text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_src uuid;
  v_fmap jsonb;   -- {stary_id_folderu: nowy_id}
  v_qmap jsonb;   -- [{old, new, cat, ord}]
  v_ord int;
  v_new_q jsonb := '[]';
  v_new_f jsonb := '[]';
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_folder','id',p_target,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_items(p_base_id, p_question_ids, p_folder_ids);
  PERFORM public._qb_assert_folder(p_base_id, p_target);

  -- 1) foldery: każdy jako osobne drzewo w miejscu docelowym; nowe id
  -- z góry, więc całe poddrzewo wstawia jedno polecenie
  FOREACH v_src IN ARRAY coalesce(p_folder_ids, '{}') LOOP
    SELECT jsonb_object_agg(s.id::text, gen_random_uuid()) INTO v_fmap
      FROM public._qb_folder_subtree(p_base_id, ARRAY[v_src]) s;

    INSERT INTO public.qb_categories (id, base_id, parent_id, name, ord)
    SELECT (v_fmap->>c.id::text)::uuid, p_base_id,
      CASE WHEN c.id = v_src THEN p_target ELSE (v_fmap->>c.parent_id::text)::uuid END,
      CASE WHEN c.id = v_src THEN public._qb_unique_folder_name(p_base_id, p_target, c.name, p_copy_label)
           ELSE left(coalesce(c.name, 'Folder'), 80) END,
      CASE WHEN c.id = v_src THEN (SELECT coalesce(max(x.ord), 0) + 1 FROM public.qb_categories x
                                    WHERE x.base_id = p_base_id AND x.parent_id IS NOT DISTINCT FROM p_target)
           ELSE c.ord END
      FROM public.qb_categories c
     WHERE c.base_id = p_base_id AND v_fmap ? c.id::text;

    SELECT coalesce(jsonb_agg(jsonb_build_object('old', q.id, 'new', gen_random_uuid(),
             'cat', v_fmap->>q.category_id::text, 'ord', q.ord)), '[]')
      INTO v_qmap
      FROM public.qb_questions q
     WHERE q.base_id = p_base_id AND v_fmap ? q.category_id::text;
    PERFORM public._qb_insert_question_copies(p_base_id, v_qmap);

    v_new_f := v_new_f || to_jsonb(v_fmap->>v_src::text);
  END LOOP;

  -- 2) pytania: kolejność tablicy, na koniec folderu docelowego
  SELECT coalesce(max(ord), 0) INTO v_ord FROM public.qb_questions
   WHERE base_id = p_base_id AND category_id IS NOT DISTINCT FROM p_target;
  SELECT coalesce(jsonb_agg(jsonb_build_object('old', x.id, 'new', gen_random_uuid(),
           'cat', p_target, 'ord', v_ord + x.n) ORDER BY x.n), '[]')
    INTO v_qmap
    FROM unnest(coalesce(p_question_ids, '{}')) WITH ORDINALITY x(id, n);
  PERFORM public._qb_insert_question_copies(p_base_id, v_qmap);
  SELECT coalesce(jsonb_agg(m->'new' ORDER BY (m->>'ord')::int), '[]') INTO v_new_q
    FROM jsonb_array_elements(v_qmap) m;

  RETURN jsonb_build_object('questions', v_new_q, 'folders', v_new_f);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_copy_items(uuid, uuid[], uuid[], uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_copy_items(uuid, uuid[], uuid[], uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_delete_items(uuid, uuid[], uuid[]);
DROP FUNCTION IF EXISTS public.qb_delete_items(uuid, uuid[], uuid[], text);
CREATE FUNCTION "public"."qb_delete_items"("p_base_id" "uuid", "p_question_ids" "uuid"[], "p_folder_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_all_folders uuid[];
  v_top_folders uuid[];
  v_sub uuid[];
  v_trash uuid[] := '{}';
  v_tid uuid;
  v_q int := 0;
  v_c int := 0;
  r record;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || coalesce((select jsonb_agg(jsonb_build_object('type','base_question','id',x)) from unnest(p_question_ids) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_folder','id',x,'subtree',true)) from unnest(p_folder_ids) x), '[]'::jsonb), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_items(p_base_id, p_question_ids, p_folder_ids);

  SELECT coalesce(array_agg(id), '{}') INTO v_all_folders FROM public._qb_folder_subtree(p_base_id, p_folder_ids);
  -- foldery najwyższego poziomu: rodzic nie jest w poddrzewie innego zaznaczonego
  SELECT coalesce(array_agg(c.id), '{}') INTO v_top_folders
    FROM public.qb_categories c
   WHERE c.base_id = p_base_id AND c.id = ANY(coalesce(p_folder_ids, '{}'))
     AND (c.parent_id IS NULL OR NOT c.parent_id = ANY(v_all_folders));

  FOR r IN SELECT c.* FROM public.qb_categories c WHERE c.id = ANY(v_top_folders) ORDER BY c.ord LOOP
    SELECT coalesce(array_agg(id), '{}') INTO v_sub FROM public._qb_folder_subtree(p_base_id, ARRAY[r.id]);
    INSERT INTO public.qb_trash (base_id, kind, label, origin_id, item_id, n_questions, n_folders, snapshot, deleted_by)
    SELECT p_base_id, 'folder', r.name, r.parent_id, r.id,
      (SELECT count(*) FROM public.qb_questions WHERE base_id = p_base_id AND category_id = ANY(v_sub)),
      cardinality(v_sub),
      jsonb_build_object(
        'folders', (SELECT jsonb_agg(to_jsonb(c)) FROM public.qb_categories c WHERE c.id = ANY(v_sub)),
        'questions', coalesce((SELECT jsonb_agg(to_jsonb(q)) FROM public.qb_questions q
                                WHERE q.base_id = p_base_id AND q.category_id = ANY(v_sub)), '[]'),
        'questionTags', coalesce((SELECT jsonb_agg(jsonb_build_object('question_id', l.question_id, 'tag_id', l.tag_id))
                                   FROM public.qb_question_tags l JOIN public.qb_questions q ON q.id = l.question_id
                                  WHERE q.base_id = p_base_id AND q.category_id = ANY(v_sub)), '[]')),
      auth.uid()
    RETURNING id INTO v_tid;
    v_trash := v_trash || v_tid;
  END LOOP;

  FOR r IN SELECT q.* FROM public.qb_questions q
            WHERE q.base_id = p_base_id AND q.id = ANY(coalesce(p_question_ids, '{}'))
              AND (q.category_id IS NULL OR NOT q.category_id = ANY(v_all_folders))
            ORDER BY q.ord LOOP
    INSERT INTO public.qb_trash (base_id, kind, label, origin_id, item_id, n_questions, n_folders, snapshot, deleted_by)
    VALUES (p_base_id, 'question', coalesce(r.payload->>'text', ''), r.category_id, r.id, 1, 0,
      jsonb_build_object(
        'folders', '[]'::jsonb,
        'questions', jsonb_build_array(to_jsonb(r)),
        'questionTags', coalesce((SELECT jsonb_agg(jsonb_build_object('question_id', l.question_id, 'tag_id', l.tag_id))
                                   FROM public.qb_question_tags l WHERE l.question_id = r.id), '[]')),
      auth.uid())
    RETURNING id INTO v_tid;
    v_trash := v_trash || v_tid;
  END LOOP;

  DELETE FROM public.qb_questions
   WHERE base_id = p_base_id
     AND (id = ANY(coalesce(p_question_ids, '{}')) OR category_id = ANY(v_all_folders));
  GET DIAGNOSTICS v_q = ROW_COUNT;
  DELETE FROM public.qb_categories WHERE base_id = p_base_id AND id = ANY(v_all_folders);
  GET DIAGNOSTICS v_c = ROW_COUNT;

  RETURN jsonb_build_object('questions', v_q, 'folders', v_c, 'trash', to_jsonb(v_trash));
END;
$$;
REVOKE ALL ON FUNCTION public.qb_delete_items(uuid, uuid[], uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_delete_items(uuid, uuid[], uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_import_folder(uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.qb_import_folder(uuid, text, jsonb, text);
CREATE FUNCTION "public"."qb_import_folder"("p_base_id" "uuid", "p_name" "text", "p_questions" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
declare
  v_base text := left(btrim(coalesce(p_name, '')), 80);
  v_name text;
  v_n int := 1;
  v_ord int;
  v_folder uuid;
  v_count int;
  v_suffix text;
begin
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  perform public._qb_assert_edit(p_base_id);
  if v_base = '' then
    return jsonb_build_object('ok', false, 'error', 'empty_name');
  end if;
  if jsonb_typeof(p_questions) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'error', 'invalid_payload');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('qb_root:' || p_base_id::text, 0));
  v_name := v_base;
  while exists (select 1 from public.qb_categories c
                 where c.base_id = p_base_id and c.parent_id is null and btrim(c.name) = v_name) loop
    v_n := v_n + 1;
    if v_n >= 1000 then
      return jsonb_build_object('ok', false, 'error', 'name_taken');
    end if;
    v_suffix := ' (' || v_n || ')';
    v_name := left(v_base, greatest(1, 80 - char_length(v_suffix))) || v_suffix;
  end loop;

  select coalesce(max(ord), 0) + 1 into v_ord from public.qb_categories
   where base_id = p_base_id and parent_id is null;
  insert into public.qb_categories (base_id, parent_id, name, ord)
  values (p_base_id, null, v_name, v_ord) returning id into v_folder;

  insert into public.qb_questions (base_id, category_id, ord, payload)
  select p_base_id, v_folder, s.ord,
         jsonb_build_object(
           'text', coalesce(s.item->>'text', ''),
           'answers', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'text', coalesce(a.item->>'text', ''),
                      'fixed_points', public._transfer_points(coalesce(a.item->'fixed_points', a.item->'points', '0'::jsonb)))
                    order by a.ord)
               from jsonb_array_elements(case when jsonb_typeof(s.item->'answers') = 'array'
                                               then s.item->'answers' else '[]'::jsonb end)
                    with ordinality a(item, ord)), '[]'::jsonb))
  from jsonb_array_elements(p_questions) with ordinality s(item, ord);
  get diagnostics v_count = row_count;

  return jsonb_build_object('ok', true, 'folder_id', v_folder, 'name', v_name, 'questions', v_count);
end;
$$;
REVOKE ALL ON FUNCTION public.qb_import_folder(uuid, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_import_folder(uuid, text, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_save_tag(uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.qb_save_tag(uuid, uuid, text, text, text);
CREATE FUNCTION "public"."qb_save_tag"("p_base_id" "uuid", "p_id" "uuid", "p_name" "text", "p_color" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $_$
DECLARE
  v_name text := left(regexp_replace(btrim(coalesce(p_name, '')), '^#', ''), 40);
  v_color text := coalesce(nullif(btrim(p_color), ''), '#4da3ff');
  v_before jsonb;
  v_id uuid;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || jsonb_build_array(jsonb_build_object('type','base_tag','id',p_id)), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  -- litery (także polskie, decyzja 2026-10-20), cyfry i _
  IF v_name !~ '^[a-zA-Z0-9_ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+$' THEN RAISE EXCEPTION 'qb:invalid' USING errcode = 'P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.qb_tags WHERE base_id = p_base_id AND public._qb_tag_key(name) = public._qb_tag_key(v_name)
              AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'qb:duplicate' USING errcode = 'P0001';
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.qb_tags (base_id, name, color, ord) VALUES (p_base_id, v_name, v_color, 9999)
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('id', v_id, 'before', NULL);
  END IF;

  SELECT jsonb_build_object('name', name, 'color', color) INTO v_before
    FROM public.qb_tags WHERE id = p_id AND base_id = p_base_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001'; END IF;
  UPDATE public.qb_tags SET name = v_name, color = v_color WHERE id = p_id;
  RETURN jsonb_build_object('id', p_id, 'before', v_before);
END;
$_$;
REVOKE ALL ON FUNCTION public.qb_save_tag(uuid, uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_save_tag(uuid, uuid, text, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_delete_tags(uuid, uuid[]);
DROP FUNCTION IF EXISTS public.qb_delete_tags(uuid, uuid[], text);
CREATE FUNCTION "public"."qb_delete_tags"("p_base_id" "uuid", "p_tag_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_before jsonb;
  v_ids uuid[];
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || coalesce((select jsonb_agg(jsonb_build_object('type','base_tag','id',x)) from unnest(p_tag_ids) x), '[]'::jsonb), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  SELECT coalesce(array_agg(id), '{}') INTO v_ids FROM public.qb_tags
   WHERE base_id = p_base_id AND id = ANY(coalesce(p_tag_ids, '{}'));
  IF cardinality(v_ids) <> (SELECT count(DISTINCT x) FROM unnest(coalesce(p_tag_ids, '{}')) x) THEN
    RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001';
  END IF;

  SELECT jsonb_build_object(
    'tags', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'color', color, 'ord', ord))
       FROM public.qb_tags WHERE id = ANY(v_ids)), '[]'),
    'questionLinks', coalesce((SELECT jsonb_agg(jsonb_build_object('question_id', question_id, 'tag_id', tag_id))
       FROM public.qb_question_tags WHERE tag_id = ANY(v_ids)), '[]'),
    'folderLinks', coalesce((SELECT jsonb_agg(jsonb_build_object('category_id', category_id, 'tag_id', tag_id))
       FROM public.qb_category_tags WHERE tag_id = ANY(v_ids)), '[]')
  ) INTO v_before;

  DELETE FROM public.qb_tags WHERE id = ANY(v_ids); -- przypisania: ON DELETE CASCADE
  RETURN v_before;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_delete_tags(uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_delete_tags(uuid, uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_set_tag_links(uuid, uuid[], uuid[], uuid[], boolean);
DROP FUNCTION IF EXISTS public.qb_set_tag_links(uuid, uuid[], uuid[], uuid[], boolean, text);
CREATE FUNCTION "public"."qb_set_tag_links"("p_base_id" "uuid", "p_tag_ids" "uuid"[], "p_question_ids" "uuid"[], "p_folder_ids" "uuid"[], "p_on" boolean, "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_q uuid[];
  v_folders uuid[];
  v_qlinks jsonb;
  v_flinks jsonb := '[]';
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || coalesce((select jsonb_agg(jsonb_build_object('type','base_tag','id',x)) from unnest(p_tag_ids) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_question','id',x)) from unnest(p_question_ids) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_folder','id',x,'subtree',true)) from unnest(p_folder_ids) x), '[]'::jsonb), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  PERFORM public._qb_assert_items(p_base_id, p_question_ids, p_folder_ids);
  IF (SELECT count(DISTINCT x) FROM unnest(coalesce(p_tag_ids, '{}')) x)
     <> (SELECT count(*) FROM public.qb_tags WHERE base_id = p_base_id AND id = ANY(coalesce(p_tag_ids, '{}'))) THEN
    RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001';
  END IF;

  SELECT coalesce(array_agg(id), '{}') INTO v_folders FROM public._qb_folder_subtree(p_base_id, p_folder_ids);
  SELECT coalesce(array_agg(DISTINCT id), '{}') INTO v_q FROM public.qb_questions
   WHERE base_id = p_base_id AND (id = ANY(coalesce(p_question_ids, '{}')) OR category_id = ANY(v_folders));

  IF p_on THEN
    WITH ins AS (
      INSERT INTO public.qb_question_tags (question_id, tag_id)
      SELECT q, t FROM unnest(v_q) q CROSS JOIN unnest(p_tag_ids) t
      WHERE NOT EXISTS (SELECT 1 FROM public.qb_question_tags l WHERE l.question_id = q AND l.tag_id = t)
      RETURNING question_id, tag_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('question_id', question_id, 'tag_id', tag_id)), '[]') INTO v_qlinks FROM ins;
  ELSE
    WITH del AS (
      DELETE FROM public.qb_question_tags WHERE question_id = ANY(v_q) AND tag_id = ANY(p_tag_ids)
      RETURNING question_id, tag_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('question_id', question_id, 'tag_id', tag_id)), '[]') INTO v_qlinks FROM del;
    WITH del AS (
      DELETE FROM public.qb_category_tags WHERE category_id = ANY(coalesce(p_folder_ids, '{}')) AND tag_id = ANY(p_tag_ids)
      RETURNING category_id, tag_id
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('category_id', category_id, 'tag_id', tag_id)), '[]') INTO v_flinks FROM del;
  END IF;

  RETURN jsonb_build_object('questionLinks', v_qlinks, 'folderLinks', v_flinks);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_set_tag_links(uuid, uuid[], uuid[], uuid[], boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_set_tag_links(uuid, uuid[], uuid[], uuid[], boolean, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_apply_tag_states(uuid, uuid[], uuid[], uuid[], uuid[]);
DROP FUNCTION IF EXISTS public.qb_apply_tag_states(uuid, uuid[], uuid[], uuid[], uuid[], text);
CREATE FUNCTION "public"."qb_apply_tag_states"("p_base_id" "uuid", "p_question_ids" "uuid"[], "p_folder_ids" "uuid"[], "p_on" "uuid"[], "p_off" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_added jsonb := '[]';
  v_removed jsonb := '[]';
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')) || coalesce((select jsonb_agg(jsonb_build_object('type','base_tag','id',x)) from unnest(coalesce(p_on,'{}') || coalesce(p_off,'{}')) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_question','id',x)) from unnest(p_question_ids) x), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('type','base_folder','id',x,'subtree',true)) from unnest(p_folder_ids) x), '[]'::jsonb), p_tab_id, 'qb:locked');
  IF cardinality(coalesce(p_on, '{}')) > 0 THEN
    v_added := public.qb_set_tag_links(p_base_id, p_on, p_question_ids, p_folder_ids, true)->'questionLinks';
  END IF;
  IF cardinality(coalesce(p_off, '{}')) > 0 THEN
    -- okno tagów dotyczy pytań: bez bezpośrednich przypisań folderów
    v_removed := public.qb_set_tag_links(p_base_id, p_off,
      (SELECT coalesce(array_agg(id), '{}') FROM public.qb_questions
        WHERE base_id = p_base_id AND (id = ANY(coalesce(p_question_ids, '{}'))
          OR category_id IN (SELECT id FROM public._qb_folder_subtree(p_base_id, p_folder_ids)))),
      NULL, false)->'questionLinks';
  END IF;
  RETURN jsonb_build_object('added', v_added, 'removed', v_removed);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_apply_tag_states(uuid, uuid[], uuid[], uuid[], uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_apply_tag_states(uuid, uuid[], uuid[], uuid[], uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_trash_restore(uuid, uuid[]);
DROP FUNCTION IF EXISTS public.qb_trash_restore(uuid, uuid[], text);
CREATE FUNCTION "public"."qb_trash_restore"("p_base_id" "uuid", "p_trash_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  r record;
  v_parent uuid;
  v_q jsonb := '[]';
  v_f jsonb := '[]';
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  IF (SELECT count(DISTINCT x) FROM unnest(coalesce(p_trash_ids, '{}')) x)
     <> (SELECT count(*) FROM public.qb_trash WHERE base_id = p_base_id AND id = ANY(coalesce(p_trash_ids, '{}'))) THEN
    RAISE EXCEPTION 'qb:gone' USING errcode = 'P0001';
  END IF;

  FOR r IN SELECT * FROM public.qb_trash
            WHERE base_id = p_base_id AND id = ANY(p_trash_ids)
            ORDER BY deleted_at, id
            FOR UPDATE LOOP
    -- miejsce: dawny folder, jeśli nadal jest w bazie, inaczej korzeń
    SELECT id INTO v_parent FROM public.qb_categories WHERE id = r.origin_id AND base_id = p_base_id;

    INSERT INTO public.qb_categories (id, base_id, parent_id, name, ord, created_at, updated_at)
    SELECT f.id, p_base_id,
           CASE WHEN f.id = r.item_id THEN v_parent ELSE f.parent_id END,
           f.name, f.ord, f.created_at, f.updated_at
      FROM jsonb_populate_recordset(NULL::public.qb_categories, r.snapshot->'folders') f
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.qb_questions (id, base_id, category_id, ord, payload, created_at, updated_at, updated_by)
    SELECT q.id, p_base_id,
           CASE WHEN r.kind = 'question' THEN v_parent ELSE q.category_id END,
           q.ord, q.payload, q.created_at, q.updated_at, q.updated_by
      FROM jsonb_populate_recordset(NULL::public.qb_questions, r.snapshot->'questions') q
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.qb_question_tags (question_id, tag_id)
    SELECT (l->>'question_id')::uuid, (l->>'tag_id')::uuid
      FROM jsonb_array_elements(coalesce(r.snapshot->'questionTags', '[]')) l
     WHERE EXISTS (SELECT 1 FROM public.qb_tags t WHERE t.id = (l->>'tag_id')::uuid AND t.base_id = p_base_id)
       AND EXISTS (SELECT 1 FROM public.qb_questions q WHERE q.id = (l->>'question_id')::uuid AND q.base_id = p_base_id)
    ON CONFLICT DO NOTHING;

    IF r.kind = 'folder' THEN v_f := v_f || to_jsonb(r.item_id); ELSE v_q := v_q || to_jsonb(r.item_id); END IF;
    DELETE FROM public.qb_trash WHERE id = r.id;
  END LOOP;

  RETURN jsonb_build_object('questions', v_q, 'folders', v_f);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_trash_restore(uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_trash_restore(uuid, uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_trash_purge(uuid, uuid[]);
DROP FUNCTION IF EXISTS public.qb_trash_purge(uuid, uuid[], text);
CREATE FUNCTION "public"."qb_trash_purge"("p_base_id" "uuid", "p_trash_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_n int;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);
  DELETE FROM public.qb_trash
   WHERE base_id = p_base_id AND (p_trash_ids IS NULL OR id = ANY(p_trash_ids));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_trash_purge(uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_trash_purge(uuid, uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_restore_positions(uuid, jsonb);
DROP FUNCTION IF EXISTS public.qb_restore_positions(uuid, jsonb, text);
CREATE FUNCTION "public"."qb_restore_positions"("p_base_id" "uuid", "p_positions" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);

  UPDATE public.qb_categories c
     SET parent_id = CASE WHEN EXISTS (SELECT 1 FROM public.qb_categories p
                                        WHERE p.id = (x->>'parent_id')::uuid AND p.base_id = p_base_id)
                          THEN (x->>'parent_id')::uuid END,
         ord = coalesce((x->>'ord')::int, c.ord)
    FROM jsonb_array_elements(coalesce(p_positions->'folders', '[]')) x
   WHERE c.id = (x->>'id')::uuid AND c.base_id = p_base_id;

  UPDATE public.qb_questions q
     SET category_id = CASE WHEN EXISTS (SELECT 1 FROM public.qb_categories p
                                          WHERE p.id = (x->>'category_id')::uuid AND p.base_id = p_base_id)
                            THEN (x->>'category_id')::uuid END,
         ord = coalesce((x->>'ord')::int, q.ord),
         updated_by = auth.uid()
    FROM jsonb_array_elements(coalesce(p_positions->'questions', '[]')) x
   WHERE q.id = (x->>'id')::uuid AND q.base_id = p_base_id;

  -- przywrócone położenie nie może zrobić cyklu (ktoś mógł w międzyczasie
  -- przenieść rodzica do środka): taki folder ląduje w korzeniu
  UPDATE public.qb_categories c SET parent_id = NULL
   WHERE c.base_id = p_base_id
     AND c.id IN (SELECT (x->>'id')::uuid FROM jsonb_array_elements(coalesce(p_positions->'folders', '[]')) x)
     AND c.parent_id IN (SELECT id FROM public._qb_folder_subtree(p_base_id, ARRAY[c.id]));
END;
$$;
REVOKE ALL ON FUNCTION public.qb_restore_positions(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_restore_positions(uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_restore_tags(uuid, jsonb);
DROP FUNCTION IF EXISTS public.qb_restore_tags(uuid, jsonb, text);
CREATE FUNCTION "public"."qb_restore_tags"("p_base_id" "uuid", "p_snapshot" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(coalesce(p_snapshot->'tags', '[]')) x
      JOIN public.qb_tags t ON t.base_id = p_base_id AND public._qb_tag_key(t.name) = public._qb_tag_key(x->>'name') AND t.id <> (x->>'id')::uuid
  ) THEN
    RAISE EXCEPTION 'qb:duplicate' USING errcode = 'P0001';
  END IF;

  INSERT INTO public.qb_tags (id, base_id, name, color, ord)
  SELECT (x->>'id')::uuid, p_base_id, x->>'name', coalesce(x->>'color', '#4da3ff'), coalesce((x->>'ord')::int, 9999)
    FROM jsonb_array_elements(coalesce(p_snapshot->'tags', '[]')) x
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.qb_question_tags (question_id, tag_id)
  SELECT DISTINCT (x->>'question_id')::uuid, (x->>'tag_id')::uuid
    FROM jsonb_array_elements(coalesce(p_snapshot->'questionLinks', '[]')) x
   WHERE EXISTS (SELECT 1 FROM public.qb_questions q WHERE q.id = (x->>'question_id')::uuid AND q.base_id = p_base_id)
     AND EXISTS (SELECT 1 FROM public.qb_tags t WHERE t.id = (x->>'tag_id')::uuid AND t.base_id = p_base_id)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.qb_category_tags (category_id, tag_id)
  SELECT DISTINCT (x->>'category_id')::uuid, (x->>'tag_id')::uuid
    FROM jsonb_array_elements(coalesce(p_snapshot->'folderLinks', '[]')) x
   WHERE EXISTS (SELECT 1 FROM public.qb_categories c WHERE c.id = (x->>'category_id')::uuid AND c.base_id = p_base_id)
     AND EXISTS (SELECT 1 FROM public.qb_tags t WHERE t.id = (x->>'tag_id')::uuid AND t.base_id = p_base_id)
     -- qb_category_tags nie ma klucza głównego: bez duplikatów ręcznie
     AND NOT EXISTS (SELECT 1 FROM public.qb_category_tags l
                      WHERE l.category_id = (x->>'category_id')::uuid AND l.tag_id = (x->>'tag_id')::uuid);
END;
$$;
REVOKE ALL ON FUNCTION public.qb_restore_tags(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_restore_tags(uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.qb_restore_tag_links(uuid, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.qb_restore_tag_links(uuid, jsonb, jsonb, text);
CREATE FUNCTION "public"."qb_restore_tag_links"("p_base_id" "uuid", "p_add" "jsonb", "p_remove" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','base','id',p_base_id,'mode','shared')), p_tab_id, 'qb:locked');
  PERFORM public._qb_assert_edit(p_base_id);

  DELETE FROM public.qb_question_tags l
   USING jsonb_array_elements(coalesce(p_remove, '[]')) x
   WHERE l.question_id = (x->>'question_id')::uuid AND l.tag_id = (x->>'tag_id')::uuid
     AND EXISTS (SELECT 1 FROM public.qb_tags t WHERE t.id = l.tag_id AND t.base_id = p_base_id);

  INSERT INTO public.qb_question_tags (question_id, tag_id)
  SELECT DISTINCT (x->>'question_id')::uuid, (x->>'tag_id')::uuid
    FROM jsonb_array_elements(coalesce(p_add, '[]')) x
   WHERE EXISTS (SELECT 1 FROM public.qb_questions q WHERE q.id = (x->>'question_id')::uuid AND q.base_id = p_base_id)
     AND EXISTS (SELECT 1 FROM public.qb_tags t WHERE t.id = (x->>'tag_id')::uuid AND t.base_id = p_base_id)
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.qb_restore_tag_links(uuid, jsonb, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_restore_tag_links(uuid, jsonb, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_open(uuid, text);
DROP FUNCTION IF EXISTS public.poll_open(uuid, text, text);
CREATE FUNCTION "public"."poll_open"("p_game_id" "uuid", "p_key" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);
  PERFORM public._poll_open_unchecked(p_game_id, p_key);
END $$;
REVOKE ALL ON FUNCTION public.poll_open(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_open(uuid, text, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_stop(uuid);
DROP FUNCTION IF EXISTS public.poll_stop(uuid, text);
CREATE FUNCTION "public"."poll_stop"("p_game_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;

  IF v_type NOT IN ('poll_text', 'poll_points') THEN
    RAISE EXCEPTION 'not_a_poll';
  END IF;
  IF v_status = 'poll_stopped' THEN
    RETURN jsonb_build_object('ok', true, 'changed', false, 'status', 'poll_stopped');
  END IF;
  IF v_status <> 'poll_open' THEN
    RAISE EXCEPTION 'poll_not_open';
  END IF;

  UPDATE public.games SET status = 'poll_stopped', updated_at = now() WHERE id = p_game_id;

  RETURN jsonb_build_object('ok', true, 'changed', true, 'status', 'poll_stopped');
END $$;
REVOKE ALL ON FUNCTION public.poll_stop(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_stop(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_resume(uuid);
DROP FUNCTION IF EXISTS public.poll_resume(uuid, text);
CREATE FUNCTION "public"."poll_resume"("p_game_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;

  IF v_type NOT IN ('poll_text', 'poll_points') THEN
    RAISE EXCEPTION 'not_a_poll';
  END IF;
  IF v_status = 'poll_open' THEN
    RETURN jsonb_build_object('ok', true, 'changed', false, 'status', 'poll_open');
  END IF;
  IF v_status <> 'poll_stopped' THEN
    RAISE EXCEPTION 'poll_not_stopped';
  END IF;

  UPDATE public.games SET status = 'poll_open', updated_at = now() WHERE id = p_game_id;

  RETURN jsonb_build_object('ok', true, 'changed', true, 'status', 'poll_open');
END $$;
REVOKE ALL ON FUNCTION public.poll_resume(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_resume(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_abort(uuid);
DROP FUNCTION IF EXISTS public.poll_abort(uuid, text);
CREATE FUNCTION "public"."poll_abort"("p_game_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;

  IF v_type NOT IN ('poll_text', 'poll_points') THEN
    RAISE EXCEPTION 'not_a_poll';
  END IF;
  IF v_status NOT IN ('poll_open', 'poll_stopped', 'ready') THEN
    RAISE EXCEPTION 'poll_not_abortable';
  END IF;

  RETURN jsonb_build_object('ok', true, 'share_key_poll', public._game_poll_reset(p_game_id));
END $$;
REVOKE ALL ON FUNCTION public.poll_abort(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_abort(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_points_tally(uuid);
DROP FUNCTION IF EXISTS public.poll_points_tally(uuid, text);
CREATE FUNCTION "public"."poll_points_tally"("p_game_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
  v_chk jsonb;
  v_bad int;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;
  IF v_type <> 'poll_points' THEN RAISE EXCEPTION 'wrong_type'; END IF;
  IF v_status <> 'poll_stopped' THEN RAISE EXCEPTION 'poll_not_stopped'; END IF;

  -- ponownie próg 10 pełnych ankiet (starszy klient / usunięte głosy)
  v_chk := public.game_poll_close_check(p_game_id);
  IF NOT coalesce((v_chk->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'poll_close_blocked:%:%', coalesce(v_chk->>'code', 'unknownType'),
      coalesce(v_chk->'params'->>'n', '') USING ERRCODE = 'P0001';
  END IF;

  PERFORM public._poll_points_normalize(p_game_id);

  SELECT q.ord INTO v_bad
  FROM public.questions q
  WHERE q.game_id = p_game_id
    AND (SELECT count(*) FROM public.answers a WHERE a.question_id = q.id AND a.fixed_points >= 4) < 3
  ORDER BY q.ord LIMIT 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'poll_close_blocked:closeMinPoints:%', v_bad USING ERRCODE = 'P0001';
  END IF;

  PERFORM public._poll_finish_tally(p_game_id);
  RETURN jsonb_build_object('ok', true, 'status', 'ready');
END $$;
REVOKE ALL ON FUNCTION public.poll_points_tally(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_points_tally(uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_text_tally_apply(uuid, jsonb);
DROP FUNCTION IF EXISTS public.poll_text_tally_apply(uuid, jsonb, text);
CREATE FUNCTION "public"."poll_text_tally_apply"("p_game_id" "uuid", "p_payload" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
  v_chk jsonb;
  v_n int;
  q record;
  item jsonb;
  v_all jsonb := '{}'::jsonb;
  v_ans jsonb;
  v_sum bigint;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;
  IF v_type <> 'poll_text' THEN RAISE EXCEPTION 'wrong_type'; END IF;
  IF v_status <> 'poll_stopped' THEN RAISE EXCEPTION 'poll_not_stopped'; END IF;
  IF jsonb_typeof(p_payload->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_payload'; END IF;

  v_chk := public.game_poll_close_check(p_game_id);
  IF NOT coalesce((v_chk->>'ok')::boolean, false) THEN
    RAISE EXCEPTION 'poll_close_blocked:%:%', coalesce(v_chk->>'code', 'unknownType'),
      coalesce(v_chk->'params'->>'n', '') USING ERRCODE = 'P0001';
  END IF;
  v_n := (v_chk->'params'->>'n')::int;

  -- najpierw policz i zwaliduj wszystkie pytania, dopiero potem zapisuj
  FOR q IN SELECT id, ord FROM public.questions WHERE game_id = p_game_id ORDER BY ord LOOP
    SELECT i INTO item FROM jsonb_array_elements(p_payload->'items') AS i
    WHERE i->>'question_id' = q.id::text LIMIT 1;

    -- liczby głosów z klienta nie mogą przekroczyć pełnych ankiet (nieaktualny podgląd)
    SELECT coalesce(sum(CASE WHEN jsonb_typeof(a->'count') = 'number' THEN greatest(0, floor((a->>'count')::numeric)) ELSE 0 END), 0)
      INTO v_sum FROM jsonb_array_elements(CASE WHEN jsonb_typeof(item->'answers') = 'array' THEN item->'answers' ELSE '[]' END) a;
    IF v_sum > v_n THEN
      RAISE EXCEPTION 'poll_close_blocked:tallyStale:%', q.ord USING ERRCODE = 'P0001';
    END IF;

    BEGIN
      SELECT coalesce(jsonb_agg(jsonb_build_object('text', c.atext, 'points', c.points) ORDER BY c.ord), '[]'::jsonb)
        INTO v_ans
      FROM public._poll_text_tally_select(item->'answers', item->'selected', v_n) c;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM = 'tally_selection' THEN
        RAISE EXCEPTION 'poll_close_blocked:tallySelection:%', q.ord USING ERRCODE = 'P0001';
      END IF;
      RAISE;
    END;

    IF item IS NULL OR jsonb_array_length(v_ans) < 3 THEN
      RAISE EXCEPTION 'poll_close_blocked:closeMinText:%', q.ord USING ERRCODE = 'P0001';
    END IF;
    v_all := v_all || jsonb_build_object(q.id::text, v_ans);
  END LOOP;

  FOR q IN SELECT id FROM public.questions WHERE game_id = p_game_id LOOP
    DELETE FROM public.answers WHERE question_id = q.id;
    INSERT INTO public.answers (question_id, ord, text, fixed_points)
    SELECT q.id, a.i, a.x->>'text', (a.x->>'points')::int
    FROM jsonb_array_elements(v_all->(q.id::text)) WITH ORDINALITY AS a(x, i);
  END LOOP;

  PERFORM public._poll_finish_tally(p_game_id);
  RETURN jsonb_build_object('ok', true, 'status', 'ready');
END $$;
REVOKE ALL ON FUNCTION public.poll_text_tally_apply(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_text_tally_apply(uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_text_tally_draft_save(uuid, jsonb);
DROP FUNCTION IF EXISTS public.poll_text_tally_draft_save(uuid, jsonb, text);
CREATE FUNCTION "public"."poll_text_tally_draft_save"("p_game_id" "uuid", "p_draft" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_type text;
  v_status text;
  v_at timestamptz := now();
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  PERFORM public._poll_assert_owner(p_game_id);

  SELECT g.type::text, g.status::text INTO v_type, v_status
  FROM public.games g WHERE g.id = p_game_id FOR UPDATE;

  IF v_type <> 'poll_text' THEN
    RAISE EXCEPTION 'wrong_type';
  END IF;
  IF v_status <> 'poll_stopped' THEN
    RAISE EXCEPTION 'poll_not_stopped';
  END IF;

  IF p_draft IS NULL OR p_draft = 'null'::jsonb THEN
    DELETE FROM public.poll_tally_drafts WHERE game_id = p_game_id;
    RETURN jsonb_build_object('ok', true, 'saved_at', NULL);
  END IF;
  IF octet_length(p_draft::text) > 524288 THEN
    RAISE EXCEPTION 'draft_too_large';
  END IF;

  INSERT INTO public.poll_tally_drafts (game_id, draft, updated_at)
  VALUES (p_game_id, p_draft, v_at)
  ON CONFLICT (game_id) DO UPDATE SET draft = excluded.draft, updated_at = excluded.updated_at;

  RETURN jsonb_build_object('ok', true, 'saved_at', v_at);
END $$;
REVOKE ALL ON FUNCTION public.poll_text_tally_draft_save(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_text_tally_draft_save(uuid, jsonb, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_share_send(uuid, uuid[], uuid[]);
DROP FUNCTION IF EXISTS public.poll_share_send(uuid, uuid[], uuid[], text);
CREATE FUNCTION "public"."poll_share_send"("p_game_id" "uuid", "p_friend_ids" "uuid"[], "p_subscriber_ids" "uuid"[], "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
DECLARE identity jsonb; result jsonb; item jsonb;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
 SELECT to_jsonb(u) INTO identity FROM auth.users u WHERE u.id=auth.uid();
 IF NOT public._account_is_registered(auth.uid(),identity) THEN RETURN jsonb_build_object('ok',false,'err','registered_account_required'); END IF;
 FOR attempt IN 1..1000 LOOP
  BEGIN
   result:=public._mail_original361_poll_share_send(p_game_id,p_friend_ids,p_subscriber_ids);
   IF result->>'ok'='true' THEN
    FOR item IN SELECT value FROM jsonb_array_elements(coalesce(result->'mail','[]'::jsonb)) LOOP
     PERFORM public._mail_allocate_notification('poll',(item->>'task_id')::uuid,'poll:share');
    END LOOP;
   END IF;
   RETURN result;
  EXCEPTION WHEN lock_not_available THEN IF attempt=1000 THEN RAISE; END IF; END;
  PERFORM pg_sleep(.01);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.poll_share_send(uuid, uuid[], uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_share_send(uuid, uuid[], uuid[], text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_share_remind(uuid, uuid);
DROP FUNCTION IF EXISTS public.poll_share_remind(uuid, uuid, text);
CREATE FUNCTION "public"."poll_share_remind"("p_game_id" "uuid", "p_task_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
DECLARE identity jsonb; result jsonb; item jsonb;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
 SELECT to_jsonb(u) INTO identity FROM auth.users u WHERE u.id=auth.uid();
 IF NOT public._account_is_registered(auth.uid(),identity) THEN RETURN jsonb_build_object('ok',false,'err','registered_account_required'); END IF;
 FOR attempt IN 1..1000 LOOP
  BEGIN
   result:=public._mail_original361_poll_share_remind(p_game_id,p_task_id);
   IF result->>'ok'='true' THEN
    FOR item IN SELECT value FROM jsonb_array_elements(coalesce(result->'mail','[]'::jsonb)) LOOP
     PERFORM public._mail_allocate_notification('poll',(item->>'task_id')::uuid,'poll:share');
    END LOOP;
   END IF;
   RETURN result;
  EXCEPTION WHEN lock_not_available THEN IF attempt=1000 THEN RAISE; END IF; END;
  PERFORM pg_sleep(.01);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.poll_share_remind(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_share_remind(uuid, uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.poll_share_remove(uuid, uuid);
DROP FUNCTION IF EXISTS public.poll_share_remove(uuid, uuid, text);
CREATE FUNCTION "public"."poll_share_remove"("p_game_id" "uuid", "p_task_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
DECLARE uid uuid:=auth.uid(); identity jsonb; t public.poll_tasks%rowtype; g public.games%rowtype; voter text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
 SELECT to_jsonb(u) INTO identity FROM auth.users u WHERE u.id=uid;
 IF NOT public._account_is_registered(uid,identity) THEN RETURN jsonb_build_object('ok',false,'err','registered_account_required'); END IF;
 SELECT * INTO g FROM public.games WHERE id=p_game_id AND owner_id=uid FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'err','not_owner'); END IF;
 SELECT * INTO t FROM public.poll_tasks WHERE id=p_task_id AND game_id=p_game_id AND owner_id=uid FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'err','task_not_found'); END IF;
 voter:=public.poll_task_voter_token(t.id);
 DELETE FROM public.poll_votes WHERE game_id=p_game_id AND voter_token=voter;
 DELETE FROM public.poll_text_entries WHERE game_id=p_game_id AND voter_token=voter;
 UPDATE public.poll_tasks SET status='cancelled',cancelled_at=coalesce(cancelled_at,now()) WHERE id=t.id;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.poll_share_remove(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.poll_share_remove(uuid, uuid, text) TO authenticated;

DROP FUNCTION IF EXISTS public.game_change_type(uuid, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.game_change_type(uuid, text, boolean, boolean, text);
CREATE FUNCTION "public"."game_change_type"("p_game_id" "uuid", "p_type" "text", "p_reset" boolean DEFAULT false, "p_keep" boolean DEFAULT false, "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  g record;
  v_edit jsonb;
  v_removed int := 0;
  v_cleared int := 0;
  v_reset boolean := false;
  v_keep boolean := false;
begin
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','game','id',p_game_id)), p_tab_id, 'resource_locked');
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if p_type is null or p_type not in ('prepared', 'poll_points', 'poll_text') then
    return jsonb_build_object('ok', false, 'error', 'invalid_type');
  end if;

  select id, type::text as type, status::text as status into g
  from public.games where id = p_game_id and owner_id = v_uid
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
  end if;

  v_edit := public.game_rules_compute(g.id, g.type, g.status)->'edit';
  if not coalesce((v_edit->>'ok')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'edit_blocked', 'code', v_edit->>'code');
  end if;
  if public._game_control_active(g.id) then
    return jsonb_build_object('ok', false, 'error', 'edit_blocked', 'code', 'controlActive');
  end if;
  if coalesce((v_edit->>'needs_reset')::boolean, false) then
    if not coalesce(p_reset, false) then
      return jsonb_build_object('ok', false, 'error', 'needs_reset');
    end if;
    -- Wyniki zamkniętej ankiety: zachowanie tylko przy zmianie na typ, który je wykorzysta.
    v_keep := coalesce(p_keep, false) and p_type <> g.type and p_type <> 'poll_text';
    perform public._game_poll_clear(g.id, not (v_keep and p_type = 'prepared'));
    -- Tekstowa: odpowiedzi pochodzą z ankiety -- bez zachowania zostają same pytania.
    if not v_keep and g.type = 'poll_text' and p_type <> g.type then
      delete from public.answers a using public.questions q
       where q.id = a.question_id and q.game_id = g.id;
      get diagnostics v_removed = row_count;
    end if;
    v_reset := true;
  end if;

  if p_type = g.type then
    return jsonb_build_object('ok', true, 'changed', v_reset, 'type', g.type, 'reset', v_reset);
  end if;

  if p_type = 'poll_text' then
    delete from public.answers a using public.questions q
     where q.id = a.question_id and q.game_id = g.id;
    get diagnostics v_removed = row_count;
  elsif p_type = 'poll_points' then
    update public.answers a set fixed_points = 0
      from public.questions q
     where q.id = a.question_id and q.game_id = g.id and a.fixed_points <> 0;
    get diagnostics v_cleared = row_count;
  end if;

  update public.games
     set type = p_type::public.game_type, status = 'draft',
         poll_opened_at = null, poll_closed_at = null, updated_at = now()
   where id = g.id;

  return jsonb_build_object('ok', true, 'changed', true, 'type', p_type, 'reset', v_reset,
                            'kept', v_keep, 'removed_answers', v_removed, 'cleared_points', v_cleared);
end;
$$;
REVOKE ALL ON FUNCTION public.game_change_type(uuid, text, boolean, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.game_change_type(uuid, text, boolean, boolean, text) TO authenticated;

DROP FUNCTION IF EXISTS public.restore_my_demo(text);
DROP FUNCTION IF EXISTS public.restore_my_demo(text, text);
CREATE FUNCTION "public"."restore_my_demo"("p_lang" "text" DEFAULT 'pl'::"text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_lang text;
BEGIN
  -- E31: zasób otwarty w innej karcie / na innym urządzeniu — odmowa przed zmianą
  PERFORM public._locks_assert(jsonb_build_array(jsonb_build_object('type','my_demo')), p_tab_id, 'resource_locked');
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  v_lang := lower(trim(coalesce(p_lang, 'pl')));
  IF v_lang NOT IN ('pl', 'en', 'uk') THEN v_lang := 'pl'; END IF;

  DELETE FROM public.user_logos WHERE user_id = v_uid AND is_demo = true;
  DELETE FROM public.question_bases WHERE owner_id = v_uid AND is_demo = true;
  DELETE FROM public.games WHERE owner_id = v_uid AND is_demo = true;

  PERFORM public.seed_demo_for_user(v_uid, v_lang);
END;
$$;
REVOKE ALL ON FUNCTION public.restore_my_demo(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_my_demo(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
