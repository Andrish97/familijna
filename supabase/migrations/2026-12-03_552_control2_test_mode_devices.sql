-- Control 2: w trybie testowym urządzenia działają tylko w ramkach panelu
-- Control (decyzja właściciela 2026-12-03: „w trybie testowym urządzenie nie
-- powinno w ogóle być wtedy podłączane”). Eksport 3.12: telefon z linkiem
-- przycisku podłączył się do gry w trybie testowym i na zmianę z ramką
-- w Control przejmował przycisk.
--
-- Rejestracja urządzenia (control_device_instance_register) w grze, której
-- stan ma detail.settings.testMode = true, wymaga p_meta.test_frame = true
-- (ramka trybu testowego, web/shared/js/core/device-lease.js); inaczej
-- wyjątek 'test_mode' — urządzenie pokazuje komunikat i ponawia co 10 s,
-- więc po wyłączeniu trybu testowego podłącza się samo.
-- Tylko rejestracja: urządzenie podłączone przed włączeniem trybu testowego
-- wypierają ramki (przejęcie przy pierwszej rejestracji, migracja 472),
-- a jego „Używaj tutaj” to nowa rejestracja — odmowa. Heartbeat bez zmian.
-- Front z p_meta.test_frame wdrożony przed tą migracją.

CREATE OR REPLACE FUNCTION public._control_device_test_mode_guard(p_game_id uuid, p_meta jsonb)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF coalesce(p_meta->'test_frame' = 'true'::jsonb, false) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.game_state
             WHERE game_id = p_game_id
               AND detail #> '{settings,testMode}' = 'true'::jsonb) THEN
    RAISE EXCEPTION 'test_mode';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public._control_device_test_mode_guard(uuid, jsonb) FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_def text := pg_get_functiondef('public.control_device_instance_register(uuid,text,text,uuid,jsonb)'::regprocedure);
  v_marker text := '  v_session_id := public._control_device_session_for_key(p_game_id,p_device_type,p_key);';
BEGIN
  IF position(v_marker IN v_def) = 0 THEN
    RAISE EXCEPTION 'control_device_instance_register: nie znaleziono miejsca zmiany';
  END IF;
  IF position('_control_device_test_mode_guard' IN v_def) = 0 THEN
    v_def := replace(v_def, v_marker,
      '  PERFORM public._control_device_test_mode_guard(p_game_id,p_meta);' || chr(10) || v_marker);
    EXECUTE v_def;
  END IF;
END $$;
