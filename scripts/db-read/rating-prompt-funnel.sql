-- Prośba o ocenę od wdrożenia 546 (27.11 wieczór): wybory według strony
-- i liczba kont, bez kont testowych i wykluczonych. Jeden wiersz na stronę
-- (page_nr: kolejność stron z RATING_PROMPT_PAGES, 0 = razem).
WITH ev AS (
  SELECT e.user_id, e.outcome, e.page, e.from_guest FROM public.app_rating_prompt_events e
  WHERE NOT e.test_account AND e.created_at >= '2026-11-27 20:40'
    AND (e.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.stats_exclusions_effective x WHERE x.user_id = e.user_id))
), p AS (
  SELECT * FROM (VALUES (0, NULL::text), (1, 'games'), (2, 'bases'), (3, 'logoEditor'), (4, 'account'), (5, 'marketplace'), (6, 'tasks')) v(nr, page)
)
SELECT p.nr AS page_nr,
       count(*) FILTER (WHERE ev.outcome = 'shown') AS pokazania,
       count(DISTINCT ev.user_id) FILTER (WHERE ev.outcome = 'shown') AS konta,
       count(DISTINCT ev.user_id) FILTER (WHERE ev.outcome = 'shown' AND ev.from_guest) AS konta_gosci,
       count(*) FILTER (WHERE ev.outcome = 'sent') AS wyslane,
       count(*) FILTER (WHERE ev.outcome = 'later') AS pozniej,
       count(*) FILTER (WHERE ev.outcome = 'closed') AS zamkniete,
       count(*) FILTER (WHERE ev.outcome = 'never') AS nie_pytaj,
       count(*) FILTER (WHERE ev.outcome = 'shown') - count(*) FILTER (WHERE ev.outcome <> 'shown') AS bez_wyboru
FROM p LEFT JOIN ev ON (p.page IS NULL OR ev.page = p.page)
GROUP BY p.nr ORDER BY p.nr
