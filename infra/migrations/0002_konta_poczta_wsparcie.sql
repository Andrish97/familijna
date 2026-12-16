-- Konta, poczta konta i wsparcie (VO-022). Odpowiednik rozwiązań familijnej:
-- profile i nazwy użytkowników, logowanie nazwą, stan adresu i ponowne wysłanie,
-- anulowanie zmiany adresu, blokady (cooldowny) użytkownika i adresu, usuwanie konta,
-- dostawcy poczty z kolejnością i dziennym limitem, lekkie logi wysyłki,
-- limity API logowania oraz zgłoszenia i skrzynka panelu administracji.
-- Bez kont gościa, kolejki maili i marketingu.
-- Uprawnienia: Supabase domyślnie nadaje EXECUTE i dostęp do tabel w public rolom anon
-- i authenticated, więc każdy obiekt ma jawne REVOKE i wąskie GRANT.

-- ===== Wspólne =====
CREATE FUNCTION public._norm_email(p text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT nullif(lower(btrim(p)), '') $$;

-- Adresy testów stagingu (VO-015): ci+<przebieg>-<n>@test.verseon.app.
CREATE FUNCTION public.is_test_email(p_email text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(lower(btrim(p_email)) ~ '^ci\+[a-z0-9-]+@test\.verseon\.app$', false)
$$;

-- ===== Profile i nazwy użytkowników =====
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  username text,
  language text NOT NULL DEFAULT 'pl' CHECK (language IN ('pl', 'en', 'uk')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX profiles_username_key ON public.profiles (lower(username)) WHERE username IS NOT NULL;
CREATE INDEX profiles_email_idx ON public.profiles (lower(email));
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (language) ON public.profiles TO authenticated;
CREATE POLICY profiles_own_read ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY profiles_own_update ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.reserved_username_prefixes (
  prefix text PRIMARY KEY CHECK (prefix = lower(prefix)),
  kind text NOT NULL
);
ALTER TABLE public.reserved_username_prefixes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reserved_username_prefixes FROM PUBLIC, anon, authenticated;
INSERT INTO public.reserved_username_prefixes (prefix, kind) VALUES
  ('admin', 'system'), ('administrator', 'system'), ('root', 'system'), ('system', 'system'),
  ('verseon', 'brand'), ('support', 'system'), ('wsparcie', 'system'), ('kontakt', 'system'),
  ('contact', 'system'), ('no-reply', 'system'), ('noreply', 'system'), ('moderator', 'system'),
  ('ci.', 'test');

CREATE FUNCTION public.reserved_username_reason(p_username text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT kind FROM public.reserved_username_prefixes
  WHERE starts_with(lower(btrim(p_username)), prefix) ORDER BY length(prefix) DESC LIMIT 1
$$;

CREATE FUNCTION public.reserved_username_prefixes_list() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('prefix', prefix, 'kind', kind) ORDER BY prefix), '[]'::jsonb)
  FROM public.reserved_username_prefixes
$$;

CREATE FUNCTION public.username_valid(p_username text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(btrim(p_username) ~ '^[a-zA-Z0-9_.-]{3,20}$', false)
$$;

CREATE FUNCTION public.username_taken(p_username text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles
    WHERE lower(username) = lower(btrim(coalesce(p_username, ''))) AND id IS DISTINCT FROM auth.uid())
$$;

-- Profil zakładany razem z kontem. Nazwa z metadanych tylko, gdy jest poprawna, wolna i niezastrzeżona.
CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_username text := btrim(coalesce(new.raw_user_meta_data->>'username', ''));
  v_lang text := lower(btrim(coalesce(new.raw_user_meta_data->>'language', 'pl')));
BEGIN
  IF v_username = '' OR NOT public.username_valid(v_username)
     OR public.reserved_username_reason(v_username) IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = lower(v_username) AND p.id <> new.id) THEN
    v_username := NULL;
  END IF;
  IF v_lang NOT IN ('pl', 'en', 'uk') THEN v_lang := 'pl'; END IF;
  INSERT INTO public.profiles (id, email, username, language)
  VALUES (new.id, new.email, v_username, v_lang)
  ON CONFLICT (id) DO UPDATE SET email = excluded.email,
    username = coalesce(public.profiles.username, excluded.username);
  RETURN new;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Adres w profilu nadąża za kontem (po potwierdzeniu zmiany adresu).
CREATE FUNCTION public.handle_user_email_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.profiles SET email = new.email WHERE id = new.id;
  RETURN new;
END $$;
CREATE TRIGGER on_auth_user_email AFTER UPDATE OF email ON auth.users
  FOR EACH ROW WHEN (old.email IS DISTINCT FROM new.email)
  EXECUTE FUNCTION public.handle_user_email_change();

-- ===== Blokady użytkownika (np. zmiana nazwy, adresu, hasła) =====
CREATE TABLE public.user_cooldowns (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_key text NOT NULL,
  next_allowed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, action_key)
);
ALTER TABLE public.user_cooldowns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_cooldowns FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.cooldown_reserve(p_action_key text, p_cooldown_seconds integer)
RETURNS TABLE(ok boolean, next_allowed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  cur timestamptz;
  nxt timestamptz := now() + make_interval(secs => least(greatest(p_cooldown_seconds, 0), 86400));
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated' USING errcode = '42501'; END IF;
  IF p_action_key !~ '^account:[a-z_]{1,32}$' THEN RAISE EXCEPTION 'invalid action' USING errcode = '22023'; END IF;
  SELECT uc.next_allowed_at INTO cur FROM public.user_cooldowns uc
   WHERE uc.user_id = uid AND uc.action_key = p_action_key FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.user_cooldowns (user_id, action_key, next_allowed_at) VALUES (uid, p_action_key, nxt);
    RETURN QUERY SELECT true, nxt; RETURN;
  END IF;
  IF cur <= now() THEN
    UPDATE public.user_cooldowns SET next_allowed_at = nxt, updated_at = now()
     WHERE user_id = uid AND action_key = p_action_key;
    RETURN QUERY SELECT true, nxt; RETURN;
  END IF;
  RETURN QUERY SELECT false, cur;
END $$;

CREATE FUNCTION public.cooldown_get(p_action_keys text[])
RETURNS TABLE(action_key text, next_allowed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT uc.action_key, uc.next_allowed_at FROM public.user_cooldowns uc
  WHERE uc.user_id = auth.uid() AND uc.action_key = ANY (p_action_keys)
$$;

-- Zwolnienie świeżej rezerwacji, gdy akcja się nie udała (np. GoTrue odrzucił zmianę).
CREATE FUNCTION public.cooldown_release(p_action_key text, p_max_age_seconds integer DEFAULT 60) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING errcode = '42501'; END IF;
  UPDATE public.user_cooldowns SET next_allowed_at = now(), updated_at = now()
   WHERE user_id = auth.uid() AND action_key = p_action_key
     AND updated_at >= now() - make_interval(secs => least(greatest(p_max_age_seconds, 0), 300));
  RETURN true;
END $$;

CREATE FUNCTION public.account_set_username(p_username text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_username, ''));
  v_old text;
  r record;
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_registered');
  END IF;
  IF NOT public.username_valid(v_name) THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid'); END IF;
  IF public.reserved_username_reason(v_name) IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'reserved'); END IF;
  SELECT username INTO v_old FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_old = v_name THEN RETURN jsonb_build_object('ok', true, 'username', v_name, 'unchanged', true); END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(v_name) AND id <> v_uid) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'taken');
  END IF;
  SELECT * INTO r FROM public.cooldown_reserve('account:username', 3600);
  IF NOT r.ok THEN RETURN jsonb_build_object('ok', false, 'error', 'cooldown', 'next_allowed_at', r.next_allowed_at); END IF;
  UPDATE public.profiles SET username = v_name WHERE id = v_uid;
  UPDATE auth.users SET raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', v_name)
   WHERE id = v_uid;
  RETURN jsonb_build_object('ok', true, 'username', v_name);
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('ok', false, 'error', 'taken');
END $$;

