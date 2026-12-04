-- 553: statystyki korzystania dla panelu admina (decyzja użytkownika 2026-12-04).
-- Dodająca, zgodna wstecz.
--  1. Wskazówki (/manual/): dzienne liczniki bez historii przeglądania --
--     otwarcia rozdziałów i spisu, wejścia przyciskiem „?” (z której strony),
--     wyszukiwania (z wynikami, bez wyników, wybrany wynik), powiększenia
--     zrzutów. Szukanej frazy NIE zapisujemy (tylko czy coś znaleziono).
--     Unikalnych czytelników liczy losowy identyfikator przeglądarki
--     (localStorage, jak w wężu) -- jeden wiersz na dzień, bez listy rozdziałów.
--     Testy e2e: identyfikator z prefiksem "e2e-" pomijany w statystykach;
--     konta testowe i wykluczone (stats_exclusions_effective) nie zapisują nic.
--  2. Strony serwisu: ile osób z kontem korzystało z danej strony danego dnia
--     (site_activity_ping, jeden wiersz dzień-strona-osoba, widoczna karta).
--  Oba zbiory żyją 90 dni (jak site_activity_hours). Odczyt tylko service_role.

CREATE TABLE public.manual_daily (
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('view','entry','search','zoom')),
  key text NOT NULL CHECK (key ~ '^[a-z0-9.-]{1,24}$'),
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, key)
);
ALTER TABLE public.manual_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.manual_daily TO service_role;

CREATE TABLE public.manual_readers (
  day date NOT NULL,
  visitor text NOT NULL CHECK (visitor ~ '^[A-Za-z0-9_-]{8,64}$'),
  logged_in boolean NOT NULL DEFAULT false,
  lang text CHECK (lang IN ('pl','en','uk')),
  events integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, visitor)
);
ALTER TABLE public.manual_readers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_readers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.manual_readers TO service_role;

-- Zapis zdarzenia Wskazówek. Klucz:
--   view, zoom -- "toc" (spis treści) albo numer rozdziału;
--   entry      -- strona, z której przyszedł czytelnik, "direct" albo "other";
--   search     -- "hit" (są wyniki), "empty" (brak wyników), "pick" (wybrany wynik).
-- Limit: 300 zdarzeń na przeglądarkę dziennie. Błędne dane -- ok:false, bez wyjątku.
CREATE FUNCTION public.manual_log(p_kind text, p_key text, p_visitor text, p_lang text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_day date := (now() AT TIME ZONE 'Europe/Warsaw')::date;
  v_events integer;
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
  IF random() < 0.01 THEN
    DELETE FROM public.manual_daily WHERE day < v_day - 90;
    DELETE FROM public.manual_readers WHERE day < v_day - 90;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.manual_log(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.manual_log(text, text, text, text) TO anon, authenticated;

-- Statystyki Wskazówek dla panelu admina (Worker, service_role).
CREATE FUNCTION public.get_admin_manual_stats()
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS d),
  r AS (SELECT * FROM public.manual_readers WHERE visitor NOT LIKE 'e2e-%' AND events > 0),
  dd AS (SELECT * FROM public.manual_daily WHERE day > (SELECT d FROM today) - 30),
  days AS (
    SELECT g.d::date AS day FROM generate_series((SELECT d FROM today) - 13, (SELECT d FROM today), interval '1 day') AS g(d)
  ),
  sums AS (
    SELECT kind, key,
           sum(n) AS n30,
           sum(n) FILTER (WHERE day > (SELECT d FROM today) - 7) AS n7
    FROM dd GROUP BY kind, key
  )
  SELECT jsonb_build_object(
    'readers', (SELECT jsonb_build_object(
        'today', count(DISTINCT visitor) FILTER (WHERE day = (SELECT d FROM today)),
        'last_7d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 7),
        'last_30d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 30),
        'logged_in_30d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 30 AND logged_in),
        'pl_30d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 30 AND lang = 'pl'),
        'en_30d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 30 AND lang = 'en'),
        'uk_30d', count(DISTINCT visitor) FILTER (WHERE day > (SELECT d FROM today) - 30 AND lang = 'uk'))
      FROM r),
    'totals', (SELECT coalesce(jsonb_object_agg(kind, jsonb_build_object(
        'today', (SELECT coalesce(sum(n), 0) FROM dd x WHERE x.kind = k.kind AND x.day = (SELECT d FROM today)),
        'last_7d', (SELECT coalesce(sum(n), 0) FROM dd x WHERE x.kind = k.kind AND x.day > (SELECT d FROM today) - 7),
        'last_30d', (SELECT coalesce(sum(n), 0) FROM dd x WHERE x.kind = k.kind))), '{}'::jsonb)
      FROM unnest(ARRAY['view','entry','search','zoom']) AS k(kind)),
    'keys', (SELECT coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'key', key, 'last_7d', coalesce(n7, 0), 'last_30d', n30)
        ORDER BY kind, n30 DESC, key), '[]'::jsonb) FROM sums),
    'daily', (SELECT jsonb_agg(jsonb_build_object('day', days.day,
        'views', (SELECT coalesce(sum(n), 0) FROM public.manual_daily x WHERE x.day = days.day AND x.kind = 'view'),
        'readers', (SELECT count(*) FROM r WHERE r.day = days.day)) ORDER BY days.day)
      FROM days)
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_manual_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_manual_stats() TO service_role;

