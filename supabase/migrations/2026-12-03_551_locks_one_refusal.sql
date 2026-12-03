-- 551 (E31, zlecenie właściciela 2026-12-03 „trzeba ujednolicić”): jedna postać
-- odmowy przy blokadzie w całej bazie — wyjątek 'resource_locked' (P0001),
-- DETAIL = { type, id, context, same_user } (co, które, gdzie otwarte, czy to
-- ten sam użytkownik). Dotąd trzy postacie: { ok:false, error:'locked' }
-- (_game_edit_refusal, logo_create), { ok:false, in_use:true, reason:'locked' }
-- (*_checked) i wyjątki z 550 ('qb:locked' / 'resource_locked').
-- Warunki blokad bez zmian — podmienione są tylko instrukcje odmowy.

CREATE OR REPLACE FUNCTION public._locks_raise(p_type text, p_id uuid, p_context text, p_holder uuid)
RETURNS void
LANGUAGE plpgsql SET search_path TO 'public' AS $$
begin
  raise exception 'resource_locked' using errcode = 'P0001',
    detail = jsonb_build_object('type', p_type, 'id', p_id, 'context', p_context,
                                'same_user', p_holder is not null and p_holder = auth.uid())::text;
end;
$$;
REVOKE ALL ON FUNCTION public._locks_raise(text, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._locks_raise(text, uuid, text, uuid) TO authenticated;

-- 550: _locks_assert zgłasza tę samą odmowę (p_code zostaje w sygnaturze, bez znaczenia)
CREATE OR REPLACE FUNCTION public._locks_assert(p_resources jsonb, p_tab text, p_code text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  b jsonb := public._locks_first_blocker(p_resources, nullif(p_tab, ''));
begin
  if b is not null then
    raise exception 'resource_locked' using errcode = 'P0001',
      detail = jsonb_build_object('type', b->>'type', 'id', b->>'id', 'context', b->>'context', 'same_user', coalesce((b->>'same_user')::boolean, false))::text;
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public._locks_assert(jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._locks_assert(jsonb, text, text) TO authenticated;

-- Starsze funkcje: odmowa przez _locks_raise zamiast wyniku 'locked' / in_use
CREATE OR REPLACE FUNCTION "public"."_game_edit_refusal"("p_game_id" "uuid", "p_tab_id" "text", "p_reset" boolean, "p_content" boolean DEFAULT true) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  g record;
  v_edit jsonb;
  b public.edit_locks;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select id, type::text as type, status::text as status into g
  from public.games where id = p_game_id and owner_id = v_uid
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('game:' || p_game_id::text, 0));
  select * into b from public.edit_lock_blockers('game', p_game_id, 'exclusive', p_tab_id) limit 1;
  if found then
    perform public._locks_raise('game', p_game_id, b.holder_context, b.holder_user_id);
  end if;

  if not p_content then
    return null;
  end if;
  if public._game_control_active(g.id) then
    return jsonb_build_object('ok', false, 'error', 'edit_blocked', 'code', 'controlActive');
  end if;
  v_edit := public.game_rules_compute(g.id, g.type, g.status)->'edit';
  if not coalesce((v_edit->>'ok')::boolean, false) then
    return jsonb_build_object('ok', false, 'error', 'edit_blocked', 'code', v_edit->>'code');
  end if;
  if coalesce((v_edit->>'needs_reset')::boolean, false) then
    if not coalesce(p_reset, false) then
      return jsonb_build_object('ok', false, 'error', 'needs_reset');
    end if;
    perform public._game_poll_reset(g.id);
  end if;
  return null;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."delete_resource_checked"("p_resource_type" "text", "p_resource_id" "uuid", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_blocker public.edit_locks;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if p_resource_type = 'game' then
    if not exists (select 1 from public.games where id = p_resource_id and owner_id = v_uid) then
      return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
    end if;

    -- 312: otwarta ankieta nie blokuje usunięcia (zostaje przerwana: głosy, sesje
    -- i zaproszenia znikają kaskadą). Blokuje tylko zajęta blokada gry.

    -- 316: game:G trzymane przez inną kartę (wyłączne albo współdzielone)
    select * into v_blocker
    from public.edit_lock_blockers('game', p_resource_id, 'exclusive', p_tab_id)
    limit 1;

    if found then
      perform public._locks_raise('game', p_resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
    end if;

    -- 312: maile w kolejce z zaproszeniami do ankiety tej gry (link
    -- go?t=<token> w treści; mail_queue nie ma kolumny z identyfikatorem gry).
    delete from public.mail_queue q
    using public.poll_tasks pt
    where pt.game_id = p_resource_id
      and position(('go?t=' || pt.token::text) in q.html) > 0;


    delete from public.games where id = p_resource_id;
    return jsonb_build_object('ok', true);

  elsif p_resource_type = 'logo' then
    if not exists (select 1 from public.user_logos where id = p_resource_id and user_id = v_uid) then
      return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
    end if;

    -- 316: logo:L w innej karcie albo pula logo (logos) trzymana przez kogoś
    -- innego -- jedna reguła zgodności zamiast kontekstów settings / control.
    select * into v_blocker
    from public.edit_lock_blockers('logo', p_resource_id, 'exclusive', p_tab_id)
    limit 1;

    if found then
      perform public._locks_raise(v_blocker.resource_type, v_blocker.resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
    end if;

    delete from public.user_logos where id = p_resource_id;
    return jsonb_build_object('ok', true);

  elsif p_resource_type = 'base' then
    if not exists (select 1 from public.question_bases where id = p_resource_id and owner_id = v_uid) then
      return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
    end if;

    -- 316: base:B trzymane (współdzielone -- eksplorator, albo wyłączne) przez
    -- kogoś innego.
    select * into v_blocker
    from public.edit_lock_blockers('base', p_resource_id, 'exclusive', p_tab_id)
    limit 1;

    if found then
      perform public._locks_raise('base', p_resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
    end if;

    -- Którykolwiek element WEWNĄTRZ tej bazy (pytanie/folder/tag) ma teraz
    -- aktywną sesję edycji (Warstwa 1, migracja 257) -- usunięcie całej
    -- bazy skasowałoby go (CASCADE) spod ręki edytującego bez ostrzeżenia.
    if exists (
      select 1 from public.edit_locks l
      where l.heartbeat_at > now() - public.edit_lock_ttl()  -- 316: TTL
        and l.holder_tab_id is distinct from p_tab_id
        and (
          (l.resource_type = 'base_question' and exists (
            select 1 from public.qb_questions q where q.id = l.resource_id and q.base_id = p_resource_id
          ))
          or (l.resource_type = 'base_folder' and exists (
            select 1 from public.qb_categories c where c.id = l.resource_id and c.base_id = p_resource_id
          ))
          or (l.resource_type = 'base_tag' and exists (
            select 1 from public.qb_tags t where t.id = l.resource_id and t.base_id = p_resource_id
          ))
        )
    ) then
      perform public._locks_raise('base_item', p_resource_id, 'base-explorer', null);
    end if;

    delete from public.question_bases where id = p_resource_id;
    return jsonb_build_object('ok', true);

  else
    return jsonb_build_object('ok', false, 'error', 'unknown_resource_type');
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION "public"."rename_resource_checked"("p_resource_type" "text", "p_resource_id" "uuid", "p_name" "text", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_name text := trim(coalesce(p_name, ''));
  v_blocker public.edit_locks;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if v_name = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;

  if p_resource_type = 'game' then
    if not exists (select 1 from public.games where id = p_resource_id and owner_id = v_uid) then
      return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
    end if;
    select * into v_blocker from public.edit_lock_blockers('game', p_resource_id, 'exclusive', p_tab_id) limit 1;
    if found then
      perform public._locks_raise('game', p_resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
    end if;
    update public.games set name = v_name where id = p_resource_id and owner_id = v_uid;

  elsif p_resource_type = 'base' then
    if not exists (select 1 from public.question_bases where id = p_resource_id and owner_id = v_uid) then
      return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
    end if;
    select * into v_blocker from public.edit_lock_blockers('base', p_resource_id, 'exclusive', p_tab_id) limit 1;
    if found then
      perform public._locks_raise('base', p_resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
    end if;
    update public.question_bases set name = v_name, updated_at = now()
     where id = p_resource_id and owner_id = v_uid;

  elsif p_resource_type = 'logo' then
    return public.update_logo_checked(p_resource_id, jsonb_build_object('name', v_name), p_tab_id);

  else
    return jsonb_build_object('ok', false, 'error', 'unknown_resource_type');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

CREATE OR REPLACE FUNCTION "public"."logo_create"("p_name" "text", "p_type" "text", "p_payload" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_name text := left(btrim(coalesce(p_name, '')), 80);
  v_id uuid;
  b public.edit_locks;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if v_name = '' then
    return jsonb_build_object('ok', false, 'error', 'empty_name');
  end if;
  if p_type is null or p_type not in ('GLYPH_30x10', 'PIX_150x70') then
    return jsonb_build_object('ok', false, 'error', 'invalid_type');
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_payload');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('logos:' || v_uid::text, 0));
  select * into b from public.edit_lock_blockers('logos', v_uid, 'exclusive', p_tab_id) limit 1;
  if found then
    perform public._locks_raise('logos', v_uid, b.holder_context, b.holder_user_id);
  end if;
  if exists (select 1 from public.user_logos where user_id = v_uid and name = v_name) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;
  insert into public.user_logos (user_id, name, type, payload)
  values (v_uid, v_name, p_type, p_payload) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'name', v_name);
end;
$$;

CREATE OR REPLACE FUNCTION "public"."update_logo_checked"("p_logo_id" "uuid", "p_patch" "jsonb", "p_tab_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_blocker public.edit_locks;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if not exists (select 1 from public.user_logos where id = p_logo_id and user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_forbidden');
  end if;

  -- 316: to logo (inna karta) albo cała pula logo (Control / ustawienia gry)
  -- trzymane przez kogoś innego.
  select * into v_blocker
  from public.edit_lock_blockers('logo', p_logo_id, 'exclusive', p_tab_id)
  limit 1;

  if found then
    perform public._locks_raise(v_blocker.resource_type, v_blocker.resource_id, v_blocker.holder_context, v_blocker.holder_user_id);
  end if;

  update public.user_logos
  set
    name = coalesce(p_patch->>'name', name),
    type = coalesce(p_patch->>'type', type),
    payload = coalesce(p_patch->'payload', payload)
  where id = p_logo_id and user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

-- uprawnienia bez zmian (zapadka migrationGrants: REVOKE przy każdej funkcji)
REVOKE ALL ON FUNCTION public._game_edit_refusal(uuid, text, boolean, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_resource_checked(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_resource_checked(text, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.rename_resource_checked(text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rename_resource_checked(text, uuid, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.logo_create(text, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.logo_create(text, text, jsonb, text) TO authenticated;
REVOKE ALL ON FUNCTION public.update_logo_checked(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_logo_checked(uuid, jsonb, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
