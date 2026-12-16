-- Jedna aktywna sesja na konto (aplikacja desktop albo przeglądarka, jeden komputer naraz).
-- Dzierżawa: sesja GoTrue (claim session_id z tokenu) trzyma konto i co minutę daje znak życia.
-- Bez znaku przez 3 minuty dzierżawa wygasa (zamknięta aplikacja, awaria). Druga sesja dostaje
-- session_active_elsewhere i może przejąć konto po zalogowaniu hasłem (p_takeover).
-- Ochrona danych: zapisy przez RLS tylko z sesji trzymającej dzierżawę (session_is_holder),
-- a hak tokenu GoTrue nie odświeża tokenu sesji wypartej przez inną żywą sesję.
CREATE TABLE public.account_sessions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  client text NOT NULL CHECK (client IN ('web', 'desktop')),
  device text NOT NULL DEFAULT '' CHECK (length(device) <= 120),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  heartbeat_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_sessions FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public._session_ttl() RETURNS interval LANGUAGE sql IMMUTABLE AS $$ SELECT interval '3 minutes' $$;
CREATE FUNCTION public._jwt_session() RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT nullif(auth.jwt() ->> 'session_id', '')::uuid
$$;

-- Czy bieżący token należy do sesji trzymającej konto. Bez dzierżawy albo po jej wygaśnięciu: nie
-- (zapis wymaga wcześniejszego session_claim). Używane w politykach zapisu.
CREATE FUNCTION public.session_is_holder() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.account_sessions s
    WHERE s.user_id = auth.uid() AND s.session_id = public._jwt_session()
      AND s.heartbeat_at > now() - public._session_ttl())
$$;

CREATE FUNCTION public.session_claim(p_client text, p_device text DEFAULT '', p_takeover boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sid uuid := public._jwt_session();
  s public.account_sessions;
  v_other boolean;
  v_live boolean;
BEGIN
  IF v_uid IS NULL OR v_sid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_session'); END IF;
  IF p_client NOT IN ('web', 'desktop') THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_client'); END IF;
  SELECT * INTO s FROM public.account_sessions WHERE user_id = v_uid FOR UPDATE;
  v_other := FOUND AND s.session_id <> v_sid;
  v_live := v_other AND s.heartbeat_at > now() - public._session_ttl();
  IF v_live AND NOT coalesce(p_takeover, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'session_active_elsewhere', 'client', s.client, 'device', s.device,
      'since', s.claimed_at, 'heartbeat_at', s.heartbeat_at);
  END IF;
  -- Przejęcie tylko świeżo zalogowaną sesją (hasło w ostatnich 10 minutach).
  IF v_live AND coalesce((auth.jwt() ->> 'iat')::bigint, 0) < extract(epoch FROM now() - interval '10 minutes') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'reauth_required');
  END IF;
  INSERT INTO public.account_sessions AS a (user_id, session_id, client, device, claimed_at, heartbeat_at)
  VALUES (v_uid, v_sid, p_client, left(coalesce(p_device, ''), 120), now(), now())
  ON CONFLICT (user_id) DO UPDATE SET session_id = excluded.session_id, client = excluded.client, device = excluded.device,
    claimed_at = CASE WHEN a.session_id = excluded.session_id THEN a.claimed_at ELSE now() END, heartbeat_at = now();
  -- Wyparta sesja nie odświeży już tokenu (hak), a jej zapisy odrzuca RLS. Jej refresh tokeny unieważniamy od razu.
  IF v_other THEN
    DELETE FROM auth.sessions WHERE id = s.session_id AND user_id = v_uid;
  END IF;
  RETURN jsonb_build_object('ok', true, 'took_over', v_live);
END $$;

CREATE FUNCTION public.session_heartbeat() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_sid uuid := public._jwt_session(); s public.account_sessions;
BEGIN
  IF v_uid IS NULL OR v_sid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_session'); END IF;
  SELECT * INTO s FROM public.account_sessions WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_claimed'); END IF;
  IF s.session_id <> v_sid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'session_replaced', 'client', s.client, 'device', s.device);
  END IF;
  UPDATE public.account_sessions SET heartbeat_at = now() WHERE user_id = v_uid;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.session_release() RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH d AS (DELETE FROM public.account_sessions WHERE user_id = auth.uid() AND session_id = public._jwt_session() RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM d)
$$;

-- Hak tokenu GoTrue (pg-functions): odmowa odświeżenia tokenu sesji, którą wyparła inna żywa sesja.
-- Logowanie hasłem i linki z maili przechodzą (nowa sesja musi potem przejąć konto przez session_claim).
CREATE FUNCTION public.custom_access_token_hook(event jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := nullif(event ->> 'user_id', '')::uuid;
  v_sid uuid := nullif(event #>> '{claims,session_id}', '')::uuid;
BEGIN
  IF event ->> 'authentication_method' = 'token_refresh' AND v_uid IS NOT NULL AND v_sid IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.account_sessions s WHERE s.user_id = v_uid AND s.session_id <> v_sid
         AND s.heartbeat_at > now() - public._session_ttl()) THEN
    RETURN jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'session_active_elsewhere'));
  END IF;
  RETURN jsonb_build_object('claims', event -> 'claims');
END $$;

REVOKE ALL ON FUNCTION public._session_ttl(), public._jwt_session(), public.session_is_holder(),
  public.session_claim(text, text, boolean), public.session_heartbeat(), public.session_release(),
  public.custom_access_token_hook(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._session_ttl(), public._jwt_session(), public.session_is_holder() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.session_claim(text, text, boolean), public.session_heartbeat(), public.session_release() TO authenticated;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
GRANT SELECT ON public.account_sessions TO supabase_auth_admin;
CREATE POLICY account_sessions_auth_hook ON public.account_sessions FOR SELECT TO supabase_auth_admin USING (true);
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;

-- Zapis profilu (język) tylko z sesji trzymającej konto.
DROP POLICY profiles_own_update ON public.profiles;
CREATE POLICY profiles_own_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() AND public.session_is_holder()) WITH CHECK (id = auth.uid() AND public.session_is_holder());

NOTIFY pgrst, 'reload schema';
