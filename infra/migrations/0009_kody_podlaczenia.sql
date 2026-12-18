-- Kody podłączenia Global (ADR-017): 6-cyfrowy kod ze strony „Podłącz” wskazuje ekran albo pilota i daje długi,
-- losowy, unieważnialny klucz urządzenia (jak share_key w poprzednim projekcie, migracja 514). Kod rozstrzyga tylko
-- funkcja serwera z limitami nieudanych prób (public.auth_rate_limits), więc wszystko wyłącznie dla service_role.
-- Kod jest wygodnym identyfikatorem, nie zabezpieczeniem: ważny krótko, unikalny wśród aktywnych, do rotacji i odwołania.

CREATE TABLE public.connect_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Kod wygasa po kilku minutach (pole czyszczone), klucz urządzenia działa do odwołania.
  code text UNIQUE CHECK (code ~ '^[0-9]{6}$'),
  -- Dwa losowe UUID v4 bez myślników: 244 bity z generatora kryptograficznego, bez rozszerzeń.
  device_key text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  type text NOT NULL CHECK (type IN ('output', 'remote')),
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 100),
  owner text NOT NULL DEFAULT '' CHECK (length(owner) <= 100),
  created_by uuid REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  code_expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
ALTER TABLE public.connect_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.connect_codes FROM PUBLIC, anon, authenticated;
-- Ten sam kod nie może wskazywać dwóch urządzeń naraz; wygasłe kody zwalnia sprzątanie przy wydawaniu nowego.

-- Nowy kod (dla operatora przez przyszłą trasę funkcji; dziś test CI). 32 losowe bity z gen_random_uuid() modulo 10^6:
-- przewaga części kodów poniżej 0,03%, bez znaczenia przy limicie prób.
CREATE FUNCTION public.create_connect_code(p_type text, p_label text, p_owner text DEFAULT '', p_created_by uuid DEFAULT NULL,
  p_ttl_s integer DEFAULT 600)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_code text; v_row public.connect_codes;
BEGIN
  UPDATE public.connect_codes SET code = NULL WHERE code IS NOT NULL AND code_expires_at < now();
  FOR i IN 1 .. 20 LOOP
    v_code := lpad((('x' || left(replace(gen_random_uuid()::text, '-', ''), 8))::bit(32)::bigint % 1000000)::text, 6, '0');
    INSERT INTO public.connect_codes (code, type, label, owner, created_by, code_expires_at)
    VALUES (v_code, p_type, btrim(p_label), left(coalesce(p_owner, ''), 100), p_created_by,
      now() + make_interval(secs => least(greatest(coalesce(p_ttl_s, 600), 60), 86400)))
    ON CONFLICT (code) DO NOTHING
    RETURNING * INTO v_row;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_row.code, 'expires_at', v_row.code_expires_at);
    END IF;
  END LOOP;
  RETURN jsonb_build_object('ok', false, 'err', 'no_free_code');
END $$;

-- Rozstrzygnięcie kodu: typ, nazwa, właściciel i klucz urządzenia, albo not_found (także wygasły i odwołany).
CREATE FUNCTION public.resolve_connect_code(p_code text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(
    (SELECT jsonb_build_object('ok', true, 'type', c.type, 'label', c.label, 'owner', c.owner, 'key', c.device_key)
       FROM public.connect_codes c
      WHERE c.code = p_code AND c.revoked_at IS NULL AND c.code_expires_at > now()),
    jsonb_build_object('ok', false, 'err', 'not_found'))
$$;

-- Odwołanie: kod i klucz urządzenia przestają działać od razu.
CREATE FUNCTION public.revoke_connect_code(p_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH r AS (UPDATE public.connect_codes SET revoked_at = now(), code = NULL WHERE id = p_id AND revoked_at IS NULL RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM r)
$$;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    'create_connect_code', 'resolve_connect_code', 'revoke_connect_code'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
