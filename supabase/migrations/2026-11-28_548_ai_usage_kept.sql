-- 548: zużycie AI zostaje w statystykach po czyszczeniu konta testowego
-- (e2e_reset_identity → _delete_user_data czyści tabele z kluczem do konta)
-- i po usunięciu konta (decyzja właściciela 2026-11-28: „ma zostawać, ja
-- powinienem widzieć zużycie”).
--   asystent Familijnej: ai_usage zostaje licznikiem limitu (czyszczony z kontem),
--     a każdy przyrost trafia też do dziennika ai_usage_ledger (bez klucza do konta);
--   własne klucze (ai_own_usage) i łącznik (mcp_usage) służą tylko statystykom —
--     bez klucza obcego, więc nie znikają z kontem;
--   panel (admin_ai_limits_get) i diagnoza (agent_ai_usage_check) liczą z dziennika.
-- W dzienniku tylko UUID konta i liczby. Przechowywanie: 400 dni.

-- 1. Dziennik asystenta Familijnej -------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage_ledger (
  user_id uuid NOT NULL,
  day date NOT NULL,
  messages integer NOT NULL DEFAULT 0,
  steps integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS ai_usage_ledger_day_idx ON public.ai_usage_ledger (day);
ALTER TABLE public.ai_usage_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_usage_ledger FROM PUBLIC, anon, authenticated;

-- przyrost licznika limitu → dziennik (usunięcie wiersza limitu dziennika nie zmienia)
CREATE OR REPLACE FUNCTION public._ai_usage_to_ledger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare
  dm integer := NEW.messages - CASE WHEN TG_OP = 'UPDATE' THEN OLD.messages ELSE 0 END;
  ds integer := NEW.steps - CASE WHEN TG_OP = 'UPDATE' THEN OLD.steps ELSE 0 END;
begin
  if dm > 0 or ds > 0 then
    insert into public.ai_usage_ledger (user_id, day, messages, steps)
    values (NEW.user_id, NEW.day, greatest(dm, 0), greatest(ds, 0))
    on conflict (user_id, day) do update
      set messages = public.ai_usage_ledger.messages + excluded.messages,
          steps = public.ai_usage_ledger.steps + excluded.steps;
  end if;
  return NEW;
end;
$$;
REVOKE ALL ON FUNCTION public._ai_usage_to_ledger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ai_usage_to_ledger ON public.ai_usage;
CREATE TRIGGER ai_usage_to_ledger AFTER INSERT OR UPDATE OF messages, steps ON public.ai_usage
  FOR EACH ROW EXECUTE FUNCTION public._ai_usage_to_ledger();

-- to, co dziś jest w liczniku limitu (wcześniejsze wiersze kont testowych
-- usunęło już czyszczenie — tych nie da się odtworzyć)
INSERT INTO public.ai_usage_ledger (user_id, day, messages, steps)
SELECT user_id, day, messages, steps FROM public.ai_usage
ON CONFLICT (user_id, day) DO UPDATE
  SET messages = greatest(public.ai_usage_ledger.messages, excluded.messages),
      steps = greatest(public.ai_usage_ledger.steps, excluded.steps);

-- 2. Liczniki tylko do statystyk bez klucza do konta ---------------------------
ALTER TABLE public.ai_own_usage DROP CONSTRAINT IF EXISTS ai_own_usage_user_id_fkey;
ALTER TABLE public.mcp_usage DROP CONSTRAINT IF EXISTS mcp_usage_user_id_fkey;

-- 3. Podsumowanie dla jednej grupy kont (asystent z dziennika ai_usage_ledger) (p_excluded: testowe i wykluczone).
CREATE OR REPLACE FUNCTION public._admin_ai_totals(p_excluded boolean)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  u AS (SELECT * FROM public.ai_usage_ledger a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded),
  c AS (SELECT * FROM public.ai_chats a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded),
  bc AS (SELECT * FROM c WHERE provider = 'familijna'),
  oc AS (SELECT * FROM c WHERE provider <> 'familijna'),
  ou AS (SELECT * FROM public.ai_own_usage a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded),
  v AS (SELECT * FROM public.ai_key_vaults a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded),
  t AS (SELECT * FROM public.mcp_tokens a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded AND revoked_at IS NULL
          AND (kind = 'api_key' OR expires_at > now())),
  mu AS (SELECT * FROM public.mcp_usage a WHERE (a.user_id IN (SELECT user_id FROM ex)) = p_excluded
          AND day > public._ai_today() - 30)
  SELECT jsonb_build_object(
    -- asystent Familijnej (klucze z 544)
    'today_users', (SELECT count(*) FROM u WHERE day = public._ai_today()),
    'today_messages', (SELECT coalesce(sum(messages), 0) FROM u WHERE day = public._ai_today()),
    'today_steps', (SELECT coalesce(sum(steps), 0) FROM u WHERE day = public._ai_today()),
    'users_30d', (SELECT count(DISTINCT user_id) FROM u WHERE day > public._ai_today() - 30),
    'messages_30d', (SELECT coalesce(sum(messages), 0) FROM u WHERE day > public._ai_today() - 30),
    'chats', (SELECT count(*) FROM bc),
    'chat_users', (SELECT count(DISTINCT user_id) FROM bc),
    'chats_7d', (SELECT count(*) FROM bc WHERE updated_at > now() - interval '7 days'),
    'vaults', (SELECT count(*) FROM v),
    'mcp_apps', (SELECT count(*) FROM t WHERE kind = 'oauth'),
    'mcp_users', (SELECT count(DISTINCT user_id) FROM t WHERE kind = 'oauth'),
    'api_keys', (SELECT count(*) FROM t WHERE kind = 'api_key'),
    -- własne klucze
    'own', jsonb_build_object(
      'vaults', (SELECT count(*) FROM v),
      'today_messages', (SELECT coalesce(sum(messages), 0) FROM ou WHERE day = public._ai_today()),
      'today_users', (SELECT count(DISTINCT user_id) FROM ou WHERE day = public._ai_today()),
      'messages_30d', (SELECT coalesce(sum(messages), 0) FROM ou WHERE day > public._ai_today() - 30),
      'users_30d', (SELECT count(DISTINCT user_id) FROM ou WHERE day > public._ai_today() - 30),
      'chats', (SELECT count(*) FROM oc),
      'chat_users', (SELECT count(DISTINCT user_id) FROM oc),
      'chats_7d', (SELECT count(*) FROM oc WHERE updated_at > now() - interval '7 days'),
      'providers', coalesce((SELECT jsonb_agg(jsonb_build_object('provider', provider, 'messages_30d', m, 'users_30d', n) ORDER BY m DESC, provider)
         FROM (SELECT provider, sum(messages) AS m, count(DISTINCT user_id) AS n FROM ou
                WHERE day > public._ai_today() - 30 GROUP BY provider) x), '[]'::jsonb)),
    -- łącznik MCP i klucze API
    'mcp', jsonb_build_object(
      'today_calls', (SELECT coalesce(sum(calls), 0) FROM mu WHERE day = public._ai_today()),
      'today_users', (SELECT count(DISTINCT user_id) FROM mu WHERE day = public._ai_today()),
      'calls_30d', (SELECT coalesce(sum(calls), 0) FROM mu),
      'errors_30d', (SELECT coalesce(sum(errors), 0) FROM mu),
      'users_30d', (SELECT count(DISTINCT user_id) FROM mu),
      'connections', (SELECT count(*) FROM t WHERE kind = 'oauth'),
      'active_24h', (SELECT count(*) FROM t WHERE kind = 'oauth' AND last_used_at > now() - interval '24 hours'),
      'active_7d', (SELECT count(*) FROM t WHERE kind = 'oauth' AND last_used_at > now() - interval '7 days'),
      'api_keys', (SELECT count(*) FROM t WHERE kind = 'api_key'),
      'api_keys_used_7d', (SELECT count(*) FROM t WHERE kind = 'api_key' AND last_used_at > now() - interval '7 days'),
      'api_keys_never', (SELECT count(*) FROM t WHERE kind = 'api_key' AND last_used_at IS NULL),
      'apps', coalesce((SELECT jsonb_agg(jsonb_build_object('name', client_name, 'kind', kind, 'connections', k, 'users', n, 'last_used', lu, 'calls_30d', cl) ORDER BY cl DESC, k DESC, client_name)
         FROM (SELECT g.client_name, g.kind, count(*) FILTER (WHERE g.tok) AS k, count(DISTINCT g.user_id) AS n,
                      max(g.last_used_at) AS lu, coalesce(sum(g.calls), 0) AS cl
                 FROM (SELECT CASE WHEN kind = 'api_key' THEN 'API' ELSE client_name END AS client_name, kind, user_id, last_used_at, true AS tok, 0 AS calls FROM t
                       UNION ALL
                       SELECT client_name, kind, user_id, NULL, false, calls FROM mu) g
                GROUP BY g.client_name, g.kind) x), '[]'::jsonb),
      'tools', coalesce((SELECT jsonb_agg(jsonb_build_object('tool', tool, 'calls', cl, 'errors', er, 'users', n) ORDER BY cl DESC, tool)
         FROM (SELECT tool, sum(calls) AS cl, sum(errors) AS er, count(DISTINCT user_id) AS n FROM mu GROUP BY tool) x), '[]'::jsonb))
  )
$$;
REVOKE ALL ON FUNCTION public._admin_ai_totals(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._admin_ai_totals(boolean) TO service_role;

-- 4. Wynik dla panelu: ustawienia, zużycie dzienne (14 dni) i podsumowania.
CREATE OR REPLACE FUNCTION public.admin_ai_limits_get()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH ex AS (SELECT user_id FROM public.stats_exclusions_effective),
  days AS (SELECT (public._ai_today() - g)::date AS day FROM generate_series(0, 13) g),
  b AS (SELECT a.day, (a.user_id IN (SELECT user_id FROM ex)) AS x, count(*) AS users, sum(a.messages) AS messages, sum(a.steps) AS steps
          FROM public.ai_usage_ledger a WHERE a.day > public._ai_today() - 14 GROUP BY 1, 2),
  o AS (SELECT a.day, (a.user_id IN (SELECT user_id FROM ex)) AS x, count(DISTINCT a.user_id) AS users, sum(a.messages) AS messages
          FROM public.ai_own_usage a WHERE a.day > public._ai_today() - 14 GROUP BY 1, 2),
  m AS (SELECT a.day, (a.user_id IN (SELECT user_id FROM ex)) AS x, count(DISTINCT a.user_id) AS users, sum(a.calls) AS calls, sum(a.errors) AS errors
          FROM public.mcp_usage a WHERE a.day > public._ai_today() - 14 GROUP BY 1, 2),
  r14 AS (
    SELECT d.day,
      coalesce(b0.users, 0) AS users, coalesce(b0.messages, 0) AS messages, coalesce(b0.steps, 0) AS steps,
      coalesce(b1.users, 0) AS excluded_users, coalesce(b1.messages, 0) AS excluded_messages, coalesce(b1.steps, 0) AS excluded_steps,
      coalesce(o0.users, 0) AS own_users, coalesce(o0.messages, 0) AS own_messages,
      coalesce(o1.users, 0) AS excluded_own_users, coalesce(o1.messages, 0) AS excluded_own_messages,
      coalesce(m0.users, 0) AS mcp_users, coalesce(m0.calls, 0) AS mcp_calls, coalesce(m0.errors, 0) AS mcp_errors,
      coalesce(m1.users, 0) AS excluded_mcp_users, coalesce(m1.calls, 0) AS excluded_mcp_calls
    FROM days d
    LEFT JOIN b b0 ON b0.day = d.day AND NOT b0.x LEFT JOIN b b1 ON b1.day = d.day AND b1.x
    LEFT JOIN o o0 ON o0.day = d.day AND NOT o0.x LEFT JOIN o o1 ON o1.day = d.day AND o1.x
    LEFT JOIN m m0 ON m0.day = d.day AND NOT m0.x LEFT JOIN m m1 ON m1.day = d.day AND m1.x)
  SELECT jsonb_build_object(
    'limits', (SELECT to_jsonb(l) - 'id' FROM public.ai_limits l WHERE id = 1),
    'usage', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.day DESC) FROM r14 r
      WHERE r.users + r.excluded_users + r.own_messages + r.excluded_own_messages + r.mcp_calls + r.excluded_mcp_calls > 0), '[]'::jsonb),
    'totals', public._admin_ai_totals(false),
    'totals_excluded', public._admin_ai_totals(true)
  )
