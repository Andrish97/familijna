-- Migracja 558: status urządzeń zwraca kontekst przeglądarki połączenia
-- głównego i epokę — przejęcie z innej przeglądarki zmienia oba.
-- Uruchomienie: lokalna baza wg docs/sql/local-db.md, potem psql -f ten plik.
\set ON_ERROR_STOP 1
\set g '55800000-0000-4000-8000-000000000001'
\set owner '55800000-0000-4000-8000-0000000000aa'
begin;
insert into auth.users(id,email) values (:'owner','o558@x.pl');
insert into public.games(id,owner_id,name) values (:'g',:'owner','G558');
select set_config('request.jwt.claim.sub',:'owner',true);
select public.control_runtime_session_touch_v2(:'g')->>'ok' = 'true' as session_ok \gset
select (public.control_runtime_device_link(:'g','display')->>'token') as tok \gset
create temp table r(k text primary key, v jsonb) on commit drop;
grant all on r to anon, authenticated;
set local role anon;
insert into r select 'a', public.control_device_instance_register(:'g','display',:'tok','55800000-0000-4000-8000-00000000000a','{"browser_context_id":"ctxAAAAAAAA","takeover":true}');
reset role;
insert into r select 's1', public.control_devices_snapshot(:'g');
set local role anon;
insert into r select 'b', public.control_device_instance_register(:'g','display',:'tok','55800000-0000-4000-8000-00000000000b','{"browser_context_id":"ctxBBBBBBBB","takeover":true}');
reset role;
insert into r select 's2', public.control_devices_snapshot(:'g');
do $$
declare s1 jsonb; s2 jsonb;
begin
  select v->'devices'->'display' into s1 from r where k='s1';
  select v->'devices'->'display' into s2 from r where k='s2';
  if s1->>'browser_context_id' <> 'ctxAAAAAAAA' or s2->>'browser_context_id' <> 'ctxBBBBBBBB' then
    raise exception 'kontekst połączenia głównego: % / %', s1, s2; end if;
  if (s2->>'epoch')::bigint <= (s1->>'epoch')::bigint then raise exception 'epoka po przejęciu: % / %', s1, s2; end if;
  if (s1->>'primary_online')::boolean is not true or (s2->>'primary_online')::boolean is not true then raise exception 'online: % / %', s1, s2; end if;
  raise notice 'OK 558';
end $$;
rollback;
