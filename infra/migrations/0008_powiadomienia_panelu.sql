-- Powiadomienia panelu admina (Web Push), jak w poprzednim projekcie (migracje 526 i 530, push_admin_*), bez kolejki:
-- funkcja serwera wysyła od razu po zapisie wiadomości albo zgłoszenia. Urządzenia panelu nie mają konta w bazie,
-- więc wszystko wyłącznie dla service_role (funkcja serwera za Access). Rodzaje: mail (nowy mail), ticket (zgłoszenie
-- z formularza albo odpowiedź w zgłoszeniu). Wykluczenia wykluczają wszystko: nadawca wykluczony nie wywołuje powiadomienia.

CREATE TABLE public.admin_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (length(p256dh) BETWEEN 80 AND 120),
  auth text NOT NULL CHECK (length(auth) BETWEEN 16 AND 40),
  kinds text[] NOT NULL DEFAULT ARRAY['mail', 'ticket'] CHECK (kinds <@ ARRAY['mail', 'ticket'] AND cardinality(kinds) > 0),
  user_agent text NOT NULL DEFAULT '' CHECK (length(user_agent) <= 300),
  failures integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_ok_at timestamptz
);
ALTER TABLE public.admin_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_push_subscriptions FROM PUBLIC, anon, authenticated;

-- Zapis albo odświeżenie urządzenia (ten sam endpoint). Pusta lista rodzajów oznacza wszystkie.
CREATE FUNCTION public.push_admin_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_kinds text[] DEFAULT NULL, p_user_agent text DEFAULT '')
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.admin_push_subscriptions AS s (endpoint, p256dh, auth, kinds, user_agent)
  VALUES (p_endpoint, p_p256dh, p_auth, CASE WHEN cardinality(p_kinds) > 0 THEN p_kinds ELSE ARRAY['mail', 'ticket'] END,
    left(coalesce(p_user_agent, ''), 300))
  ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, kinds = excluded.kinds,
    user_agent = excluded.user_agent, failures = 0
  RETURNING jsonb_build_object('ok', true, 'kinds', to_jsonb(s.kinds))
$$;

CREATE FUNCTION public.push_admin_unsubscribe(p_endpoint text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH gone AS (DELETE FROM public.admin_push_subscriptions WHERE endpoint = p_endpoint RETURNING 1)
  SELECT jsonb_build_object('ok', true, 'removed', (SELECT count(*) FROM gone))
$$;

-- Stan urządzenia w panelu: czy zapisane, jakie rodzaje i ile urządzeń panelu w ogóle.
CREATE FUNCTION public.push_admin_get(p_endpoint text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('ok', true,
    'subscribed', EXISTS (SELECT 1 FROM public.admin_push_subscriptions WHERE endpoint = p_endpoint),
    'kinds', coalesce((SELECT to_jsonb(kinds) FROM public.admin_push_subscriptions WHERE endpoint = p_endpoint), '[]'::jsonb),
    'devices', (SELECT count(*) FROM public.admin_push_subscriptions))
$$;

-- Adresaci powiadomienia danego rodzaju; nadawca wykluczony (adres albo konto) nie ma adresatów.
CREATE FUNCTION public.push_admin_targets(p_kind text, p_email text DEFAULT NULL, p_user uuid DEFAULT NULL)
RETURNS TABLE(id uuid, endpoint text, p256dh text, auth text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id, s.endpoint, s.p256dh, s.auth FROM public.admin_push_subscriptions s
  WHERE p_kind = ANY (s.kinds)
    AND NOT (p_email IS NOT NULL AND public.is_excluded_email(p_email))
    AND NOT (p_user IS NOT NULL AND public.is_excluded_user(p_user))
  ORDER BY s.created_at
$$;

-- Wynik wysyłki: urządzenie wygasłe (404/410) albo po 10 błędach z rzędu jest usuwane.
CREATE FUNCTION public.push_admin_result(p_id uuid, p_ok boolean, p_gone boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_gone THEN DELETE FROM public.admin_push_subscriptions WHERE id = p_id; RETURN; END IF;
  UPDATE public.admin_push_subscriptions SET failures = CASE WHEN p_ok THEN 0 ELSE failures + 1 END,
    last_ok_at = CASE WHEN p_ok THEN now() ELSE last_ok_at END WHERE id = p_id;
  DELETE FROM public.admin_push_subscriptions WHERE id = p_id AND failures >= 10;
END $$;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    'push_admin_subscribe', 'push_admin_unsubscribe', 'push_admin_get', 'push_admin_targets', 'push_admin_result'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
