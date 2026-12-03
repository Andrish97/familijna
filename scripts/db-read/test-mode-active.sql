-- Gry w trybie testowym z żywą sesją Control (przed migracją 552: czy blokada
-- obcych urządzeń nie przerwie trwającej gry) i wszystkie żywe sesje.
SELECT
  (SELECT count(*) FROM public.control_runtime_sessions s
     JOIN public.game_state gs ON gs.game_id = s.game_id
   WHERE s.ended_at IS NULL AND s.expires_at > now()
     AND gs.detail #> '{settings,testMode}' = 'true'::jsonb) AS gry_testowe_teraz,
  (SELECT count(*) FROM public.control_runtime_sessions s
   WHERE s.ended_at IS NULL AND s.expires_at > now()) AS sesje_control_teraz
