-- 557: uzupełnienia istniejących kafli panelu admina (decyzja użytkownika 2026-12-04,
-- familijna-server/docs/statystyki-panelu-plan.md, pozycje 2, 3, 5, 6, 8, 9). Tylko odczyt
-- istniejących danych, bez kont testowych i wykluczonych, odczyt service_role.
--   market  -- Gry Społeczności: opublikowane, czekające, dodania do biblioteki, oceny, najczęściej dodawane
--   polls   -- ankiety: podliczone (gra gotowa), w toku, zatrzymane bez podliczenia, porzucone, głosujący
--   devices -- podłączanie urządzeń w 30 dni: kodem albo linkiem / kodem QR, wg urządzenia
--   mails   -- maile 7 dni wg rodzaju (wysłane, nieudane, w kolejce) i powiadomienia push
--   logos   -- rodzaje logo (tekst / obraz) i własne motywy wyświetlacza
--   churn   -- osoby, które grały i nie wróciły od 30 dni (aktywność z 90 dni i ostatnie logowanie)
CREATE FUNCTION public.get_admin_extra_stats()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  pg AS (
    SELECT g.id, g.status, g.poll_opened_at, g.created_at FROM public.games g
    WHERE g.type IN ('poll_text','poll_points') AND NOT g.is_demo AND g.source_market_id IS NULL
      AND g.owner_id NOT IN (SELECT user_id FROM ex)
  ),
  voters AS (
    SELECT v.game_id, count(DISTINCT coalesce(v.voter_user_id::text, v.voter_token)) AS people, max(v.created_at) AS last_vote
    FROM public.poll_votes v WHERE v.game_id IN (SELECT id FROM pg) GROUP BY v.game_id
  ),
  players AS (
    SELECT g.owner_id AS id, max(s.started_at) AS last_play
    FROM public.game_sessions s JOIN public.games g ON g.id = s.game_id
    WHERE coalesce(s.stats_detail #> '{settings,testMode}', 'false'::jsonb) <> 'true'::jsonb
      AND g.owner_id NOT IN (SELECT user_id FROM ex)
    GROUP BY g.owner_id
  ),
  seen AS (
    SELECT p.id, p.last_play, greatest(
      (SELECT max(h.bucket) FROM public.site_activity_hours h WHERE h.user_id = p.id),
      (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = p.id), p.last_play) AS last_seen
    FROM players p
  ),
  mq AS (
    SELECT coalesce(m.notification_source_kind, m.meta ->> 'type', 'other') AS kind, m.status
    FROM public.mail_queue m WHERE m.created_at > now() - interval '7 days'
  )
  SELECT jsonb_build_object(
    'market', jsonb_build_object(
      'published', (SELECT count(*) FROM public.market_games WHERE status = 'published'),
      'pending', (SELECT count(*) FROM public.market_games WHERE status = 'pending'),
      'adds_30d', (SELECT count(*) FROM public.user_market_library l WHERE l.created_at > now() - interval '30 days'
                     AND l.user_id NOT IN (SELECT user_id FROM ex)),
      'ratings_30d', (SELECT count(*) FROM public.market_game_ratings r WHERE r.created_at > now() - interval '30 days'
                     AND r.user_id NOT IN (SELECT user_id FROM ex)),
      'avg_stars_30d', (SELECT round(avg(stars)::numeric, 2) FROM public.market_game_ratings r WHERE r.created_at > now() - interval '30 days'
                     AND r.user_id NOT IN (SELECT user_id FROM ex)),
      'top', (SELECT coalesce(jsonb_agg(jsonb_build_object('title', title, 'adds', adds, 'rating', avg_rating) ORDER BY adds DESC, title), '[]'::jsonb)
              FROM (SELECT m.title, m.avg_rating, count(l.*) AS adds FROM public.market_games m
                    JOIN public.user_market_library l ON l.market_game_id = m.id
                    WHERE l.created_at > now() - interval '30 days' AND l.user_id NOT IN (SELECT user_id FROM ex)
                    GROUP BY m.id ORDER BY count(l.*) DESC LIMIT 5) t)),
    'polls', (SELECT jsonb_build_object(
      'total', count(*),
      'ready', count(*) FILTER (WHERE pg.status = 'ready'),
      'open', count(*) FILTER (WHERE pg.status = 'poll_open'),
      'stopped', count(*) FILTER (WHERE pg.status = 'poll_stopped'),
      'abandoned', count(*) FILTER (WHERE pg.status IN ('poll_open','poll_stopped')
          AND coalesce(v.last_vote, pg.poll_opened_at, pg.created_at) < now() - interval '30 days'),
      'with_votes', count(v.game_id),
      'median_people', percentile_cont(0.5) WITHIN GROUP (ORDER BY v.people) FILTER (WHERE v.game_id IS NOT NULL),
      'avg_people', round(avg(v.people)::numeric, 1))
      FROM pg LEFT JOIN voters v ON v.game_id = pg.id),
    'devices', jsonb_build_object(
      'codes', (SELECT coalesce(jsonb_object_agg(device_type, c), '{}'::jsonb) FROM
        (SELECT device_type, count(*) AS c FROM public.device_connect_codes
         WHERE created_at > now() - interval '30 days' AND owner_id NOT IN (SELECT user_id FROM ex) GROUP BY 1) x),
      'links', (SELECT coalesce(jsonb_object_agg(device_type, c), '{}'::jsonb) FROM
        (SELECT t.device_type, count(*) AS c FROM public.control_device_link_tokens t JOIN public.games g ON g.id = t.game_id
         WHERE t.created_at > now() - interval '30 days' AND g.owner_id NOT IN (SELECT user_id FROM ex) GROUP BY 1) x)),
    'mails', jsonb_build_object(
      'by_kind', (SELECT coalesce(jsonb_object_agg(kind, v), '{}'::jsonb) FROM
        (SELECT kind, jsonb_build_object('sent', count(*) FILTER (WHERE status = 'sent'),
            'failed', count(*) FILTER (WHERE status = 'failed'),
            'queued', count(*) FILTER (WHERE status IN ('pending','sending'))) AS v FROM mq GROUP BY kind) x),
      'push', (SELECT jsonb_build_object('events', count(*), 'delivered', coalesce(sum(delivered), 0), 'failed', coalesce(sum(failed), 0))
               FROM public.push_outbox WHERE app = 'main' AND created_at > now() - interval '7 days')),
    'logos', jsonb_build_object(
      'types', (SELECT coalesce(jsonb_object_agg(type, c), '{}'::jsonb) FROM
        (SELECT type, count(*) AS c FROM public.user_logos WHERE NOT is_demo AND user_id NOT IN (SELECT user_id FROM ex) GROUP BY 1) x),
      'received', (SELECT count(*) FROM public.user_logos WHERE received_from_identity IS NOT NULL AND user_id NOT IN (SELECT user_id FROM ex)),
      'themes', (SELECT count(*) FROM public.user_display_themes WHERE owner_id NOT IN (SELECT user_id FROM ex)),
      'theme_owners', (SELECT count(DISTINCT owner_id) FROM public.user_display_themes WHERE owner_id NOT IN (SELECT user_id FROM ex))),
    'churn', (SELECT jsonb_build_object(
      'players', count(*),
      'active_30d', count(*) FILTER (WHERE last_seen > now() - interval '30 days'),
      'gone_30_90d', count(*) FILTER (WHERE last_seen <= now() - interval '30 days' AND last_seen > now() - interval '90 days'),
      'gone_90d', count(*) FILTER (WHERE last_seen <= now() - interval '90 days'),
      'played_recently_gone', count(*) FILTER (WHERE last_seen <= now() - interval '30 days' AND last_play > now() - interval '90 days'))
      FROM seen)
  );
$$;
REVOKE ALL ON FUNCTION public.get_admin_extra_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_extra_stats() TO service_role;

NOTIFY pgrst, 'reload schema';
