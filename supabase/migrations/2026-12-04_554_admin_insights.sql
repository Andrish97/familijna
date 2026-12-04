-- 554: kolejne statystyki panelu admina z danych, które już są w bazie
-- (decyzja użytkownika 2026-12-04, „więcej przydatnych statystyk”). Dodająca,
-- tylko odczyt, bez nowego zbierania danych. Bez kont testowych i wykluczonych
-- (stats_exclusions_effective) i bez rozgrywek w trybie testowym.
--  1. Kiedy grają: rozgrywki z 90 dni wg dnia tygodnia i godziny (czas polski)
--     -- pomaga wybrać porę przerwy technicznej.
--  2. Aktywacja nowych: osoby z kontem zarejestrowane 7–90 dni temu -- ile
--     stworzyło grę i ile rozegrało grę w ciągu 7 dni, mediana godzin do tego.
--  3. Znajomi i kopie: znajomości (przyjęte, oczekujące, odrzucone), wysłane
--     kopie gier i logo (przyjęte, odrzucone), udostępnione bazy pytań.
CREATE FUNCTION public.get_admin_insights()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  plays AS (
    SELECT s.started_at, s.status, g.owner_id
    FROM public.game_sessions s JOIN public.games g ON g.id = s.game_id
    WHERE s.started_at > now() - interval '90 days'
      AND coalesce(s.stats_detail #> '{settings,testMode}', 'false'::jsonb) <> 'true'::jsonb
      AND g.owner_id NOT IN (SELECT user_id FROM ex)
  ),
  heat AS (
    SELECT extract(isodow FROM started_at AT TIME ZONE 'Europe/Warsaw')::int AS dow,
           extract(hour FROM started_at AT TIME ZONE 'Europe/Warsaw')::int AS hour,
           count(*) AS n
    FROM plays GROUP BY 1, 2
  ),
  cohort AS (
    SELECT p.id, p.created_at,
      (SELECT min(g.created_at) FROM public.games g WHERE g.owner_id = p.id) AS first_game,
      (SELECT min(s.started_at) FROM public.game_sessions s JOIN public.games g ON g.id = s.game_id
        WHERE g.owner_id = p.id AND coalesce(s.stats_detail #> '{settings,testMode}', 'false'::jsonb) <> 'true'::jsonb) AS first_play
    FROM public.profiles p
    WHERE NOT coalesce(p.is_guest, false)
      AND p.created_at BETWEEN now() - interval '90 days' AND now() - interval '7 days'
      AND p.id NOT IN (SELECT user_id FROM ex)
  ),
  fr AS (
    SELECT f.* FROM public.friendships f
    WHERE f.requester_id NOT IN (SELECT user_id FROM ex)
      AND (f.addressee_id IS NULL OR f.addressee_id NOT IN (SELECT user_id FROM ex))
  ),
  offers AS (
    SELECT o.* FROM public.resource_copy_offers o
    WHERE o.sender_id NOT IN (SELECT user_id FROM ex)
  )
  SELECT jsonb_build_object(
    'when', jsonb_build_object(
      'total_90d', (SELECT count(*) FROM plays),
      'heat', (SELECT coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'hour', hour, 'n', n) ORDER BY dow, hour), '[]'::jsonb) FROM heat)),
    'activation', (SELECT jsonb_build_object(
      'cohort', count(*),
      'game_7d', count(*) FILTER (WHERE first_game < created_at + interval '7 days'),
      'play_7d', count(*) FILTER (WHERE first_play < created_at + interval '7 days'),
      'game_ever', count(first_game),
      'play_ever', count(first_play),
      'median_hours_to_game', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_game - created_at) / 3600)
          FILTER (WHERE first_game IS NOT NULL))::numeric, 1),
      'median_hours_to_play', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_play - created_at) / 3600)
          FILTER (WHERE first_play IS NOT NULL))::numeric, 1)) FROM cohort),
    'social', jsonb_build_object(
      'friends_accepted', (SELECT count(*) FROM fr WHERE status = 'active'),
      'friends_accepted_30d', (SELECT count(*) FROM fr WHERE status = 'active' AND accepted_at > now() - interval '30 days'),
      'friends_pending', (SELECT count(*) FROM fr WHERE status = 'pending'),
      'friends_declined_30d', (SELECT count(*) FROM fr WHERE status = 'declined' AND declined_at > now() - interval '30 days'),
      'people_with_friends', (SELECT count(DISTINCT u) FROM fr, LATERAL (VALUES (requester_id), (addressee_id)) v(u)
          WHERE status = 'active' AND u IS NOT NULL),
      'offers', (SELECT coalesce(jsonb_object_agg(kind, v), '{}'::jsonb) FROM (
          SELECT coalesce(resource_kind, '?') AS kind, jsonb_build_object(
            'sent_30d', count(*) FILTER (WHERE created_at > now() - interval '30 days'),
            'sent', count(*),
            'accepted', count(*) FILTER (WHERE status = 'accepted'),
            'declined', count(*) FILTER (WHERE status = 'declined'),
            'pending', count(*) FILTER (WHERE status = 'pending')) AS v
          FROM offers GROUP BY 1) x),
      'base_shares', (SELECT count(*) FROM public.question_base_shares sh
          WHERE sh.user_id NOT IN (SELECT user_id FROM ex)),
      'base_shares_30d', (SELECT count(*) FROM public.question_base_shares sh
          WHERE sh.user_id NOT IN (SELECT user_id FROM ex) AND sh.created_at > now() - interval '30 days'))
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_insights() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_insights() TO service_role;

NOTIFY pgrst, 'reload schema';
