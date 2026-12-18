-- Wykluczenia także po nazwie konta (uwaga właściciela 2026-12-18, pod późniejsze statystyki jak w poprzednim projekcie).
-- Wzorzec bez „@” to nazwa użytkownika („*” jako dowolny ciąg). Wiadomości z adresu konta o tej nazwie są wykluczone,
-- a is_excluded_user(uuid) posłuży statystykom. Wszystko wyłącznie dla service_role.

ALTER TABLE public.admin_exclusions DROP CONSTRAINT admin_exclusions_pattern_check;
ALTER TABLE public.admin_exclusions ADD CONSTRAINT admin_exclusions_pattern_check CHECK (length(pattern) <= 320
  AND (pattern ~ '^[a-z0-9.+_*-]+@[a-z0-9.*-]+$' OR pattern ~ '^[a-z0-9._*-]+$'));

CREATE OR REPLACE FUNCTION public.is_excluded_email(p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(EXISTS (SELECT 1 FROM public.admin_exclusions e
    WHERE e.pattern LIKE '%@%' AND lower(btrim(p_email)) LIKE public._exclusion_like(e.pattern)), false)
  OR coalesce(EXISTS (SELECT 1 FROM public.profiles p JOIN public.admin_exclusions e
    ON e.pattern NOT LIKE '%@%' AND lower(p.username) LIKE public._exclusion_like(e.pattern)
    WHERE p.username IS NOT NULL AND public._norm_email(p.email) = public._norm_email(p_email)), false)
$$;

-- Konto wykluczone po adresie albo po nazwie (do statystyk).
CREATE FUNCTION public.is_excluded_user(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT public.is_excluded_email(p.email)
    OR EXISTS (SELECT 1 FROM public.admin_exclusions e WHERE e.pattern NOT LIKE '%@%'
      AND lower(coalesce(p.username, '')) LIKE public._exclusion_like(e.pattern))
    FROM public.profiles p WHERE p.id = p_user), false)
$$;

DROP FUNCTION public.admin_exclusions_list();
CREATE FUNCTION public.admin_exclusions_list()
RETURNS TABLE(pattern text, kind text, note text, automatic boolean, created_at timestamptz, messages bigint, accounts bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT e.pattern, CASE WHEN e.pattern LIKE '%@%' THEN 'email' ELSE 'username' END, e.note, e.automatic, e.created_at,
    (SELECT count(*) FROM public.messages m
      WHERE CASE WHEN e.pattern LIKE '%@%'
        THEN lower(btrim(CASE WHEN m.direction = 'inbound' THEN m.from_email ELSE m.to_email END)) LIKE public._exclusion_like(e.pattern)
        ELSE EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) LIKE public._exclusion_like(e.pattern)
          AND public._norm_email(p.email) = public._norm_email(CASE WHEN m.direction = 'inbound' THEN m.from_email ELSE m.to_email END)) END),
    (SELECT count(*) FROM public.profiles p
      WHERE CASE WHEN e.pattern LIKE '%@%' THEN lower(btrim(p.email)) LIKE public._exclusion_like(e.pattern)
        ELSE lower(coalesce(p.username, '')) LIKE public._exclusion_like(e.pattern) END)
  FROM public.admin_exclusions e ORDER BY e.automatic DESC, e.created_at
$$;

CREATE OR REPLACE FUNCTION public.admin_exclusion_add(p_pattern text, p_note text DEFAULT '') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v text := lower(btrim(coalesce(p_pattern, '')));
BEGIN
  IF length(v) > 320 OR v ~ '^[*@.]*$'
     OR NOT (v ~ '^[a-z0-9.+_*-]+@[a-z0-9.*-]+$' OR v ~ '^[a-z0-9._*-]+$') OR v ~ '^\*+@\*+$' THEN
    RETURN 'invalid_pattern';
  END IF;
  INSERT INTO public.admin_exclusions (pattern, note) VALUES (v, left(btrim(coalesce(p_note, '')), 200))
  ON CONFLICT (pattern) DO NOTHING;
  RETURN 'ok';
END $$;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    'is_excluded_email', 'is_excluded_user', 'admin_exclusions_list', 'admin_exclusion_add'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
