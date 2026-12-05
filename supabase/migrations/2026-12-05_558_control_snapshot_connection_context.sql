-- Control 2: status urządzeń (control_devices_snapshot) z kontekstem
-- przeglądarki połączenia głównego i epoką slotu — informacja „otwarto
-- w innym miejscu” (decyzja właściciela 2026-12-05). Dotąd kontekst był tylko
-- w device_presence.meta, zapisywanym dopiero heartbeatem nowego połączenia,
-- więc tuż po podłączeniu status miał metadane poprzedniego sprzętu (e2e
-- #2643, #2644). Zmiana dodająca: nowe pola browser_context_id i epoch,
-- reszta bez zmian (stary front je pomija).
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.control_devices_snapshot(uuid)'::regprocedure);
  v_old text := '''meta'', coalesce(dp.meta,''{}''::jsonb)';
BEGIN
  IF position(v_old IN v_def) = 0 THEN
    RAISE EXCEPTION 'control_devices_snapshot: nie znaleziono miejsca zmiany';
  END IF;
  IF position('''browser_context_id'', c.browser_context_id' IN v_def) = 0 THEN
    v_def := replace(v_def, v_old,
      '''browser_context_id'', c.browser_context_id, ''epoch'', s.epoch, ' || v_old);
    EXECUTE v_def;
  END IF;
END $$;
