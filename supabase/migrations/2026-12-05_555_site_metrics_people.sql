-- 555: statystyki panelu admina — uzupełnienia istniejących kafli (decyzje
-- użytkownika 2026-12-04, familijna-server/docs/statystyki-panelu-plan.md).
-- Dodająca, zgodna wstecz (manual_log dostaje opcjonalny p_query).
--  1. Strony: urządzenie (telefon/tablet/komputer/TV), czas ładowania i komunikaty
--     błędu widoczne dla użytkownika (bez błędów skryptów) -- dzienne liczniki na
--     stronę bez historii przeglądania; unikalne osoby przez losowy identyfikator
--     przeglądarki (jak Wskazówki). site_metric_log (anon/authenticated).
--  2. Skąd przychodzą nowi: źródło pierwszego wejścia (wyszukiwarka, media
--     społecznościowe, kod QR, mail, zaproszenie, link, bezpośrednio) zapisane
--     raz przy nowym koncie (record_signup_source, konto do 14 dni).
--  3. Wskazówki: frazy wyszukiwań BEZ wyników (zgoda właściciela 2026-12-04) --
--     znormalizowane, do 60 znaków, bez adresów e-mail i długich ciągów cyfr,
--     najwyżej 300 różnych dziennie; nic nie wiąże frazy z osobą.
--  4. Użytkownicy: metody logowania, goście → konto; Gry: rodzaje i
--     niedokończone gry, pierwsza gra nowych osób -- z istniejących danych.
--  Wszystko 90 dni, odczyt tylko service_role, bez kont testowych i wykluczonych.

-- ---------- 1. Strony ----------
CREATE TABLE public.site_visitors_daily (
  day date NOT NULL,
  visitor text NOT NULL CHECK (visitor ~ '^[A-Za-z0-9_-]{8,64}$'),
  device text NOT NULL CHECK (device IN ('phone','tablet','desktop','tv')),
  logged_in boolean NOT NULL DEFAULT false,
  events integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor)
);
ALTER TABLE public.site_visitors_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_visitors_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_visitors_daily TO service_role;

CREATE TABLE public.site_metrics_daily (
  day date NOT NULL,
  page text NOT NULL,
  device text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('load','fail')),
  bucket text NOT NULL,
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page, device, kind, bucket)
);
ALTER TABLE public.site_metrics_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_metrics_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_metrics_daily TO service_role;

