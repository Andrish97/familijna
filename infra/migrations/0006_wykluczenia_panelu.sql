-- Wykluczenia panelu admina (krok 6a, wzorzec exclusions.js z poprzedniego projektu): adresy testów nie pokazują się
-- w skrzynce, zgłoszeniach ani licznikach. Wzorzec to adres z „*” jako dowolnym ciągiem. Wzorce automatyczne
-- (testy stagingu) zostają na stałe, własne dodaje i usuwa właściciel w zakładce „Wykluczenia”.
-- „Pokaż wykluczone” w skrzynce (p_show_excluded) pokazuje je mimo to. Wszystko wyłącznie dla service_role.

CREATE TABLE public.admin_exclusions (
  pattern text PRIMARY KEY CHECK (length(pattern) <= 320 AND pattern ~ '^[a-z0-9.+_*-]+@[a-z0-9.*-]+$'),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  automatic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_exclusions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_exclusions FROM PUBLIC, anon, authenticated;
INSERT INTO public.admin_exclusions (pattern, note, automatic) VALUES
  ('ci+*@test.verseon.app', 'Konta testów stagingu', true),
  ('panel-*@test.verseon.app', 'Testy panelu admina', true);

-- Wzorzec jako LIKE: „_” dosłownie, „*” jako „%” („%” i „\” nie przechodzą przez CHECK).
CREATE FUNCTION public._exclusion_like(p_pattern text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT replace(replace(p_pattern, '_', '\_'), '*', '%') $$;

CREATE FUNCTION public.is_excluded_email(p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(EXISTS (SELECT 1 FROM public.admin_exclusions e
    WHERE lower(btrim(p_email)) LIKE public._exclusion_like(e.pattern)), false)
$$;

DROP FUNCTION public.list_messages(text, integer, integer);
CREATE FUNCTION public.list_messages(p_filter text DEFAULT 'inbox', p_limit integer DEFAULT 50, p_offset integer DEFAULT 0,
  p_show_excluded boolean DEFAULT false)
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
    AND (p_show_excluded OR NOT public.is_excluded_email(CASE WHEN m.direction = 'inbound' THEN m.from_email ELSE m.to_email END))
  ORDER BY coalesce(CASE WHEN p_filter = 'trash' THEN m.deleted_at END, m.created_at) DESC
  LIMIT least(greatest(p_limit, 1), 200) OFFSET greatest(p_offset, 0)
$$;

-- Zgłoszenie testowe: pierwsza wiadomość przychodząca z wykluczonego adresu.
CREATE FUNCTION public._report_excluded(p_report uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT public.is_excluded_email(f.from_email) FROM public.messages f
    WHERE f.report_id = p_report AND f.direction = 'inbound' ORDER BY f.created_at LIMIT 1), false)
$$;

CREATE OR REPLACE FUNCTION public.mailbox_counts() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'unread', (SELECT count(*) FROM public.messages WHERE direction = 'inbound' AND deleted_at IS NULL AND NOT is_read
                 AND NOT public.is_excluded_email(from_email)),
    'open_reports', (SELECT count(*) FROM public.reports r WHERE r.status = 'open' AND NOT public._report_excluded(r.id)),
    'trash', (SELECT count(*) FROM public.messages WHERE deleted_at IS NOT NULL
                AND NOT public.is_excluded_email(CASE WHEN direction = 'inbound' THEN from_email ELSE to_email END)))
$$;

DROP FUNCTION public.list_reports(text, integer, integer);
CREATE FUNCTION public.list_reports(p_status text DEFAULT 'all', p_limit integer DEFAULT 50, p_offset integer DEFAULT 0,
  p_show_excluded boolean DEFAULT false)
RETURNS TABLE(id uuid, ticket_number text, status text, subject text, lang text, created_at timestamptz,
  message_count bigint, unread bigint, last_message_at timestamptz, author_email text, author_account_deleted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.ticket_number, r.status, r.subject, r.lang, r.created_at,
    count(m.id), count(m.id) FILTER (WHERE m.direction = 'inbound' AND NOT m.is_read),
    max(m.created_at),
    (SELECT f.from_email FROM public.messages f WHERE f.report_id = r.id AND f.direction = 'inbound' ORDER BY f.created_at LIMIT 1),
    r.author_account_deleted_at
  FROM public.reports r LEFT JOIN public.messages m ON m.report_id = r.id AND m.deleted_at IS NULL
  WHERE (p_status = 'all' OR r.status = p_status) AND (p_show_excluded OR NOT public._report_excluded(r.id))
  GROUP BY r.id
  ORDER BY coalesce(max(m.created_at), r.created_at) DESC
  LIMIT least(greatest(p_limit, 1), 200) OFFSET greatest(p_offset, 0)
$$;

-- Zakładka „Wykluczenia”: wzorce z liczbą pasujących wiadomości, dodanie i usunięcie własnych.
CREATE FUNCTION public.admin_exclusions_list()
RETURNS TABLE(pattern text, note text, automatic boolean, created_at timestamptz, messages bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT e.pattern, e.note, e.automatic, e.created_at,
    (SELECT count(*) FROM public.messages m
      WHERE lower(btrim(CASE WHEN m.direction = 'inbound' THEN m.from_email ELSE m.to_email END)) LIKE public._exclusion_like(e.pattern))
  FROM public.admin_exclusions e ORDER BY e.automatic DESC, e.created_at
$$;

CREATE FUNCTION public.admin_exclusion_add(p_pattern text, p_note text DEFAULT '') RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v text := lower(btrim(coalesce(p_pattern, '')));
BEGIN
  IF length(v) > 320 OR v !~ '^[a-z0-9.+_*-]+@[a-z0-9.*-]+$' OR v ~ '^\*+@\*+$' THEN RETURN 'invalid_pattern'; END IF;
  INSERT INTO public.admin_exclusions (pattern, note) VALUES (v, left(btrim(coalesce(p_note, '')), 200))
  ON CONFLICT (pattern) DO NOTHING;
  RETURN 'ok';
END $$;

CREATE FUNCTION public.admin_exclusion_remove(p_pattern text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH d AS (DELETE FROM public.admin_exclusions WHERE pattern = lower(btrim(p_pattern)) AND NOT automatic RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM d)
$$;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    '_exclusion_like', 'is_excluded_email', '_report_excluded', 'list_messages', 'mailbox_counts', 'list_reports',
    'admin_exclusions_list', 'admin_exclusion_add', 'admin_exclusion_remove'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