$$;
REVOKE ALL ON FUNCTION public.admin_ai_limits_get() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_ai_limits_get() TO service_role;


-- 5. Diagnoza (547) z dziennika
CREATE OR REPLACE FUNCTION public.agent_ai_usage_check()
RETURNS TABLE (day date, messages_all bigint, messages_regular bigint, messages_test bigint, messages_manual bigint,
               users_all bigint, users_regular bigint, users_test bigint, users_manual bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT a.day,
         sum(a.messages),
         coalesce(sum(a.messages) FILTER (WHERE e.user_id IS NULL), 0),
         coalesce(sum(a.messages) FILTER (WHERE e.reason <> 'manual'), 0),
         coalesce(sum(a.messages) FILTER (WHERE e.reason = 'manual'), 0),
         count(*),
         count(*) FILTER (WHERE e.user_id IS NULL),
         count(*) FILTER (WHERE e.reason <> 'manual'),
         count(*) FILTER (WHERE e.reason = 'manual')
    FROM public.ai_usage_ledger a
    LEFT JOIN public.stats_exclusions_effective e ON e.user_id = a.user_id
   WHERE a.day > public._ai_today() - 30
   GROUP BY a.day
   ORDER BY a.day DESC
$$;
REVOKE ALL ON FUNCTION public.agent_ai_usage_check() FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agent_reader') THEN
    GRANT EXECUTE ON FUNCTION public.agent_ai_usage_check() TO agent_reader;
  END IF;
END $$;

-- 6. Sprzątanie: licznik limitu 60 dni (jak w 538), statystyki 400 dni
CREATE OR REPLACE FUNCTION public.ai_usage_cleanup() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  DELETE FROM public.ai_usage_events WHERE at < clock_timestamp() - interval '1 day';
  DELETE FROM public.ai_usage WHERE day < public._ai_today() - 60;
  DELETE FROM public.ai_usage_ledger WHERE day < public._ai_today() - 400;
  DELETE FROM public.ai_own_usage WHERE day < public._ai_today() - 400;
  DELETE FROM public.mcp_usage WHERE day < public._ai_today() - 400;
$$;
REVOKE ALL ON FUNCTION public.ai_usage_cleanup() FROM PUBLIC, anon, authenticated;