-- load: bucket = górna granica czasu ładowania w ms (le500 … le15000, gt15000);
-- fail: bucket = toast (dymek) albo message (komunikat w treści).
-- Limit: 500 zdarzeń na przeglądarkę dziennie.
CREATE FUNCTION public.site_metric_log(p_kind text, p_page text, p_device text, p_bucket text, p_visitor text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_day date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_events integer;
BEGIN
  IF coalesce(p_visitor, '') !~ '^[A-Za-z0-9_-]{8,64}$'
     OR p_device NOT IN ('phone','tablet','desktop','tv')
     OR p_page NOT IN ('home','games','control','editor','game-settings','bases','base-explorer','logo','polls',
          'friends','subscribers','tasks','account','marketplace','manual','connect-device','login','privacy',
          'polls-vote','go','snake','mail','other')
     OR NOT ((p_kind = 'load' AND p_bucket IN ('le500','le1000','le1500','le2000','le3000','le5000','le8000','le15000','gt15000'))
          OR (p_kind = 'fail' AND p_bucket IN ('toast','message'))) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;
  IF p_visitor LIKE 'e2e-%'
     OR (v_uid IS NOT NULL AND EXISTS (SELECT 1 FROM public.stats_exclusions_effective e WHERE e.user_id = v_uid)) THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true);
  END IF;
  INSERT INTO public.site_visitors_daily AS v (day, visitor, device, logged_in, events)
  VALUES (v_day, p_visitor, p_device, v_uid IS NOT NULL, 1)
  ON CONFLICT (day, visitor) DO UPDATE SET
    events = v.events + 1, device = EXCLUDED.device, logged_in = v.logged_in OR EXCLUDED.logged_in
  RETURNING events INTO v_events;
  IF v_events > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'rate_limited');
  END IF;
  INSERT INTO public.site_metrics_daily AS m (day, page, device, kind, bucket, n)
  VALUES (v_day, p_page, p_device, p_kind, p_bucket, 1)
  ON CONFLICT (day, page, device, kind, bucket) DO UPDATE SET n = m.n + 1;
  IF random() < 0.005 THEN
    DELETE FROM public.site_metrics_daily WHERE day < v_day - 90;
    DELETE FROM public.site_visitors_daily WHERE day < v_day - 90;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.site_metric_log(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.site_metric_log(text, text, text, text, text) TO anon, authenticated;

CREATE FUNCTION public.get_admin_site_metrics()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS d),
  v AS (SELECT * FROM public.site_visitors_daily WHERE day > (SELECT d FROM today) - 30 AND visitor NOT LIKE 'e2e-%' AND events > 0),
  m AS (SELECT * FROM public.site_metrics_daily WHERE day > (SELECT d FROM today) - 30)
  SELECT jsonb_build_object(
    'since', (SELECT min(day) FROM public.site_metrics_daily),
    'people', (SELECT jsonb_build_object(
        'total', count(DISTINCT visitor),
        'logged_in', count(DISTINCT visitor) FILTER (WHERE logged_in),
        'devices', (SELECT coalesce(jsonb_object_agg(device, c), '{}'::jsonb)
                    FROM (SELECT device, count(DISTINCT visitor) AS c FROM v GROUP BY device) x)) FROM v),
    'rows', (SELECT coalesce(jsonb_agg(jsonb_build_object('page', page, 'device', device, 'kind', kind, 'bucket', bucket,
        'n', n30, 'n7', n7) ORDER BY page, device, kind, bucket), '[]'::jsonb)
      FROM (SELECT page, device, kind, bucket, sum(n) AS n30,
                   sum(n) FILTER (WHERE day > (SELECT d FROM today) - 7) AS n7
            FROM m GROUP BY 1, 2, 3, 4) r)
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_site_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_site_metrics() TO service_role;

-- ---------- 2. Skąd przychodzą nowi ----------
CREATE TABLE public.signup_sources (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('search','social','qr','mail','invite','link','direct')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.signup_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_sources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.signup_sources TO service_role;

-- Raz na konto, tylko dla konta (albo gościa) założonego w ostatnich 14 dniach.
CREATE FUNCTION public.record_signup_source(p_source text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated'); END IF;
  IF p_source NOT IN ('search','social','qr','mail','invite','link','direct') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;
  INSERT INTO public.signup_sources (user_id, source)
  SELECT p.id, p_source FROM public.profiles p
  WHERE p.id = v_uid AND p.created_at > now() - interval '14 days'
  ON CONFLICT (user_id) DO NOTHING;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.record_signup_source(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signup_source(text) TO authenticated;

-- ---------- 3. Wskazówki: frazy bez wyników ----------
CREATE TABLE public.manual_empty_queries (
  day date NOT NULL,
  query text NOT NULL CHECK (char_length(query) BETWEEN 2 AND 60),
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, query)
);
ALTER TABLE public.manual_empty_queries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_empty_queries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.manual_empty_queries TO service_role;

DROP FUNCTION public.manual_log(text, text, text, text);
CREATE FUNCTION public.manual_log(p_kind text, p_key text, p_visitor text, p_lang text DEFAULT NULL, p_query text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_day date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_events integer;
  v_query text;
BEGIN
  IF coalesce(p_visitor, '') !~ '^[A-Za-z0-9_-]{8,64}$' OR NOT (
       (p_kind IN ('view','zoom') AND coalesce(p_key, '') ~ '^(toc|[0-9]{1,2})$')
    OR (p_kind = 'entry' AND p_key IN ('direct','other','home','games','control','editor','game-settings',
          'bases','base-explorer','logo','polls','friends','subscribers','tasks','account','marketplace',
          'manual','connect-device'))
    OR (p_kind = 'search' AND p_key IN ('hit','empty','pick'))) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;
  IF p_visitor LIKE 'e2e-%'
     OR (v_uid IS NOT NULL AND EXISTS (SELECT 1 FROM public.stats_exclusions_effective e WHERE e.user_id = v_uid)) THEN
    RETURN jsonb_build_object('ok', true, 'skipped', true);
  END IF;
  INSERT INTO public.manual_readers AS r (day, visitor, logged_in, lang, events)
  VALUES (v_day, p_visitor, v_uid IS NOT NULL, CASE WHEN p_lang IN ('pl','en','uk') THEN p_lang END, 1)
  ON CONFLICT (day, visitor) DO UPDATE SET
    events = r.events + 1,
    logged_in = r.logged_in OR EXCLUDED.logged_in,
    lang = coalesce(EXCLUDED.lang, r.lang)
  RETURNING events INTO v_events;
  IF v_events > 300 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'rate_limited');
  END IF;
  INSERT INTO public.manual_daily AS d (day, kind, key, n) VALUES (v_day, p_kind, p_key, 1)
  ON CONFLICT (day, kind, key) DO UPDATE SET n = d.n + 1;
  -- 555: fraza tylko przy braku wyników; bez e-maili i długich ciągów cyfr.
  IF p_kind = 'search' AND p_key = 'empty' THEN
    v_query := left(regexp_replace(lower(trim(coalesce(p_query, ''))), '\s+', ' ', 'g'), 60);
    IF char_length(v_query) >= 2 AND position('@' IN v_query) = 0 AND v_query !~ '[0-9]{5,}'
       AND v_query ~ '^[[:alnum:][:space:].,!?''"()-]+$'
       AND (EXISTS (SELECT 1 FROM public.manual_empty_queries q WHERE q.day = v_day AND q.query = v_query)
            OR (SELECT count(*) FROM public.manual_empty_queries q WHERE q.day = v_day) < 300) THEN
      INSERT INTO public.manual_empty_queries AS q (day, query, n) VALUES (v_day, v_query, 1)
      ON CONFLICT (day, query) DO UPDATE SET n = q.n + 1;
    END IF;
  END IF;
  IF random() < 0.01 THEN
    DELETE FROM public.manual_daily WHERE day < v_day - 90;
    DELETE FROM public.manual_readers WHERE day < v_day - 90;
    DELETE FROM public.manual_empty_queries WHERE day < v_day - 90;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.manual_log(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.manual_log(text, text, text, text, text) TO anon, authenticated;

CREATE FUNCTION public.get_admin_manual_empty_queries()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('query', query, 'n', n, 'last', last) ORDER BY n DESC, last DESC), '[]'::jsonb)
  FROM (SELECT query, sum(n) AS n, max(day) AS last FROM public.manual_empty_queries
        WHERE day > (now() AT TIME ZONE 'Europe/Warsaw')::date - 30
        GROUP BY query ORDER BY sum(n) DESC, max(day) DESC LIMIT 50) x;
$$;
REVOKE ALL ON FUNCTION public.get_admin_manual_empty_queries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_manual_empty_queries() TO service_role;

-- ---------- 4. Użytkownicy i gry (istniejące dane) ----------
-- Gość → konto: gość nie ma tożsamości logowania; dostaje ją dopiero przy zamianie
-- na konto, więc pierwsza tożsamość założona później niż konto = dawny gość.
CREATE FUNCTION public.get_admin_people_stats()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  acc AS (
    SELECT p.id, u.created_at,
      (SELECT min(i.created_at) FROM auth.identities i WHERE i.user_id = p.id) AS first_identity,
      EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id = p.id AND i.provider = 'google') AS google,
      EXISTS (SELECT 1 FROM auth.identities i WHERE i.user_id = p.id AND i.provider = 'email') AS email
    FROM public.profiles p JOIN auth.users u ON u.id = p.id
    WHERE NOT coalesce(p.is_guest, false) AND p.id NOT IN (SELECT user_id FROM ex)
  ),
  conv AS (SELECT *, first_identity - created_at AS waited FROM acc WHERE first_identity > created_at + interval '2 minutes'),
  newp AS (
    SELECT p.id, coalesce(p.is_guest, false) AS guest, s.source FROM public.profiles p
    LEFT JOIN public.signup_sources s ON s.user_id = p.id
    WHERE p.created_at > now() - interval '30 days' AND p.id NOT IN (SELECT user_id FROM ex)
  )
  SELECT jsonb_build_object(
    'logins', (SELECT jsonb_build_object('accounts', count(*),
        'google', count(*) FILTER (WHERE google), 'email', count(*) FILTER (WHERE email),
        'both', count(*) FILTER (WHERE google AND email),
        'new_30d_google', count(*) FILTER (WHERE google AND created_at > now() - interval '30 days'),
        'new_30d', count(*) FILTER (WHERE created_at > now() - interval '30 days')) FROM acc),
    'guests', jsonb_build_object(
        'active', (SELECT count(*) FROM public.profiles p WHERE coalesce(p.is_guest, false) AND p.id NOT IN (SELECT user_id FROM ex)),
        'new_30d', (SELECT count(*) FROM newp WHERE guest),
        'converted', (SELECT count(*) FROM conv),
        'converted_30d', (SELECT count(*) FROM conv WHERE first_identity > now() - interval '30 days'),
        'median_hours', (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM waited) / 3600))::numeric, 1) FROM conv)),
    'sources', jsonb_build_object(
        'accounts', (SELECT coalesce(jsonb_object_agg(src, c), '{}'::jsonb) FROM
          (SELECT coalesce(source, 'unknown') AS src, count(*) AS c FROM newp WHERE NOT guest GROUP BY 1) x),
        'guests', (SELECT coalesce(jsonb_object_agg(src, c), '{}'::jsonb) FROM
          (SELECT coalesce(source, 'unknown') AS src, count(*) AS c FROM newp WHERE guest GROUP BY 1) x),
        'since', (SELECT min(created_at) FROM public.signup_sources))
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_people_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_people_stats() TO service_role;

