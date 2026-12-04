-- 556: prośba o ocenę po udanej chwili (decyzja użytkownika 2026-12-04):
-- skończona gra w Control albo zatwierdzone wyniki ankiety (najwcześniej 2 dni
-- od założenia konta), bez takiej chwili zapas po 7 dniach. Zdarzenie zapisuje
-- powód pokazania (trigger: game / poll / fallback), lejek liczy pokazania
-- i wysłane oceny według powodu. app_rating_prompt_log: p_trigger opcjonalny
-- (zgodna wstecz z wdrożoną stroną). Powtarzalna (sql-gate).

ALTER TABLE public.app_rating_prompt_events
  ADD COLUMN IF NOT EXISTS trigger text CHECK (trigger IS NULL OR trigger IN ('game', 'poll', 'fallback'));

DROP FUNCTION IF EXISTS public.app_rating_prompt_log(text, text, integer, text, smallint);
DROP FUNCTION IF EXISTS public.app_rating_prompt_log(text, text, integer, text, smallint, text);
CREATE FUNCTION public.app_rating_prompt_log(p_outcome text, p_page text, p_ms integer DEFAULT NULL, p_device text DEFAULT NULL, p_stars smallint DEFAULT NULL, p_trigger text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RETURN false; END IF;
  IF p_outcome IS NULL OR p_outcome NOT IN ('shown', 'sent', 'later', 'never', 'closed') THEN RETURN false; END IF;
  IF p_page IS NULL OR p_page !~ '^[A-Za-z]{1,32}$' THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.app_rating_prompt_events e
        WHERE e.user_id = v_uid AND e.created_at > now() - interval '1 day') >= 40 THEN
    RETURN false;
  END IF;
  INSERT INTO public.app_rating_prompt_events (user_id, outcome, page, from_guest, test_account, ms_open, device, stars, trigger)
  VALUES (
    v_uid, p_outcome, p_page,
    coalesce((SELECT p.is_guest FROM public.profiles p WHERE p.id = v_uid), false),
    EXISTS (SELECT 1 FROM public.stats_exclusions_effective x WHERE x.user_id = v_uid),
    CASE WHEN p_ms BETWEEN 0 AND 86400000 THEN p_ms END,
    CASE WHEN p_device IN ('phone', 'tablet', 'desktop', 'tv') THEN p_device END,
    CASE WHEN p_stars BETWEEN 1 AND 5 THEN p_stars END,
    CASE WHEN p_trigger IN ('game', 'poll', 'fallback') THEN p_trigger END
  );
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.app_rating_prompt_log(text, text, integer, text, smallint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.app_rating_prompt_log(text, text, integer, text, smallint, text) TO authenticated;

-- Lejek: dotychczasowe pola + szczegóły rezygnacji i urządzenia.
--  closed_fast: zamknięte (X/Esc/tło) w mniej niż 3 s; closed_median_s: mediana
--  sekund do zamknięcia; abandoned_stars: rezygnacja po zaznaczeniu gwiazdek;
--  shown_phone/tablet/desktop: pokazania według urządzenia.
CREATE OR REPLACE FUNCTION public.get_rating_prompt_funnel()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ev AS (
    SELECT e.* FROM public.app_rating_prompt_events e
    WHERE NOT e.test_account
      AND (e.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.stats_exclusions_effective x WHERE x.user_id = e.user_id))
      AND e.created_at >= now() - interval '30 days'
  ), win AS (
    SELECT 'd7' AS k, interval '7 days' AS span UNION ALL SELECT 'd30', interval '30 days'
  )
  SELECT coalesce(jsonb_object_agg(w.k, jsonb_build_object(
    'shown',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown'),
    'sent',   (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'sent'),
    'later',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'later'),
    'never',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'never'),
    'closed', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'closed'),
    'users',  (SELECT count(DISTINCT user_id) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown'),
    'guest_shown', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND from_guest),
    'guest_sent',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'sent' AND from_guest),
    'closed_fast', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'closed' AND ms_open < 3000),
    'closed_median_s', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY ms_open) / 1000.0)::numeric, 1)
                          FROM ev WHERE ev.created_at >= now() - w.span AND outcome IN ('closed', 'later', 'never') AND ms_open IS NOT NULL),
    'abandoned_stars', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome IN ('closed', 'later', 'never') AND stars IS NOT NULL),
    'shown_phone',   (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND device = 'phone'),
    'shown_tablet',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND device = 'tablet'),
    'shown_desktop', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND device IN ('desktop', 'tv')),
    'shown_game',     (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND trigger = 'game'),
    'sent_game',      (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'sent' AND trigger = 'game'),
    'shown_poll',     (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND trigger = 'poll'),
    'sent_poll',      (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'sent' AND trigger = 'poll'),
    'shown_fallback', (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'shown' AND trigger = 'fallback'),
    'sent_fallback',  (SELECT count(*) FROM ev WHERE ev.created_at >= now() - w.span AND outcome = 'sent' AND trigger = 'fallback')
  )), '{}'::jsonb)
  FROM win w;
$$;
REVOKE ALL ON FUNCTION public.get_rating_prompt_funnel() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_rating_prompt_funnel() TO service_role;
