-- Migracja 552: w trybie testowym urządzenie spoza ramki Control nie może się
-- zarejestrować ('test_mode'); ramka (p_meta.test_frame) może; po wyłączeniu
-- trybu testowego zwykłe urządzenie znów się rejestruje.
-- Uruchomienie: lokalna baza wg docs/sql/local-db.md (schema.sql + migracje),
-- potem: psql ... -d fam -f tests/sql/control2-test-mode-devices-552.sql
\set ON_ERROR_STOP 1
\set g '55200000-0000-4000-8000-000000000001'
\set owner '55200000-0000-4000-8000-0000000000aa'
begin;
insert into auth.users(id,email) values (:'owner','o552@x.pl');
insert into public.games(id,owner_id,name) values (:'g',:'owner','G552');
select set_config('request.jwt.claim.sub',:'owner',true);
select public.control_runtime_session_touch_v2(:'g')->>'ok' = 'true' as session_ok \gset
select (public.control_runtime_device_link(:'g','buzzer')->>'token') as tok \gset
insert into public.game_state(game_id, detail) values (:'g', '{"settings":{"testMode":true}}')
  on conflict (game_id) do update set detail = jsonb_set(public.game_state.detail, '{settings}', '{"testMode":true}');
select set_config('fam.tok', :'tok', true);
create temp table r(k text primary key, v jsonb) on commit drop;
grant all on r to anon, authenticated;
set local role anon;
-- Telefon (bez znacznika ramki) w trybie testowym — odmowa.
do $$ begin
  perform public.control_device_instance_register('55200000-0000-4000-8000-000000000001','buzzer',
    current_setting('fam.tok'),'55200000-0000-4000-8000-00000000000a','{"takeover":true}');
  raise exception 'telefon w trybie testowym nie powinien się zarejestrować';
exception when others then
  if sqlerrm <> 'test_mode' then raise; end if;
end $$;
-- Ramka trybu testowego w Control — przyjęta.
insert into r select 'frame', public.control_device_instance_register(:'g','buzzer',:'tok','55200000-0000-4000-8000-00000000000b','{"takeover":true,"test_frame":true}');
reset role;
-- Tryb testowy wyłączony — telefon znów może się podłączyć.
update public.game_state set detail = jsonb_set(detail, '{settings,testMode}', 'false') where game_id = :'g';
set local role anon;
insert into r select 'phone', public.control_device_instance_register(:'g','buzzer',:'tok','55200000-0000-4000-8000-00000000000c','{"takeover":true}');
reset role;
do $$
declare f jsonb; p jsonb;
begin
  select v into f from r where k='frame'; select v into p from r where k='phone';
  if f->>'state'<>'primary' then raise exception 'ramka w trybie testowym powinna być główna: %', f; end if;
  if p->>'state'<>'primary' then raise exception 'telefon po wyłączeniu trybu testowego powinien przejąć: %', p; end if;
  raise notice 'OK 552';
end $$;
rollback;