-- Gry: skąd pochodzą (własne, demo, Społeczność, plik, kopia od kogoś), niedokończone
-- (szkic, ankieta w toku) i pierwsza własna gra nowych osób (pytania, start od demo).
CREATE FUNCTION public.get_admin_games_breakdown()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  g AS (
    SELECT g.*,
      EXISTS (SELECT 1 FROM public.game_import_receipts r WHERE r.game_id = g.id) AS imported,
      CASE WHEN g.is_demo THEN 'demo'
           WHEN g.source_market_id IS NOT NULL THEN 'market'
           WHEN g.received_from_identity IS NOT NULL THEN 'copy'
           WHEN EXISTS (SELECT 1 FROM public.game_import_receipts r WHERE r.game_id = g.id) THEN 'file'
           ELSE 'own' END AS origin
    FROM public.games g WHERE g.owner_id NOT IN (SELECT user_id FROM ex)
  ),
  firsts AS (
    SELECT DISTINCT ON (g.owner_id) g.owner_id, g.id,
      (SELECT count(*) FROM public.questions q WHERE q.game_id = g.id) AS questions
    FROM g JOIN public.profiles p ON p.id = g.owner_id
    WHERE g.origin = 'own' AND p.created_at > now() - interval '90 days'
    ORDER BY g.owner_id, g.created_at
  ),
  newp AS (
    SELECT p.id,
      (SELECT gg.is_demo FROM public.game_sessions s JOIN public.games gg ON gg.id = s.game_id
        WHERE gg.owner_id = p.id AND coalesce(s.stats_detail #> '{settings,testMode}', 'false'::jsonb) <> 'true'::jsonb
        ORDER BY s.started_at LIMIT 1) AS first_play_demo
    FROM public.profiles p
    WHERE p.created_at > now() - interval '90 days' AND NOT coalesce(p.is_guest, false)
      AND p.id NOT IN (SELECT user_id FROM ex)
  )
  SELECT jsonb_build_object(
    'origins', (SELECT coalesce(jsonb_object_agg(origin, jsonb_build_object('total', c, 'new_30d', c30)), '{}'::jsonb)
      FROM (SELECT origin, count(*) AS c, count(*) FILTER (WHERE created_at > now() - interval '30 days') AS c30 FROM g GROUP BY 1) x),
    'unfinished', (SELECT jsonb_build_object(
        'draft', count(*) FILTER (WHERE status = 'draft'),
        'poll', count(*) FILTER (WHERE status IN ('poll_open','poll_stopped')),
        'draft_old', count(*) FILTER (WHERE status = 'draft' AND updated_at < now() - interval '30 days'))
      FROM g WHERE origin IN ('own','file')),
    'first_game', (SELECT jsonb_build_object('people', count(*),
        'median_questions', percentile_cont(0.5) WITHIN GROUP (ORDER BY questions),
        'empty', count(*) FILTER (WHERE questions = 0)) FROM firsts),
    'first_play', (SELECT jsonb_build_object('played', count(first_play_demo),
        'demo', count(*) FILTER (WHERE first_play_demo)) FROM newp)
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_games_breakdown() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_games_breakdown() TO service_role;

NOTIFY pgrst, 'reload schema';
