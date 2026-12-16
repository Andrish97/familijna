-- Formularz kontaktu tylko przez funkcję serwera (CAPTCHA Turnstile). Przeglądarka nie wywołuje już
-- save_form_message bezpośrednio. Funkcja przekazuje konto zalogowanego jawnie (p_user_id).
CREATE FUNCTION public.save_form_message_for(p_user_id uuid, p_email text, p_subject text, p_body text, p_lang text DEFAULT 'pl')
RETURNS TABLE(ok boolean, err text, message_id uuid, ticket_number text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := p_user_id;
  v_email text := public._norm_email(p_email);
  v_report uuid; v_ticket text; v_msg uuid;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
    IF NOT FOUND THEN v_uid := NULL; v_email := NULL; END IF;
  END IF;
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

REVOKE ALL ON FUNCTION public.save_form_message_for(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_form_message_for(uuid, text, text, text, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.save_form_message(text, text, text, text) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
