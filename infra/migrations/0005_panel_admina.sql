-- Panel admina (VO-022): kosz z plikami załączników, zgłoszenie z załącznikami, logi z filtrem poziomu
-- i doczytywaniem starszych wpisów. Odpowiedniki get_trash_attachments i cleanup_trash z dawnego API.
-- Wszystko wyłącznie dla service_role (funkcja serwera za Access).

-- Ścieżki plików wiadomości w koszu, które usunie cleanup_trash z tym samym progiem (0 = cały kosz).
CREATE FUNCTION public.get_trash_attachments(p_days integer DEFAULT 0) RETURNS TABLE(storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.storage_path FROM public.message_attachments a JOIN public.messages m ON m.id = a.message_id
  WHERE m.deleted_at IS NOT NULL AND m.deleted_at < now() - make_interval(days => greatest(coalesce(p_days, 0), 0))
    AND a.storage_path <> ''
$$;

-- Opróżnienie kosza: wiadomości w koszu dłużej niż p_days dni (0 = wszystkie). Zwraca liczbę usuniętych.
-- Pliki trzeba skasować wcześniej (get_trash_attachments), bo wiersze załączników znikają kaskadowo.
CREATE FUNCTION public.cleanup_trash(p_days integer DEFAULT 0) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH gone AS (DELETE FROM public.messages
    WHERE deleted_at IS NOT NULL AND deleted_at < now() - make_interval(days => greatest(coalesce(p_days, 0), 0)) RETURNING 1)
  SELECT count(*)::integer FROM gone
$$;

-- Nagłówek zgłoszenia do widoku rozmowy.
CREATE FUNCTION public.get_report(p_report_id uuid)
RETURNS TABLE(id uuid, ticket_number text, status text, subject text, lang text, created_at timestamptz,
  author_email text, author_account_deleted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.ticket_number, r.status, r.subject, r.lang, r.created_at,
    (SELECT f.from_email FROM public.messages f WHERE f.report_id = r.id AND f.direction = 'inbound' ORDER BY f.created_at LIMIT 1),
    r.author_account_deleted_at
  FROM public.reports r WHERE r.id = p_report_id
$$;

-- Załączniki wszystkich wiadomości zgłoszenia (poza koszem).
CREATE FUNCTION public.get_report_attachments(p_report_id uuid)
RETURNS TABLE(id uuid, message_id uuid, filename text, mime_type text, size integer, inline boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id, a.message_id, a.filename, a.mime_type, a.size, a.inline, a.created_at
  FROM public.message_attachments a JOIN public.messages m ON m.id = a.message_id
  WHERE m.report_id = p_report_id AND m.deleted_at IS NULL ORDER BY a.created_at
$$;

-- Jeden załącznik (pobranie przez funkcję serwera).
CREATE FUNCTION public.get_attachment(p_id uuid)
RETURNS TABLE(id uuid, message_id uuid, filename text, mime_type text, size integer, storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id, a.message_id, a.filename, a.mime_type, a.size, a.storage_path FROM public.message_attachments a WHERE a.id = p_id
$$;

-- Logi funkcji poczty: filtr poziomu (NULL = wszystkie) i strona starszych wpisów (p_before = najmniejszy id poprzedniej strony).
CREATE FUNCTION public.mail_logs_page(p_level text DEFAULT NULL, p_before bigint DEFAULT NULL, p_limit integer DEFAULT 50)
RETURNS TABLE(id bigint, created_at timestamptz, function_name text, level text, event text, action_key text,
  recipient text, provider text, status text, error text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT l.id, l.created_at, l.function_name, l.level, l.event, l.action_key, l.recipient, l.provider, l.status, l.error
  FROM public.mail_function_logs l
  WHERE (p_level IS NULL OR l.level = p_level) AND (p_before IS NULL OR l.id < p_before)
  ORDER BY l.id DESC LIMIT least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (ARRAY[
    'get_trash_attachments', 'cleanup_trash', 'get_report', 'get_report_attachments', 'get_attachment', 'mail_logs_page'])
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