-- Nazwa albo adres -> adres konta. Tylko dla API logowania (klucz serwisowy): przeglądarka nie poznaje cudzych adresów.
CREATE FUNCTION public.profile_login_to_email(p_login text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN position('@' IN btrim(coalesce(p_login, ''))) > 0 THEN lower(btrim(p_login))
    ELSE (SELECT lower(u.email) FROM public.profiles p JOIN auth.users u ON u.id = p.id
          WHERE lower(p.username) = lower(btrim(p_login)) LIMIT 1)
  END
$$;

-- ===== Blokady maili na adres (familijna: mail_cooldown_policies / mail_cooldowns) =====
CREATE TABLE public.mail_cooldown_policies (
  action_key text PRIMARY KEY,
  cooldown_seconds integer NOT NULL CHECK (cooldown_seconds BETWEEN 0 AND 604800),
  enforce boolean NOT NULL DEFAULT true,
  description text NOT NULL DEFAULT ''
);
ALTER TABLE public.mail_cooldown_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_cooldown_policies FROM PUBLIC, anon, authenticated;
INSERT INTO public.mail_cooldown_policies (action_key, cooldown_seconds, enforce, description) VALUES
  ('auth:signup_confirm', 3600, true, 'Potwierdzenie rejestracji i ponowne wysłanie'),
  ('auth:reset_password', 3600, true, 'Reset hasła'),
  ('auth:email_change', 3600, true, 'Potwierdzenie zmiany adresu'),
  ('auth:email_change_notice', 0, false, 'Powiadomienie starego adresu o prośbie zmiany'),
  ('auth:password_changed', 0, false, 'Powiadomienie o zmianie hasła'),
  ('auth:reauthentication', 60, true, 'Kod ponownego potwierdzenia'),
  ('contact:confirmation', 0, false, 'Potwierdzenie zgłoszenia z formularza'),
  ('admin:compose', 0, false, 'Odpowiedzi administratora');

CREATE TABLE public.mail_cooldowns (
  action_key text NOT NULL REFERENCES public.mail_cooldown_policies(action_key) ON DELETE CASCADE,
  target_key text NOT NULL,
  next_allowed_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (action_key, target_key)
);
ALTER TABLE public.mail_cooldowns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_cooldowns FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public._mail_target(p_email text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT 'email:' || encode(extensions.digest(lower(btrim(coalesce(p_email, ''))), 'sha256'), 'hex')
$$;

CREATE FUNCTION public.mail_cooldown_reserve(p_action_key text, p_target_key text)
RETURNS TABLE(ok boolean, next_allowed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_seconds integer; v_enforce boolean; cur timestamptz; nxt timestamptz;
BEGIN
  SELECT cooldown_seconds, enforce INTO v_seconds, v_enforce FROM public.mail_cooldown_policies WHERE action_key = p_action_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'mail_cooldown_reserve: unknown action_key %', p_action_key; END IF;
  IF NOT v_enforce OR v_seconds = 0 THEN RETURN QUERY SELECT true, now(); RETURN; END IF;
  nxt := now() + make_interval(secs => v_seconds);
  SELECT mc.next_allowed_at INTO cur FROM public.mail_cooldowns mc
   WHERE mc.action_key = p_action_key AND mc.target_key = p_target_key FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.mail_cooldowns (action_key, target_key, next_allowed_at) VALUES (p_action_key, p_target_key, nxt);
    RETURN QUERY SELECT true, nxt; RETURN;
  END IF;
  IF cur <= now() THEN
    UPDATE public.mail_cooldowns SET next_allowed_at = nxt, updated_at = now()
     WHERE action_key = p_action_key AND target_key = p_target_key;
    RETURN QUERY SELECT true, nxt; RETURN;
  END IF;
  RETURN QUERY SELECT false, cur;
END $$;

CREATE FUNCTION public.mail_cooldown_email_reserve(p_action_key text, p_email text)
RETURNS TABLE(ok boolean, next_allowed_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT * FROM public.mail_cooldown_reserve(p_action_key, public._mail_target(p_email))
$$;

CREATE FUNCTION public.mail_cooldown_email_check(p_action_key text, p_email text)
RETURNS TABLE(ok boolean, next_allowed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (mc.next_allowed_at IS NULL OR mc.next_allowed_at <= now()), mc.next_allowed_at
  FROM (SELECT 1) d LEFT JOIN public.mail_cooldowns mc
    ON mc.action_key = p_action_key AND mc.target_key = public._mail_target(p_email)
$$;

-- Zwolnienie po nieudanej wysyłce (żaden dostawca nie przyjął): użytkownik może spróbować od razu.
CREATE FUNCTION public.mail_cooldown_email_release(p_email text, p_action_key text, p_max_age_seconds integer DEFAULT 60)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.mail_cooldowns SET next_allowed_at = now(), updated_at = now()
   WHERE target_key = public._mail_target(p_email) AND action_key = p_action_key
     AND updated_at >= now() - make_interval(secs => p_max_age_seconds)
  RETURNING true
$$;

-- ===== Stan adresu przy rejestracji (familijna: email_intents) =====
CREATE TABLE public.email_intents (
  email text PRIMARY KEY CHECK (email = lower(email)),
  intent text NOT NULL CHECK (intent IN ('signup', 'email_change')),
  status text NOT NULL CHECK (status IN ('pending', 'confirmed', 'expired')),
  cooldown_until timestamptz,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_intents FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.email_get_status(p_email text) RETURNS TABLE(status text, intent text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text := public._norm_email(p_email);
  v_confirmed timestamptz;
  v_intent record;
BEGIN
  IF v_email IS NULL OR position('@' IN v_email) = 0 THEN RETURN QUERY SELECT 'none'::text, 'signup'::text; RETURN; END IF;
  SELECT u.email_confirmed_at INTO v_confirmed FROM auth.users u WHERE lower(u.email) = v_email LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT CASE WHEN v_confirmed IS NULL THEN 'pending' ELSE 'confirmed' END::text, 'signup'::text;
    RETURN;
  END IF;
  SELECT ei.status, ei.intent, ei.user_id INTO v_intent FROM public.email_intents ei WHERE ei.email = v_email;
  IF FOUND AND v_intent.status = 'pending' AND EXISTS (
       SELECT 1 FROM auth.users u WHERE lower(u.email_change) = v_email
         AND (v_intent.user_id IS NULL OR u.id = v_intent.user_id)) THEN
    RETURN QUERY SELECT 'pending'::text, v_intent.intent; RETURN;
  END IF;
  RETURN QUERY SELECT 'none'::text, 'signup'::text;
END $$;

CREATE FUNCTION public.email_resend_prepare(p_email text, p_intent text DEFAULT NULL)
RETURNS TABLE(ok boolean, nextallowedat timestamptz, status text, intent text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text := public._norm_email(p_email);
  v_status text; v_intent text; v_until timestamptz;
BEGIN
  IF v_email IS NULL OR position('@' IN v_email) = 0 THEN
    RETURN QUERY SELECT false, NULL::timestamptz, 'none'::text, 'signup'::text; RETURN;
  END IF;
  SELECT s.status, s.intent INTO v_status, v_intent FROM public.email_get_status(v_email) s;
  IF v_status = 'confirmed' THEN RETURN QUERY SELECT false, NULL::timestamptz, 'confirmed'::text, v_intent; RETURN; END IF;
  SELECT cooldown_until INTO v_until FROM public.email_intents WHERE email = v_email;
  IF v_until IS NOT NULL AND v_until > now() THEN
    RETURN QUERY SELECT false, v_until, 'pending'::text, v_intent; RETURN;
  END IF;
  INSERT INTO public.email_intents (email, intent, status, cooldown_until)
  VALUES (v_email, 'signup', 'pending', now() + interval '1 hour')
  ON CONFLICT (email) DO UPDATE SET status = 'pending', cooldown_until = excluded.cooldown_until, updated_at = now();
  RETURN QUERY SELECT true, now() + interval '1 hour', 'pending'::text, 'signup'::text;
END $$;

CREATE FUNCTION public.email_mark_confirmed(p_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_email text := public._norm_email(p_email);
BEGIN
  IF v_email IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = auth.uid() AND lower(u.email) = v_email) THEN
    RETURN;
  END IF;
  INSERT INTO public.email_intents (email, intent, status, cooldown_until, user_id)
  VALUES (v_email, 'signup', 'confirmed', NULL, auth.uid())
  ON CONFLICT (email) DO UPDATE SET status = 'confirmed', cooldown_until = NULL, updated_at = now();
END $$;

-- Zapis prośby o zmianę adresu (strona potwierdzenia rozpoznaje potem anulowaną zmianę).
CREATE FUNCTION public.initiate_email_change_intent(p_new_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_email text := public._norm_email(p_new_email);
BEGIN
  IF auth.uid() IS NULL OR v_email IS NULL OR position('@' IN v_email) = 0 THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = v_email AND u.id <> auth.uid()) THEN RETURN; END IF;
  INSERT INTO public.email_intents (email, intent, status, cooldown_until, user_id)
  VALUES (v_email, 'email_change', 'pending', now() + interval '1 hour', auth.uid())
  ON CONFLICT (email) DO UPDATE SET intent = 'email_change', status = 'pending',
    cooldown_until = excluded.cooldown_until, user_id = auth.uid(), updated_at = now()
  WHERE public.email_intents.user_id IS NULL OR public.email_intents.user_id = auth.uid();
END $$;

CREATE FUNCTION public.get_email_intent_status(p_email text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT 'expired'::text FROM public.email_intents WHERE email = public._norm_email(p_email) AND status = 'expired' LIMIT 1
$$;

-- Wyczyszczenie oczekującej zmiany adresu razem z jednorazowymi tokenami (link z maila przestaje działać).
CREATE FUNCTION public.auth_clear_email_change(p_user_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE auth.users SET email_change = '', email_change_token_current = '', email_change_token_new = '',
    email_change_sent_at = NULL, email_change_confirm_status = 0
   WHERE id = p_user_id;
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id AND token_type::text LIKE 'email_change%';
  RETURN true;
END $$;

CREATE FUNCTION public.cancel_my_email_change() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid(); v_new text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated' USING errcode = '42501'; END IF;
  SELECT email_change INTO v_new FROM auth.users WHERE id = v_uid;
  PERFORM public.auth_clear_email_change(v_uid);
  IF coalesce(v_new, '') <> '' THEN
    UPDATE public.email_intents SET status = 'expired', updated_at = now() WHERE email = lower(v_new);
  END IF;
  DELETE FROM public.user_cooldowns WHERE user_id = v_uid AND action_key = 'account:email';
  RETURN true;
END $$;

-- ===== Usuwanie konta =====
-- Jedno źródło prawdy: dane aplikacji powiązane z kontem znikają kaskadą z auth.users.
-- Zgłoszenia zostają (historia wsparcia), z datą usunięcia konta autora.
CREATE FUNCTION public.delete_user_everything(p_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_email text;
BEGIN
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.reports r SET author_account_deleted_at = now()
   WHERE r.author_account_deleted_at IS NULL AND EXISTS (SELECT 1 FROM public.messages m
     WHERE m.report_id = r.id AND m.direction = 'inbound' AND public._norm_email(m.from_email) = v_email);
  DELETE FROM public.email_intents WHERE email = v_email OR user_id = p_user_id;
  DELETE FROM public.mail_cooldowns WHERE target_key = public._mail_target(v_email);
  DELETE FROM auth.users WHERE id = p_user_id;
END $$;

-- ===== Dostawcy poczty i lekkie logi (bez kolejki) =====
CREATE TABLE public.email_providers (
  name text PRIMARY KEY CHECK (name IN ('brevo', 'zeptomail', 'inbox')),
  label text NOT NULL,
  priority integer NOT NULL DEFAULT 0,
  daily_limit integer NOT NULL DEFAULT 0 CHECK (daily_limit >= 0),
  used_today integer NOT NULL DEFAULT 0 CHECK (used_today >= 0),
  used_day date NOT NULL DEFAULT current_date,
  is_active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_providers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_providers FROM PUBLIC, anon, authenticated;
-- Brevo darmowo: 300 maili dziennie. ZeptoMail włącza się po konfiguracji. Skrzynka tylko na stagingu.
INSERT INTO public.email_providers (name, label, priority, daily_limit, is_active) VALUES
  ('brevo', 'Brevo', 1, 300, true), ('zeptomail', 'ZeptoMail', 2, 0, false), ('inbox', 'Skrzynka testów', 0, 5000, true);

CREATE TABLE public.mail_function_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  function_name text NOT NULL,
  level text NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
  event text NOT NULL,
  action_key text,
  recipient text,
  provider text,
  status text,
  error text
);
CREATE INDEX mail_function_logs_created_idx ON public.mail_function_logs (created_at DESC);
ALTER TABLE public.mail_function_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_function_logs FROM PUBLIC, anon, authenticated;

-- Adres w logu tylko w skróconej postaci: an***@domena.
CREATE FUNCTION public.mail_mask(p_email text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN position('@' IN coalesce(p_email, '')) = 0 THEN '***'
    ELSE left(split_part(p_email, '@', 1), CASE WHEN length(split_part(p_email, '@', 1)) <= 2 THEN 1 ELSE 2 END)
      || '***@' || split_part(p_email, '@', 2) END
$$;

-- Początek wysyłki jednej wiadomości: blokada adresu i kolejka dostawców z wolnym limitem.
CREATE FUNCTION public.mail_begin(p_action_key text, p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r record;
BEGIN
  DELETE FROM public.mail_function_logs WHERE created_at < now() - interval '30 days';
  SELECT * INTO r FROM public.mail_cooldown_email_reserve(p_action_key, p_email);
  IF NOT r.ok THEN RETURN jsonb_build_object('ok', false, 'next_allowed_at', r.next_allowed_at); END IF;
  RETURN jsonb_build_object('ok', true, 'providers', coalesce((
    SELECT jsonb_agg(p.name ORDER BY p.priority, p.name) FROM public.email_providers p
    WHERE p.is_active AND (p.used_day < current_date OR p.used_today < p.daily_limit)), '[]'::jsonb));
END $$;

-- Jedna próba u dostawcy zużywa jeden mail z dziennego limitu (jak w familijnej).
CREATE FUNCTION public.mail_take(p_provider text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.email_providers SET used_today = 0, used_day = current_date
   WHERE name = p_provider AND used_day < current_date;
  UPDATE public.email_providers SET used_today = used_today + 1
   WHERE name = p_provider AND is_active AND used_today < daily_limit;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.mail_end(p_action_key text, p_email text, p_provider text, p_status text, p_detail text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_status NOT IN ('sent', 'failed', 'cooldown') THEN RAISE EXCEPTION 'invalid status'; END IF;
  INSERT INTO public.mail_function_logs (function_name, level, event, action_key, recipient, provider, status, error)
  VALUES ('send-email', CASE p_status WHEN 'failed' THEN 'error' WHEN 'cooldown' THEN 'warn' ELSE 'info' END,
    'mail_' || p_status, p_action_key, public.mail_mask(public._norm_email(p_email)), p_provider, p_status, left(p_detail, 300));
  IF p_status = 'failed' THEN PERFORM public.mail_cooldown_email_release(p_email, p_action_key, 60); END IF;
END $$;

-- ===== Limity API logowania (familijna: liczniki KV, okno stałe) =====
CREATE TABLE public.auth_rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  window_end timestamptz NOT NULL
);
ALTER TABLE public.auth_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_rate_limits FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.auth_limit_reached(p_key text, p_max integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT count >= p_max FROM public.auth_rate_limits WHERE key = p_key AND window_end > now()), false)
$$;

CREATE FUNCTION public.auth_count_attempt(p_key text, p_window_s integer) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.auth_rate_limits (key, count, window_end)
  VALUES (p_key, 1, now() + make_interval(secs => greatest(p_window_s, 60)))
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN public.auth_rate_limits.window_end > now() THEN public.auth_rate_limits.count + 1 ELSE 1 END,
    window_end = CASE WHEN public.auth_rate_limits.window_end > now() THEN public.auth_rate_limits.window_end
      ELSE excluded.window_end END
$$;

-- Kilka limitów naraz: odmowa jednego nie zużywa pozostałych.
CREATE FUNCTION public.auth_claim_slots(p_keys text[], p_max integer[], p_window_s integer[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF cardinality(p_keys) <> cardinality(p_max) OR cardinality(p_keys) <> cardinality(p_window_s) THEN
    RAISE EXCEPTION 'invalid limits';
  END IF;
  DELETE FROM public.auth_rate_limits WHERE window_end < now() - interval '1 day';
  FOR i IN 1 .. cardinality(p_keys) LOOP
    PERFORM 1 FROM public.auth_rate_limits WHERE key = p_keys[i] FOR UPDATE;
    IF public.auth_limit_reached(p_keys[i], p_max[i]) THEN RETURN false; END IF;
  END LOOP;
  FOR i IN 1 .. cardinality(p_keys) LOOP PERFORM public.auth_count_attempt(p_keys[i], p_window_s[i]); END LOOP;
  RETURN true;
END $$;

-- ===== Wsparcie: zgłoszenia i skrzynka =====
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  subject text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'pl' CHECK (lang IN ('pl', 'en', 'uk')),
  created_at timestamptz NOT NULL DEFAULT now(),
  author_account_deleted_at timestamptz
);
CREATE INDEX reports_status_idx ON public.reports (status);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'email' CHECK (source IN ('email', 'form', 'compose')),
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_email text,
  to_email text,
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  body_html text,
  report_id uuid REFERENCES public.reports(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  provider text,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz
);
CREATE INDEX messages_created_at_idx ON public.messages (created_at DESC);
CREATE INDEX messages_report_id_idx ON public.messages (report_id) WHERE report_id IS NOT NULL;
CREATE INDEX messages_unread_idx ON public.messages (direction, is_read, report_id) WHERE deleted_at IS NULL;
CREATE INDEX messages_deleted_at_idx ON public.messages (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX messages_contact_inbound_idx ON public.messages (lower(btrim(from_email)), created_at DESC)
  WHERE direction = 'inbound' AND deleted_at IS NULL;
CREATE INDEX messages_contact_outbound_idx ON public.messages (lower(btrim(to_email)), created_at DESC)
  WHERE direction = 'outbound' AND deleted_at IS NULL;

CREATE TABLE public.message_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  filename text NOT NULL DEFAULT '',
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  size integer NOT NULL DEFAULT 0 CHECK (size >= 0),
  storage_path text NOT NULL DEFAULT '',
  content_id text,
  inline boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_attachments_message_id_idx ON public.message_attachments (message_id);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reports, public.messages, public.message_attachments FROM PUBLIC, anon, authenticated;
CREATE SEQUENCE public.contact_report_seq;
REVOKE ALL ON SEQUENCE public.contact_report_seq FROM PUBLIC, anon, authenticated;

-- Numer zgłoszenia: TICKET-<rok>-<NNNN>, bez wyścigu (sekwencja).
CREATE FUNCTION public.generate_ticket_number() RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT 'TICKET-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.contact_report_seq')::text, 4, '0')
$$;

CREATE FUNCTION public.create_report(p_subject text, p_lang text DEFAULT 'pl')
RETURNS TABLE(id uuid, ticket_number text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_ticket text := public.generate_ticket_number(); v_id uuid;
BEGIN
  INSERT INTO public.reports (ticket_number, subject, lang)
  VALUES (v_ticket, left(coalesce(p_subject, ''), 200), CASE WHEN p_lang IN ('pl', 'en', 'uk') THEN p_lang ELSE 'pl' END)
  RETURNING reports.id INTO v_id;
  RETURN QUERY SELECT v_id, v_ticket;
END $$;

-- Formularz kontaktu: jedno zgłoszenie z adresu na 24 h (jak w familijnej).
-- Zalogowany: adres z konta, nie z formularza.
CREATE FUNCTION public.save_form_message(p_email text, p_subject text, p_body text, p_lang text DEFAULT 'pl')
RETURNS TABLE(ok boolean, err text, message_id uuid, ticket_number text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := public._norm_email(p_email);
  v_report uuid; v_ticket text; v_msg uuid;
BEGIN
  IF v_uid IS NOT NULL THEN SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid; END IF;
  IF v_email IS NULL OR v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' OR length(v_email) > 320 THEN
    RETURN QUERY SELECT false, 'invalid_email'::text, NULL::uuid, NULL::text; RETURN;
  END IF;
  IF length(btrim(coalesce(p_body, ''))) < 10 OR length(p_body) > 5000 OR length(coalesce(p_subject, '')) > 200 THEN
    RETURN QUERY SELECT false, 'invalid_body'::text, NULL::uuid, NULL::text; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('contact:' || v_email));
  IF EXISTS (SELECT 1 FROM public.messages m WHERE m.source = 'form' AND lower(m.from_email) = v_email
               AND m.created_at > now() - interval '24 hours') THEN
    RETURN QUERY SELECT false, 'rate_limited_email'::text, NULL::uuid, NULL::text; RETURN;
  END IF;
  SELECT c.id, c.ticket_number INTO v_report, v_ticket FROM public.create_report(p_subject, p_lang) c;
  INSERT INTO public.messages (source, direction, from_email, subject, body, report_id, user_id)
  VALUES ('form', 'inbound', v_email, left(coalesce(p_subject, ''), 200), p_body, v_report, v_uid)
  RETURNING id INTO v_msg;
  RETURN QUERY SELECT true, NULL::text, v_msg, v_ticket;
END $$;

-- Poczta przychodząca na contact@ (Cloudflare Email Routing -> funkcja). Numer zgłoszenia z tematu łączy wątek.
CREATE FUNCTION public.save_inbound_message(p_from_email text, p_subject text, p_body text,
  p_body_html text DEFAULT NULL, p_ticket_number text DEFAULT NULL)
RETURNS TABLE(id uuid, report_id uuid, ticket_number text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_report uuid; v_ticket text; v_msg uuid;
BEGIN
  IF p_ticket_number ~ '^(TICKET-)?\d{4}-\d{4,}$' THEN
    SELECT r.id, r.ticket_number INTO v_report, v_ticket FROM public.reports r
     WHERE r.ticket_number = 'TICKET-' || regexp_replace(p_ticket_number, '^TICKET-', '') LIMIT 1;
  END IF;
  INSERT INTO public.messages (source, direction, from_email, subject, body, body_html, report_id)
  VALUES ('email', 'inbound', public._norm_email(p_from_email), left(coalesce(p_subject, ''), 300),
    left(coalesce(p_body, ''), 200000), left(p_body_html, 500000), v_report)
  RETURNING messages.id INTO v_msg;
  IF v_report IS NOT NULL THEN UPDATE public.reports SET status = 'open' WHERE reports.id = v_report; END IF;
  RETURN QUERY SELECT v_msg, v_report, v_ticket;
END $$;

CREATE FUNCTION public.save_outbound_message(p_to_email text, p_subject text, p_body text,
  p_body_html text DEFAULT NULL, p_report_id uuid DEFAULT NULL, p_provider text DEFAULT NULL)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.messages (source, direction, from_email, to_email, subject, body, body_html, report_id, provider, is_read)
  VALUES ('compose', 'outbound', 'contact@verseon.app', public._norm_email(p_to_email), coalesce(p_subject, ''),
    coalesce(p_body, ''), p_body_html, p_report_id, p_provider, true)
  RETURNING id
$$;

CREATE FUNCTION public.save_attachment(p_message_id uuid, p_filename text, p_mime_type text, p_size integer,
  p_storage_path text, p_content_id text DEFAULT NULL, p_inline boolean DEFAULT false)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.message_attachments (message_id, filename, mime_type, size, storage_path, content_id, inline)
  VALUES (p_message_id, left(coalesce(p_filename, ''), 255), coalesce(p_mime_type, 'application/octet-stream'),
    greatest(coalesce(p_size, 0), 0), coalesce(p_storage_path, ''), p_content_id, coalesce(p_inline, false))
  RETURNING id
$$;

CREATE FUNCTION public._message_preview(p_body text, p_html text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_html, p_body, ''),
    '<(style|script)[^>]*>.*?</\1>', '', 'gis'), '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g')), 160)
$$;

CREATE FUNCTION public.list_messages(p_filter text DEFAULT 'inbox', p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, source text, direction text, from_email text, to_email text, subject text, body_preview text,
  report_id uuid, ticket_number text, report_status text, is_read boolean, attachments bigint,
  created_at timestamptz, deleted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.source, m.direction, m.from_email, m.to_email, m.subject, public._message_preview(m.body, m.body_html),
    m.report_id, r.ticket_number, r.status, m.is_read,
    (SELECT count(*) FROM public.message_attachments a WHERE a.message_id = m.id AND NOT a.inline),
    m.created_at, m.deleted_at
  FROM public.messages m LEFT JOIN public.reports r ON r.id = m.report_id
  WHERE CASE p_filter
      WHEN 'inbox' THEN m.direction = 'inbound' AND m.deleted_at IS NULL
      WHEN 'unread' THEN m.direction = 'inbound' AND m.deleted_at IS NULL AND NOT m.is_read
      WHEN 'sent' THEN m.direction = 'outbound' AND m.deleted_at IS NULL
      WHEN 'trash' THEN m.deleted_at IS NOT NULL
      ELSE m.deleted_at IS NULL END
    AND NOT public.is_test_email(CASE WHEN m.direction = 'inbound' THEN m.from_email ELSE m.to_email END)
  ORDER BY coalesce(CASE WHEN p_filter = 'trash' THEN m.deleted_at END, m.created_at) DESC
  LIMIT least(greatest(p_limit, 1), 200) OFFSET greatest(p_offset, 0)
$$;

CREATE FUNCTION public.mailbox_counts() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'unread', (SELECT count(*) FROM public.messages WHERE direction = 'inbound' AND deleted_at IS NULL AND NOT is_read
                 AND NOT public.is_test_email(from_email)),
    'open_reports', (SELECT count(*) FROM public.reports WHERE status = 'open'),
    'trash', (SELECT count(*) FROM public.messages WHERE deleted_at IS NOT NULL))
$$;

CREATE FUNCTION public.get_message(p_id uuid)
RETURNS TABLE(id uuid, source text, direction text, from_email text, to_email text, subject text, body text, body_html text,
  report_id uuid, ticket_number text, report_status text, report_subject text, provider text, is_read boolean,
  created_at timestamptz, deleted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.source, m.direction, m.from_email, m.to_email, m.subject, m.body, m.body_html,
    m.report_id, r.ticket_number, r.status, r.subject, m.provider, m.is_read, m.created_at, m.deleted_at
  FROM public.messages m LEFT JOIN public.reports r ON r.id = m.report_id WHERE m.id = p_id
$$;

CREATE FUNCTION public.get_message_attachments(p_message_id uuid)
RETURNS TABLE(id uuid, filename text, mime_type text, size integer, storage_path text, content_id text, inline boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id, a.filename, a.mime_type, a.size, a.storage_path, a.content_id, a.inline, a.created_at
  FROM public.message_attachments a WHERE a.message_id = p_message_id ORDER BY a.inline DESC, a.created_at
$$;

CREATE FUNCTION public.get_report_messages(p_report_id uuid)
RETURNS TABLE(id uuid, source text, direction text, from_email text, to_email text, subject text, body text, body_html text,
  provider text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.source, m.direction, m.from_email, m.to_email, m.subject, m.body, m.body_html, m.provider, m.created_at
  FROM public.messages m WHERE m.report_id = p_report_id AND m.deleted_at IS NULL ORDER BY m.created_at
$$;

CREATE FUNCTION public.list_reports(p_status text DEFAULT 'all', p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, ticket_number text, status text, subject text, lang text, created_at timestamptz,
  message_count bigint, unread bigint, last_message_at timestamptz, author_email text, author_account_deleted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.ticket_number, r.status, r.subject, r.lang, r.created_at,
    count(m.id), count(m.id) FILTER (WHERE m.direction = 'inbound' AND NOT m.is_read),
    max(m.created_at),
    (SELECT f.from_email FROM public.messages f WHERE f.report_id = r.id AND f.direction = 'inbound' ORDER BY f.created_at LIMIT 1),
    r.author_account_deleted_at
  FROM public.reports r LEFT JOIN public.messages m ON m.report_id = r.id AND m.deleted_at IS NULL
  WHERE (p_status = 'all' OR r.status = p_status)
    AND NOT EXISTS (SELECT 1 FROM public.messages t WHERE t.report_id = r.id AND t.direction = 'inbound' AND public.is_test_email(t.from_email))
  GROUP BY r.id
  ORDER BY coalesce(max(m.created_at), r.created_at) DESC
  LIMIT least(greatest(p_limit, 1), 200) OFFSET greatest(p_offset, 0)
$$;

-- Odpowiedź z panelu tylko na adres, który sam napisał w tym zgłoszeniu.
CREATE FUNCTION public.mail_contact_reply_source(p_report uuid, p_email text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id FROM public.messages m WHERE m.report_id = p_report AND m.direction = 'inbound' AND m.deleted_at IS NULL
    AND m.source IN ('form', 'email') AND public._norm_email(m.from_email) = public._norm_email(p_email)
  ORDER BY m.created_at DESC, m.id LIMIT 1
$$;

CREATE FUNCTION public.mark_message_read(p_message_id uuid, p_read boolean DEFAULT true) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET is_read = p_read, read_at = CASE WHEN p_read THEN now() END WHERE id = p_message_id RETURNING true
$$;

CREATE FUNCTION public.assign_message_to_report(p_message_id uuid, p_report_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET report_id = p_report_id WHERE id = p_message_id
$$;

CREATE FUNCTION public.unassign_message_report(p_message_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET report_id = NULL WHERE id = p_message_id
$$;

CREATE FUNCTION public.set_report_status(p_report_id uuid, p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_status NOT IN ('open', 'closed') THEN RAISE EXCEPTION 'invalid status: %', p_status; END IF;
  UPDATE public.reports SET status = p_status WHERE id = p_report_id;
END $$;

CREATE FUNCTION public.trash_message(p_message_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET deleted_at = now() WHERE id = p_message_id AND deleted_at IS NULL
$$;

CREATE FUNCTION public.restore_message(p_message_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET deleted_at = NULL WHERE id = p_message_id
$$;

-- Trwałe usunięcie tylko z kosza. Zwraca ścieżki plików załączników do skasowania z magazynu.
CREATE FUNCTION public.delete_message(p_message_id uuid) RETURNS TABLE(storage_path text)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH files AS (SELECT a.storage_path FROM public.message_attachments a JOIN public.messages m ON m.id = a.message_id
                  WHERE m.id = p_message_id AND m.deleted_at IS NOT NULL AND a.storage_path <> ''),
       gone AS (DELETE FROM public.messages WHERE id = p_message_id AND deleted_at IS NOT NULL RETURNING 1)
  SELECT storage_path FROM files WHERE EXISTS (SELECT 1 FROM gone)
$$;

-- Kosz starszy niż 30 dni: ścieżki do sprzątnięcia, potem usunięcie wierszy.
CREATE FUNCTION public.purge_trash() RETURNS TABLE(storage_path text)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH old AS (SELECT id FROM public.messages WHERE deleted_at < now() - interval '30 days'),
       files AS (SELECT a.storage_path FROM public.message_attachments a WHERE a.message_id IN (SELECT id FROM old) AND a.storage_path <> ''),
       gone AS (DELETE FROM public.messages WHERE id IN (SELECT id FROM old) RETURNING 1)
  SELECT storage_path FROM files
$$;

-- Ustawienia maili w panelu (okrojone: kolejność, limity, blokady, logi).
CREATE FUNCTION public.mail_settings_get() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'providers', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', name, 'label', label, 'priority', priority,
        'daily_limit', daily_limit, 'used_today', CASE WHEN used_day = current_date THEN used_today ELSE 0 END,
        'is_active', is_active) ORDER BY priority, name), '[]'::jsonb) FROM public.email_providers),
    'cooldowns', (SELECT coalesce(jsonb_agg(jsonb_build_object('action_key', action_key, 'cooldown_seconds', cooldown_seconds,
        'enforce', enforce, 'description', description) ORDER BY action_key), '[]'::jsonb) FROM public.mail_cooldown_policies),
    'stats', (SELECT jsonb_build_object(
        'sent_24h', count(*) FILTER (WHERE status = 'sent'), 'failed_24h', count(*) FILTER (WHERE status = 'failed'),
        'cooldown_24h', count(*) FILTER (WHERE status = 'cooldown'))
      FROM public.mail_function_logs WHERE created_at > now() - interval '24 hours'))
$$;

CREATE FUNCTION public.mail_settings_save(p_providers jsonb, p_cooldowns jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE p jsonb;
BEGIN
  FOR p IN SELECT * FROM jsonb_array_elements(coalesce(p_providers, '[]'::jsonb)) LOOP
    UPDATE public.email_providers SET
      priority = coalesce((p->>'priority')::int, priority),
      daily_limit = least(greatest(coalesce((p->>'daily_limit')::int, daily_limit), 0), 1000000),
      is_active = coalesce((p->>'is_active')::boolean, is_active), updated_at = now()
    WHERE name = p->>'name';
  END LOOP;
  FOR p IN SELECT * FROM jsonb_array_elements(coalesce(p_cooldowns, '[]'::jsonb)) LOOP
    UPDATE public.mail_cooldown_policies SET
      cooldown_seconds = least(greatest(coalesce((p->>'cooldown_seconds')::int, cooldown_seconds), 0), 604800),
      enforce = coalesce((p->>'enforce')::boolean, enforce)
    WHERE action_key = p->>'action_key';
  END LOOP;
END $$;

CREATE FUNCTION public.mail_logs(p_limit integer DEFAULT 100, p_status text DEFAULT NULL)
RETURNS TABLE(id bigint, created_at timestamptz, function_name text, level text, event text, action_key text,
  recipient text, provider text, status text, error text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT l.id, l.created_at, l.function_name, l.level, l.event, l.action_key, l.recipient, l.provider, l.status, l.error
  FROM public.mail_function_logs l WHERE p_status IS NULL OR l.status = p_status
  ORDER BY l.id DESC LIMIT least(greatest(p_limit, 1), 500)
$$;

CREATE FUNCTION public.mail_log_write(p_function text, p_level text, p_event text, p_action_key text,
  p_email text, p_provider text, p_status text, p_error text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.mail_function_logs (function_name, level, event, action_key, recipient, provider, status, error)
  VALUES (left(p_function, 40), CASE WHEN p_level IN ('info', 'warn', 'error') THEN p_level ELSE 'info' END,
    left(p_event, 60), left(p_action_key, 60), public.mail_mask(public._norm_email(p_email)), left(p_provider, 20),
    left(p_status, 20), left(p_error, 300))
$$;

-- ===== Uprawnienia funkcji =====
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    '_norm_email','is_test_email','reserved_username_reason','reserved_username_prefixes_list','username_valid',
    'username_taken','handle_new_user','handle_user_email_change','cooldown_reserve','cooldown_get','cooldown_release',
    'account_set_username','profile_login_to_email','_mail_target','mail_cooldown_reserve','mail_cooldown_email_reserve',
    'mail_cooldown_email_check','mail_cooldown_email_release','email_get_status','email_resend_prepare','email_mark_confirmed',
    'initiate_email_change_intent','get_email_intent_status','auth_clear_email_change','cancel_my_email_change',
    'delete_user_everything','mail_mask','mail_begin','mail_take','mail_end','auth_limit_reached','auth_count_attempt',
    'auth_claim_slots','generate_ticket_number','create_report','save_form_message','save_inbound_message',
    'save_outbound_message','save_attachment','_message_preview','list_messages','mailbox_counts','get_message',
    'get_message_attachments','get_report_messages','list_reports','mail_contact_reply_source','mark_message_read',
    'assign_message_to_report','unassign_message_report','set_report_status','trash_message','restore_message',
    'delete_message','purge_trash','mail_settings_get','mail_settings_save','mail_logs','mail_log_write'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;
-- Przeglądarka i aplikacja (zalogowany użytkownik albo anonimowo).
GRANT EXECUTE ON FUNCTION public.username_taken(text), public.username_valid(text),
  public.reserved_username_prefixes_list(), public.get_email_intent_status(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cooldown_reserve(text, integer), public.cooldown_get(text[]),
  public.cooldown_release(text, integer), public.account_set_username(text), public.email_mark_confirmed(text),
  public.initiate_email_change_intent(text), public.cancel_my_email_change(),
  public.save_form_message(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_form_message(text, text, text, text) TO anon;
-- Wyzwalacze i funkcje pomocnicze wywoływane w środku innych funkcji działają jako właściciel.
GRANT EXECUTE ON FUNCTION public._norm_email(text), public.is_test_email(text), public.username_valid(text),
  public._message_preview(text, text), public.mail_mask(text) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