-- 2. Strony serwisu: dzień-strona-osoba.
CREATE TABLE public.site_page_days (
  day date NOT NULL,
  page text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (day, page, user_id)
);
ALTER TABLE public.site_page_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_page_days FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_page_days TO service_role;

CREATE OR REPLACE FUNCTION public.site_activity_ping(p_tab_id uuid, p_page text, p_game_id uuid DEFAULT NULL, p_visible boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE uid uuid := auth.uid(); gid uuid;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
 IF p_tab_id IS NULL OR p_page IS NULL OR p_page NOT IN
 ('home','games','control','editor','game-settings','bases','base-explorer','logo','polls','polls-hub','subscriptions','friends','subscribers','tasks','account','marketplace','manual','connect-device') THEN RAISE EXCEPTION 'invalid_page'; END IF;
 IF p_game_id IS NOT NULL AND p_page IN ('control','editor','game-settings','polls') THEN
   SELECT id INTO gid FROM public.games WHERE id=p_game_id AND owner_id=uid;
 END IF;
 -- One row per tab, bounded lifetime. No historical log.
 DELETE FROM public.site_activity WHERE last_seen_at < now()-interval '1 day';
 DELETE FROM public.site_activity_hours WHERE bucket < now()-interval '90 days';
 INSERT INTO public.site_activity_hours(bucket,user_id) VALUES(date_trunc('hour',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',uid) ON CONFLICT DO NOTHING;
 -- 553: która strona danego dnia (tylko widoczna karta), bez godzin i kolejności.
 IF coalesce(p_visible,true) THEN
   INSERT INTO public.site_page_days(day,page,user_id) VALUES((now() AT TIME ZONE 'Europe/Warsaw')::date,p_page,uid) ON CONFLICT DO NOTHING;
   IF random() < 0.001 THEN
     DELETE FROM public.site_page_days WHERE day < (now() AT TIME ZONE 'Europe/Warsaw')::date - 90;
   END IF;
 END IF;
 INSERT INTO public.site_activity(user_id,tab_id,page,game_id,visible,last_seen_at)
 VALUES(uid,p_tab_id,p_page,gid,coalesce(p_visible,true),now())
 ON CONFLICT(user_id,tab_id) DO UPDATE SET page=excluded.page,game_id=excluded.game_id,visible=excluded.visible,last_seen_at=excluded.last_seen_at;
END $$;
REVOKE ALL ON FUNCTION public.site_activity_ping(uuid,text,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.site_activity_ping(uuid,text,uuid,boolean) TO authenticated;

-- Osoby na stronę (bez kont testowych i wykluczonych): dziś, 7 i 30 dni.
CREATE FUNCTION public.get_admin_page_usage()
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Warsaw')::date AS d),
  s AS (
    SELECT * FROM public.site_page_days
    WHERE day > (SELECT d FROM today) - 30
      AND user_id NOT IN (SELECT user_id FROM public.stats_exclusions_effective)
  ), pages AS (
    SELECT page,
      count(DISTINCT user_id) FILTER (WHERE day = (SELECT d FROM today)) AS today,
      count(DISTINCT user_id) FILTER (WHERE day > (SELECT d FROM today) - 7) AS last_7d,
      count(DISTINCT user_id) AS last_30d,
      count(*) AS person_days_30d
    FROM s GROUP BY page
  )
  SELECT jsonb_build_object(
    'since', (SELECT min(day) FROM public.site_page_days),
    'people', (SELECT jsonb_build_object(
        'today', count(DISTINCT user_id) FILTER (WHERE day = (SELECT d FROM today)),
        'last_7d', count(DISTINCT user_id) FILTER (WHERE day > (SELECT d FROM today) - 7),
        'last_30d', count(DISTINCT user_id)) FROM s),
    'pages', (SELECT coalesce(jsonb_agg(jsonb_build_object('page', page, 'today', today, 'last_7d', last_7d,
        'last_30d', last_30d, 'person_days_30d', person_days_30d) ORDER BY last_30d DESC, page), '[]'::jsonb) FROM pages)
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_page_usage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_page_usage() TO service_role;

NOTIFY pgrst, 'reload schema';
