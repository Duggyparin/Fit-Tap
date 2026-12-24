begin;

-- ---------- Test data (all undone at the end) ----------
create schema fittap_test;
create table fittap_test.results (
  name   text,
  passed boolean,
  detail text,
  at     timestamptz default clock_timestamp()
);
create table fittap_test.vars (k text primary key, v text);
grant usage on schema fittap_test to authenticated, anon, service_role;
grant all on all tables in schema fittap_test to authenticated, anon, service_role;

insert into auth.users (id, email, aud, role) values
  ('b0000000-0000-4000-8000-000000000001', 'fittap-test-owner-a@example.com', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-000000000002', 'fittap-test-staff-a@example.com', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-000000000003', 'fittap-test-owner-b@example.com', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-000000000004', 'fittap-test-owner-c@example.com', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-000000000005', 'fittap-test-admin@example.com',   'authenticated', 'authenticated');

insert into public.gym (gym_id, gym_name, slug, status, next_member_number) values
  ('a0000000-0000-4000-8000-000000000001', 'Test Gym A', 'fittap-test-a', 'active', 4),
  ('a0000000-0000-4000-8000-000000000002', 'Test Gym B', 'fittap-test-b', 'active', 2),
  ('a0000000-0000-4000-8000-000000000003', 'Test Gym C', 'fittap-test-c', 'suspended', 1);

insert into public.app_user (user_id, gym_id, role, display_name, email) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'owner', 'Owner A', 'fittap-test-owner-a@example.com'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'staff', 'Staff A', 'fittap-test-staff-a@example.com'),
  ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 'owner', 'Owner B', 'fittap-test-owner-b@example.com'),
  ('b0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000003', 'owner', 'Owner C', 'fittap-test-owner-c@example.com'),
  ('b0000000-0000-4000-8000-000000000005', null, 'platform_admin', 'Admin', 'fittap-test-admin@example.com');

insert into public.plan (plan_id, gym_id, plan_name, duration_days, price_centavos) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Monthly', 30, 100000),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Daily', 1, 10000),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 'Monthly', 30, 90000);

insert into public.member (member_id, gym_id, member_number, full_name, phone, photo_url, consent_at, consent_version) values
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 1, 'Alma Test',  '0917 000 0001', 'a0000000-0000-4000-8000-000000000001/1.jpg', now(), 'test'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 2, 'Ben Test',   '0917 000 0002', 'a0000000-0000-4000-8000-000000000001/2.jpg', now(), 'test'),
  ('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 3, 'Cora Test',  '0917 000 0003', 'a0000000-0000-4000-8000-000000000001/3.jpg', now(), 'test'),
  ('d0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', 1, 'Dino Other', '0917 000 0004', 'a0000000-0000-4000-8000-000000000002/1.jpg', now(), 'test');

-- Alma: active, 19 days left. Ben: frozen since yesterday. Cora: ended a month ago.
insert into public.membership (membership_id, gym_id, member_id, plan_id, start_date, end_date, status, frozen_on) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', public.manila_today() - 10, public.manila_today() + 19, 'active', null),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', public.manila_today() - 5,  public.manila_today() + 20, 'frozen', public.manila_today() - 1),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', public.manila_today() - 60, public.manila_today() - 31, 'active', null),
  ('e0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', public.manila_today(), public.manila_today() + 29, 'active', null);

insert into public.payment (gym_id, membership_id, amount_centavos, method, paid_at) values
  ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 100000, 'cash', now()),
  ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 100000, 'cash', now() - interval '60 days'),
  ('a0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000004', 90000, 'cash', now());

insert into public.scanner (scanner_id, gym_id, scanner_name, token_hash, hardware_status, is_default) values
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Test door',
   encode(extensions.digest('test-token-gym-a', 'sha256'), 'hex'), 'at_gym', true);

insert into public.nfc_card (gym_id, member_id, card_uid, card_number, status) values
  ('a0000000-0000-4000-8000-000000000001', null, '04FA17AB0000A1', 'T-0001', 'stock'),
  ('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', '04FA17AB0000B2', 'T-0002', 'active'),
  ('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '04CCCCCCCCCCCC', 'T-0003', 'active');

insert into fittap_test.vars values
  ('hash_a', encode(extensions.digest('test-token-gym-a', 'sha256'), 'hex')),
  ('hash_wrong', encode(extensions.digest('wrong-token', 'sha256'), 'hex'));

-- ---------- Hash format (same vectors as supabase/functions/checkin/hash_test.ts) ----------
insert into fittap_test.results (name, passed, detail)
select 'Database hash of "abc" matches the check-in function',
       encode(extensions.digest('abc', 'sha256'), 'hex')
         = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', null;
insert into fittap_test.results (name, passed, detail)
select 'Database hash of a 48-character token matches the check-in function',
       encode(extensions.digest('0123456789abcdef0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
         = '34c26e154bab5ff544f29f8747a691d0fedd3b8a51655f27d0f585b1b2753970', null;

-- ---------- Owner A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

insert into fittap_test.results (name, passed, detail)
select 'Owner A cannot see gym B members', count(*) = 0, count(*) || ' visible'
from public.member where gym_id = 'a0000000-0000-4000-8000-000000000002';
insert into fittap_test.results (name, passed, detail)
select 'Owner A sees their own members', count(*) = 3, count(*) || ' visible' from public.member;
insert into fittap_test.results (name, passed, detail)
select 'Owner A sees all their payments, old ones too', count(*) = 2, count(*) || ' visible' from public.payment;

do $$
begin
  insert into public.walk_in (gym_id, amount_centavos, method)
  values ('a0000000-0000-4000-8000-000000000001', 10000, 'cash');
  insert into fittap_test.results values ('The browser cannot write tables directly', false, 'the insert was accepted');
exception when others then
  insert into fittap_test.results values ('The browser cannot write tables directly', sqlstate = '42501', sqlerrm);
end $$;

do $$
declare
  v_member uuid;
  v_ms     public.membership;
begin
  v_member := public.register_member('Daily Tester', '0917 000 0009', null,
    'a0000000-0000-4000-8000-000000000001/daily.jpg', 'test',
    'c0000000-0000-4000-8000-000000000002', 'cash', null);
  select * into v_ms from public.membership where member_id = v_member;
  insert into fittap_test.results values ('A Daily pass ends the day it starts (end_date inclusive)',
    v_ms.end_date = v_ms.start_date, v_ms.start_date || ' to ' || v_ms.end_date);
end $$;

-- ---------- Staff A ----------
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

insert into fittap_test.results (name, passed, detail)
select 'Staff cannot see payments from before today', count(*) = 0, count(*) || ' old payments visible'
from public.payment where not public.is_today_manila(paid_at);
insert into fittap_test.results (name, passed, detail)
select 'Staff can see today''s payments', count(*) >= 1, count(*) || ' visible' from public.payment;

do $$
declare
  v_pay public.payment;
begin
  v_pay := public.member_latest_payment('d0000000-0000-4000-8000-000000000003');
  insert into fittap_test.results values ('Staff can see a member''s latest payment through the function',
    v_pay.payment_id is not null, coalesce(v_pay.paid_at::text, 'none'));
end $$;

do $$
begin
  perform public.anonymize_member('d0000000-0000-4000-8000-000000000003');
  insert into fittap_test.results values ('Staff cannot anonymize (owner only)', false, 'it was allowed');
exception when others then
  insert into fittap_test.results values ('Staff cannot anonymize (owner only)', sqlerrm = 'not_allowed', sqlerrm);
end $$;

-- ---------- Owner C (suspended gym) ----------
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);

insert into fittap_test.results (name, passed, detail)
select 'A suspended gym can still read', count(*) = 1, count(*) || ' gym rows' from public.gym;

do $$
begin
  perform public.record_walk_in(null, 10000, 'cash', null);
  insert into fittap_test.results values ('A suspended gym cannot write', false, 'the walk-in was saved');
exception when others then
  insert into fittap_test.results values ('A suspended gym cannot write', sqlerrm = 'gym_suspended', sqlerrm);
end $$;

-- ---------- Platform admin ----------
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);

insert into fittap_test.results (name, passed, detail)
select 'The admin can read every gym', count(*) >= 3, count(*) || ' gyms' from public.gym;

do $$
begin
  perform public.record_walk_in(null, 10000, 'cash', null);
  insert into fittap_test.results values ('The admin cannot write gym data ("View as gym" is read-only)', false, 'the walk-in was saved');
exception when others then
  insert into fittap_test.results values ('The admin cannot write gym data ("View as gym" is read-only)', sqlerrm = 'not_allowed', sqlerrm);
end $$;

do $$
begin
  perform s.token_hash from public.scanner s limit 1;
  insert into fittap_test.results values ('Scanner token hashes cannot be read from the browser', false, 'token_hash was readable');
exception when others then
  insert into fittap_test.results values ('Scanner token hashes cannot be read from the browser', sqlstate = '42501', sqlerrm);
end $$;

do $$
declare
  v_reply jsonb;
begin
  v_reply := public.admin_register_scanner('a0000000-0000-4000-8000-000000000001', 'Second box');
  insert into fittap_test.vars values ('token', v_reply ->> 'token'), ('scanner', v_reply ->> 'scanner_id');
  insert into fittap_test.results values ('The admin registers a scanner and gets a 48-character token',
    length(v_reply ->> 'token') = 48, null);
end $$;

-- ---------- The website cannot call the scanner functions ----------
do $$
begin
  perform public.scanner_tap('x', '04FA17AB0000A1');
  insert into fittap_test.results values ('A signed-in user cannot call scanner_tap', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('A signed-in user cannot call scanner_tap', sqlstate = '42501', sqlerrm);
end $$;

do $$
begin
  perform public.scanner_heartbeat('x', '1.4.0');
  insert into fittap_test.results values ('A signed-in user cannot call scanner_heartbeat', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('A signed-in user cannot call scanner_heartbeat', sqlstate = '42501', sqlerrm);
end $$;

reset role;
set local role anon;

do $$
begin
  perform public.scanner_tap('x', '04FA17AB0000A1');
  insert into fittap_test.results values ('A logged-out visitor cannot call scanner_tap', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('A logged-out visitor cannot call scanner_tap', sqlstate = '42501', sqlerrm);
end $$;

do $$
begin
  perform 1 from public.member limit 1;
  insert into fittap_test.results values ('A logged-out visitor cannot read members', false, 'it was readable');
exception when others then
  insert into fittap_test.results values ('A logged-out visitor cannot read members', sqlstate = '42501', sqlerrm);
end $$;

-- ---------- The token from admin_register_scanner is stored as its hash ----------
reset role;
insert into fittap_test.vars
select 'token_hash', encode(extensions.digest(v, 'sha256'), 'hex') from fittap_test.vars where k = 'token';

insert into fittap_test.results (name, passed, detail)
select 'The stored hash is SHA-256 of the token, lowercase hex',
       s.token_hash = (select v from fittap_test.vars where k = 'token_hash'), null
from public.scanner s where s.scanner_id = (select v::uuid from fittap_test.vars where k = 'scanner');

-- ---------- Scanner taps (what the check-in function does) ----------
set local role service_role;

do $$
declare
  v_hash  text := (select v from fittap_test.vars where k = 'hash_a');
  v_reply jsonb;
begin
  v_reply := public.scanner_tap(v_hash, '04FA17AB0000A1');
  insert into fittap_test.results values ('A stock card tap returns unknown (#11)',
    v_reply ->> 'mode' = 'checkin' and v_reply ->> 'reason' = 'unknown', v_reply::text);

  v_reply := public.scanner_tap(v_hash, '04CCCCCCCCCCCC');
  insert into fittap_test.results values ('An active member is allowed, with days left to the last day',
    (v_reply ->> 'allowed')::boolean and (v_reply ->> 'days_left')::int = 19, v_reply::text);

  v_reply := public.scanner_tap(v_hash, '04FA17AB0000B2');
  insert into fittap_test.results values ('A frozen membership is denied with reason frozen (#15)',
    v_reply ->> 'reason' = 'frozen', v_reply::text);

  v_reply := public.scanner_tap((select v from fittap_test.vars where k = 'hash_wrong'), '04CCCCCCCCCCCC');
  insert into fittap_test.results values ('A wrong token is refused',
    v_reply ->> 'error' = 'unauthorized', v_reply::text);

  v_reply := public.scanner_heartbeat((select v from fittap_test.vars where k = 'token_hash'), '1.4.0');
  insert into fittap_test.results values ('A token from admin_register_scanner is accepted',
    (v_reply ->> 'ok')::boolean and not (v_reply ->> 'pending_link')::boolean, v_reply::text);
end $$;

-- ---------- Link mode: results are saved for the website ----------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  v_request public.link_request;
begin
  v_request := public.start_link_request('d0000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001');
  insert into fittap_test.vars values ('request', v_request.request_id::text);
end $$;

reset role;
set local role service_role;

do $$
declare
  v_hash  text := (select v from fittap_test.vars where k = 'hash_a');
  v_reply jsonb;
begin
  v_reply := public.scanner_heartbeat(v_hash, '1.4.0');
  insert into fittap_test.results values ('The heartbeat says a link request is waiting (#28, #12)',
    (v_reply ->> 'pending_link')::boolean, v_reply::text);

  v_reply := public.scanner_tap(v_hash, '04CCCCCCCCCCCC');  -- Alma's card, for Cora
  insert into fittap_test.results values ('Link mode refuses another member''s card',
    v_reply ->> 'mode' = 'link' and v_reply ->> 'reason' = 'already_linked', v_reply::text);
end $$;

reset role;
insert into fittap_test.results (name, passed, detail)
select 'The link result is saved on the request, which stays open',
       l.result = 'already_linked' and l.status = 'pending', l.status || ' / ' || coalesce(l.result, 'no result')
from public.link_request l where l.request_id = (select v::uuid from fittap_test.vars where k = 'request');

-- ---------- Scanner Wi-Fi networks (#35, migration 20261214000000) ----------
reset role;
insert into public.scanner (scanner_id, gym_id, scanner_name, token_hash, hardware_status, is_default) values
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Gym B door',
   encode(extensions.digest('test-token-gym-b', 'sha256'), 'hex'), 'at_gym', true);
insert into fittap_test.vars values
  ('hash_b', encode(extensions.digest('test-token-gym-b', 'sha256'), 'hex')),
  ('vault_before', (select count(*)::text from vault.secrets where description = 'FitTap Wi-Fi password'));

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  v_version integer;
begin
  v_version := public.owner_save_wifi_networks(
    '[{"ssid":"Test Gym WiFi","password":"gympass123"},{"ssid":"Juan’s iPhone","password":"hotspot99"}]');
  insert into fittap_test.results values ('Wi-Fi: the owner saves 2 networks (version 1)', v_version = 1, v_version::text);
end $$;

insert into fittap_test.vars
select 'net_' || position, network_id::text from public.gym_wifi_network;

insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: the owner reads the names in order, never a password',
       string_agg(ssid, ' > ' order by position) = 'Test Gym WiFi > Juan’s iPhone' and bool_and(has_password),
       string_agg(ssid, ' > ' order by position)
from public.gym_wifi_network;

do $$
begin
  perform 1 from public.gym_wifi_secret limit 1;
  insert into fittap_test.results values ('Wi-Fi: the browser cannot read which secret holds a password', false, 'it was readable');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: the browser cannot read which secret holds a password', sqlstate = '42501', sqlerrm);
end $$;

do $$
begin
  perform 1 from vault.decrypted_secrets limit 1;
  insert into fittap_test.results values ('Wi-Fi: the browser cannot read Vault', false, 'it was readable');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: the browser cannot read Vault', sqlstate = '42501', sqlerrm);
end $$;

do $$
begin
  perform public.owner_save_wifi_networks('[{"ssid":"Short","password":"1234"}]');
  insert into fittap_test.results values ('Wi-Fi: a password under 8 characters is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: a password under 8 characters is refused', sqlerrm = 'bad_wifi_password', sqlerrm);
end $$;

do $$
begin
  perform public.owner_save_wifi_networks(
    '[{"ssid":"A","password":""},{"ssid":"B","password":""},{"ssid":"C","password":""},{"ssid":"D","password":""}]');
  insert into fittap_test.results values ('Wi-Fi: more than 3 networks are refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: more than 3 networks are refused', sqlerrm = 'too_many_networks', sqlerrm);
end $$;

do $$
begin
  perform public.owner_save_wifi_networks('[{"ssid":"New one","password":null}]');
  insert into fittap_test.results values ('Wi-Fi: a new network needs a password (or "" for open)', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: a new network needs a password (or "" for open)', sqlerrm = 'password_required', sqlerrm);
end $$;

-- Reorder: the hotspot first, both passwords kept (password null).
do $$
declare
  v_version integer;
begin
  v_version := public.owner_save_wifi_networks(jsonb_build_array(
    jsonb_build_object('network_id', (select v from fittap_test.vars where k = 'net_2'), 'password', null, 'ssid', 'Juan’s iPhone'),
    jsonb_build_object('network_id', (select v from fittap_test.vars where k = 'net_1'), 'password', null, 'ssid', 'Test Gym WiFi')));
  insert into fittap_test.results values ('Wi-Fi: reordering keeps the passwords (version 2)', v_version = 2, v_version::text);
end $$;

-- Staff A cannot change networks.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.owner_save_wifi_networks('[]');
  insert into fittap_test.results values ('Wi-Fi: staff cannot change the networks (owner only)', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: staff cannot change the networks (owner only)', sqlerrm = 'not_allowed', sqlerrm);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: staff can see the network names', count(*) = 2, count(*) || ' visible' from public.gym_wifi_network;

-- Exactly the scanner columns the website loads (src/lib/live.ts SCANNER_COLUMNS
-- + SCANNER_WIFI_COLUMNS). A new column without a grant breaks the login.
do $$
begin
  perform scanner_id, gym_id, scanner_name, firmware_version, last_seen_at, status, hardware_status,
          is_default, created_at, wifi_version_applied, wifi_ssid, wifi_rssi, local_ssid,
          forget_local, heap_min, uptime_s
  from public.scanner limit 1;
  insert into fittap_test.results values ('The website can read every scanner column it loads', true, null);
exception when others then
  insert into fittap_test.results values ('The website can read every scanner column it loads', false, sqlerrm);
end $$;

-- Owner B sees nothing of gym A.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: owner B cannot see gym A''s networks', count(*) = 0, count(*) || ' visible' from public.gym_wifi_network;

do $$
begin
  perform public.scanner_wifi_config('x');
  insert into fittap_test.results values ('Wi-Fi: a signed-in user cannot call scanner_wifi_config', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Wi-Fi: a signed-in user cannot call scanner_wifi_config', sqlstate = '42501', sqlerrm);
end $$;

-- The scanners (what the check-in Edge Function does).
reset role;
set local role service_role;
do $$
declare
  v_reply jsonb;
begin
  v_reply := public.scanner_wifi_config((select v from fittap_test.vars where k = 'hash_a'));
  insert into fittap_test.results values ('Wi-Fi: gym A''s scanner gets its list in order, with passwords',
    v_reply ->> 'version' = '2'
      and v_reply -> 'networks' -> 0 ->> 'ssid' = 'Juan’s iPhone'
      and v_reply -> 'networks' -> 0 ->> 'password' = 'hotspot99'
      and v_reply -> 'networks' -> 1 ->> 'password' = 'gympass123',
    (v_reply -> 'networks' -> 0 ->> 'ssid') || ' / version ' || (v_reply ->> 'version'));

  v_reply := public.scanner_wifi_config((select v from fittap_test.vars where k = 'hash_b'));
  insert into fittap_test.results values ('Wi-Fi: gym B''s scanner never gets gym A''s networks',
    jsonb_array_length(v_reply -> 'networks') = 0, v_reply::text);

  v_reply := public.scanner_wifi_config((select v from fittap_test.vars where k = 'hash_wrong'));
  insert into fittap_test.results values ('Wi-Fi: a wrong token gets no networks',
    v_reply ->> 'error' = 'unauthorized', v_reply::text);

  v_reply := public.scanner_heartbeat((select v from fittap_test.vars where k = 'hash_a'), '1.5.0',
    '{"wifi_version":2,"wifi_ssid":"Juan’s iPhone","wifi_rssi":-61,"local_ssid":"Setup Net","heap_min":151000,"uptime":3600}');
  insert into fittap_test.results values ('Wi-Fi: the heartbeat reply carries the list version',
    (v_reply ->> 'wifi_version')::int = 2 and not (v_reply ->> 'forget_local')::boolean, v_reply::text);

  v_reply := public.scanner_heartbeat((select v from fittap_test.vars where k = 'hash_b'), '1.4.0');
  insert into fittap_test.results values ('Wi-Fi: a 1.4.0 heartbeat (no status) still works',
    (v_reply ->> 'ok')::boolean, v_reply::text);
end $$;

reset role;
insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: the scanner''s status is saved (network, signal, local network, memory)',
       s.wifi_ssid = 'Juan’s iPhone' and s.wifi_rssi = -61 and s.local_ssid = 'Setup Net'
         and s.heap_min = 151000 and s.wifi_version_applied = 2,
       coalesce(s.wifi_ssid, '-') || ' ' || coalesce(s.local_ssid, '-')
from public.scanner s where s.scanner_id = 'f0000000-0000-4000-8000-000000000001';

-- "Forget" the local network: owner asks, the heartbeat tells the scanner, the scanner confirms.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.owner_forget_local_network('f0000000-0000-4000-8000-000000000001');
reset role;
set local role service_role;
do $$
declare
  v_reply jsonb;
begin
  v_reply := public.scanner_heartbeat((select v from fittap_test.vars where k = 'hash_a'), '1.5.0', '{"local_ssid":"Setup Net"}');
  insert into fittap_test.results values ('Wi-Fi: "Forget" reaches the scanner in the heartbeat',
    (v_reply ->> 'forget_local')::boolean, v_reply::text);
  v_reply := public.scanner_heartbeat((select v from fittap_test.vars where k = 'hash_a'), '1.5.0', '{"local_ssid":""}');
  insert into fittap_test.results values ('Wi-Fi: once the scanner forgot it, the request is cleared',
    not (v_reply ->> 'forget_local')::boolean, v_reply::text);
end $$;

-- Removing a network deletes its password from Vault.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.owner_save_wifi_networks(jsonb_build_array(
  jsonb_build_object('network_id', (select v from fittap_test.vars where k = 'net_1'), 'password', null, 'ssid', 'Test Gym WiFi')));
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: removing a network deletes its password from Vault',
       count(*) = (select v::int + 1 from fittap_test.vars where k = 'vault_before'),
       count(*) || ' FitTap Wi-Fi secrets'
from vault.secrets where description = 'FitTap Wi-Fi password';

insert into fittap_test.results (name, passed, detail)
select 'Wi-Fi: the activity log has the changes, never a password',
       count(*) >= 3 and bool_and(detail not like '%gympass123%' and detail not like '%hotspot99%'),
       count(*) || ' entries'
from public.gym_audit_log
where gym_id = 'a0000000-0000-4000-8000-000000000001' and action in ('wifi_networks_changed', 'wifi_local_forgotten');

-- ---------- Support tickets (#38, migration 20261214020000) ----------
reset role;
update public.scanner set firmware_version = '1.5.0', last_seen_at = now()
where scanner_id = 'f0000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  v_id uuid;
  v_t  public.support_ticket;
begin
  v_id := public.create_ticket('scanner_not_working', 'critical', 'Test door shows Reader not found', 'Since 9 AM',
    'f0000000-0000-4000-8000-000000000001', array['a0000000-0000-4000-8000-000000000001/photo1.jpg']);
  insert into fittap_test.vars values ('ticket_a', v_id::text);
  select * into v_t from public.support_ticket where ticket_id = v_id;
  insert into fittap_test.results values ('Tickets: the owner opens a ticket with the scanner snapshot (server-made)',
    v_t.ticket_number = 1 and v_t.scanner_snapshot ->> 'scanner_name' = 'Test door' and (v_t.scanner_snapshot ->> 'online')::boolean,
    coalesce(v_t.scanner_snapshot::text, 'no snapshot'));
end $$;

do $$
begin
  perform public.create_ticket('website', 'medium', 'Bad path', '', null, array['a0000000-0000-4000-8000-000000000002/x.jpg']);
  insert into fittap_test.results values ('Tickets: photos must be in the gym''s own folder', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Tickets: photos must be in the gym''s own folder', sqlerrm = 'bad_path', sqlerrm);
end $$;

-- Staff A: may open and comment, may not close.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  v_id uuid;
begin
  v_id := public.create_ticket('card_linking', 'high', 'Card will not link', '', null, '{}');
  insert into fittap_test.results values ('Tickets: staff can open a ticket', v_id is not null, null);
  perform public.comment_ticket(v_id, 'More details', '{}');
  insert into fittap_test.results values ('Tickets: staff can comment', true, null);
  begin
    perform public.owner_close_ticket(v_id);
    insert into fittap_test.results values ('Tickets: staff cannot close a ticket', false, 'closed');
  exception when others then
    insert into fittap_test.results values ('Tickets: staff cannot close a ticket', sqlerrm = 'not_allowed', sqlerrm);
  end;
end $$;

-- Rate limit: at most 5 gym tickets an hour (2 so far).
do $$
declare
  i integer;
begin
  for i in 1..3 loop
    perform public.create_ticket('other', 'low', 'Question ' || i, '', null, '{}');
  end loop;
  perform public.create_ticket('other', 'low', 'One too many', '', null, '{}');
  insert into fittap_test.results values ('Tickets: a 6th ticket within the hour is refused', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Tickets: a 6th ticket within the hour is refused', sqlerrm = 'too_many_tickets', sqlerrm);
end $$;

-- Owner B sees nothing of gym A and cannot comment on it.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Tickets: owner B cannot see gym A''s tickets or their history',
       (select count(*) from public.support_ticket) = 0 and (select count(*) from public.ticket_event) = 0, null;
do $$
begin
  perform public.comment_ticket((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'hi', '{}');
  insert into fittap_test.results values ('Tickets: owner B cannot comment on gym A''s ticket', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Tickets: owner B cannot comment on gym A''s ticket', sqlerrm = 'ticket_not_found', sqlerrm);
end $$;

-- Suspended gym C can still open a ticket (billing questions).
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
do $$
begin
  perform public.create_ticket('billing', 'low', 'Why am I suspended?', '', null, '{}');
  insert into fittap_test.results values ('Tickets: a suspended gym can still open a ticket', true, null);
exception when others then
  insert into fittap_test.results values ('Tickets: a suspended gym can still open a ticket', false, sqlerrm);
end $$;

-- Admin: waiting for owner -> owner answers -> open again; resolve; owner closes; admin reopens.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_set_ticket_status((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'waiting_owner', 'Send a photo please');
select public.admin_comment_ticket((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'Is the reader light on?', '{}');
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.comment_ticket((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'Yes, red light', '{}');
insert into fittap_test.results (name, passed, detail)
select 'Tickets: answering a "waiting for owner" ticket opens it again', status = 'open', status
from public.support_ticket where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');
insert into fittap_test.results (name, passed, detail)
select 'Tickets: the admin''s reply reaches the gym''s bell',
       count(*) >= 1, count(*) || ' notifications'
from public.notification where kind = 'ticket';   -- only the owner's own rows are visible here
select public.owner_close_ticket((select v::uuid from fittap_test.vars where k = 'ticket_a'));
do $$
begin
  perform public.comment_ticket((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'again', '{}');
  insert into fittap_test.results values ('Tickets: a closed ticket takes no comments', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Tickets: a closed ticket takes no comments', sqlerrm = 'ticket_closed', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_set_ticket_status((select v::uuid from fittap_test.vars where k = 'ticket_a'), 'open', 'Reopened');
insert into fittap_test.results (name, passed, detail)
select 'Tickets: the admin can reopen a closed ticket', status = 'open' and closed_at is null, status
from public.support_ticket where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');
insert into fittap_test.results (name, passed, detail)
select 'Tickets: every change is in the timeline', count(*) >= 7, count(*) || ' events'
from public.ticket_event where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');

-- Automatic tickets (as pg_cron runs them), auto-close and retention.
reset role;
update public.scanner set last_seen_at = now() - interval '40 minutes'
where scanner_id = 'f0000000-0000-4000-8000-000000000001';
select public.support_ticket_jobs();
select public.support_ticket_jobs();   -- again: no duplicate
insert into fittap_test.results (name, passed, detail)
select 'Tickets: one automatic ticket per outage, only 6 AM to 10 PM Manila',
       count(*) = case when extract(hour from now() at time zone 'Asia/Manila') between 6 and 21 then 1 else 0 end,
       count(*) || ' automatic tickets at ' || to_char(now() at time zone 'Asia/Manila', 'HH24:MI') || ' Manila'
from public.support_ticket where created_by is null and scanner_id = 'f0000000-0000-4000-8000-000000000001';
update public.scanner set last_seen_at = now() where scanner_id = 'f0000000-0000-4000-8000-000000000001';
select public.support_ticket_jobs();
insert into fittap_test.results (name, passed, detail)
select 'Tickets: "back online" is added and the ticket stays open',
       bool_and(t.back_online_at is not null and t.status = 'open'
                and exists (select 1 from public.ticket_event e where e.ticket_id = t.ticket_id and e.kind = 'back_online'))
         or count(*) = 0,
       count(*) || ' automatic tickets'
from public.support_ticket t where t.created_by is null and t.scanner_id = 'f0000000-0000-4000-8000-000000000001';

update public.support_ticket set status = 'resolved', resolved_at = now() - interval '8 days'
where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');
select public.support_ticket_jobs();
insert into fittap_test.results (name, passed, detail)
select 'Tickets: resolved for 7 days with no reply closes automatically', status = 'closed', status
from public.support_ticket where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');

update public.support_ticket set closed_at = now() - interval '13 months'
where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');
select public.support_retention();
insert into fittap_test.results (name, passed, detail)
select 'Tickets: photos are queued for deletion 1 year after closing',
       (select cardinality(attachment_paths) from public.support_ticket where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a')) = 0
         and exists (select 1 from public.storage_cleanup where path = 'a0000000-0000-4000-8000-000000000001/photo1.jpg'),
       null;
update public.support_ticket set closed_at = now() - interval '25 months'
where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');
select public.support_retention();
insert into fittap_test.results (name, passed, detail)
select 'Tickets: tickets are deleted 2 years after closing', count(*) = 0, count(*) || ' left'
from public.support_ticket where ticket_id = (select v::uuid from fittap_test.vars where k = 'ticket_a');

-- ---------- Email notifications (#39, migration 20261214030000) ----------
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Email: a new ticket queues one email with severity, gym and title in the subject',
       count(*) = 1 and bool_and(subject = '[CRITICAL] Test Gym A - Test door shows Reader not found'),
       string_agg(subject, ' | ')
from public.email_outbox where kind = 'ticket_new' and subject like '%Test door shows%';
insert into fittap_test.results (name, passed, detail)
select 'Email: emails never contain photo paths', count(*) = 0, count(*) || ' with a path'
from public.email_outbox where body_text like '%a0000000-0000-4000-8000-%';
insert into fittap_test.results (name, passed, detail)
select 'Email: gym replies and the owner closing queue an email (admin actions never do)',
       count(*) filter (where subject like 'Reply from Test Gym A%') >= 2
         and count(*) filter (where subject like 'Closed by Test Gym A%') = 1
         and count(*) filter (where body_text like '%Is the reader light on%') = 0,
       count(*) || ' update emails'
from public.email_outbox where kind = 'ticket_owner_update';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Email: owners cannot read the email queue', count(*) = 0, count(*) || ' visible' from public.email_outbox;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Email: the admin can read the email log', count(*) > 0, count(*) || ' visible' from public.email_outbox;
reset role;

-- Chat digest: two messages, one email.
select public.queue_chat_digest('a0000000-0000-4000-8000-000000000001', 'Scanner beeps twice');
select public.queue_chat_digest('a0000000-0000-4000-8000-000000000001', 'Now it works');
insert into fittap_test.results (name, passed, detail)
select 'Email: chat messages are grouped into one email per conversation',
       count(*) = 1 and bool_and(message_count = 2 and subject = 'New message from Test Gym A (2 messages)'),
       string_agg(subject, ' | ')
from public.email_outbox where kind = 'chat_digest' and status = 'pending';

-- Sending: no address = skipped; with an address = claimed; failure = retry later; daily cap.
update public.notify_setting set notify_email = '' where id;
set local role service_role;
select count(*) from public.claim_due_emails(20);
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Email: without a notify address nothing is sent (skipped)', count(*) = 0, count(*) || ' still pending'
from public.email_outbox where status = 'pending' and send_after <= now();

insert into public.notify_setting (id) values (true) on conflict (id) do nothing;
update public.notify_setting set notify_email = 'admin@example.com' where id;
select public.queue_chat_digest('a0000000-0000-4000-8000-000000000002', 'Hello from B');
set local role service_role;
do $$
declare
  v_row record;
begin
  select * into v_row from public.claim_due_emails(20) limit 1;
  insert into fittap_test.results values ('Email: a due email is claimed with the admin''s address',
    v_row.to_email = 'admin@example.com', coalesce(v_row.to_email, 'nothing claimed'));
  perform public.finish_email(v_row.email_id, false, null, '500 server error', true);
  insert into fittap_test.vars values ('email_retry', v_row.email_id::text);
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Email: a failed send is retried later', status = 'pending' and send_after > now(), status || ' ' || coalesce(last_error, '')
from public.email_outbox where email_id = (select v::bigint from fittap_test.vars where k = 'email_retry');

-- An email that waited a long time and is being sent now is not sent twice.
insert into public.email_outbox (kind, subject, body_text, status, send_after, sent_at)
values ('test', 'Waited long', 'x', 'sending', now() - interval '3 hours', now() - interval '1 minute');
set local role service_role;
select count(*) from public.claim_due_emails(20);
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Email: one that is being sent is never claimed a second time', status = 'sending' and attempts = 0, status || ', attempts ' || attempts
from public.email_outbox where subject = 'Waited long';

insert into public.email_outbox (kind, subject, body_text, status, sent_at)
select 'test', 'filler', 'x', 'sent', now() from generate_series(1, 90);
insert into public.email_outbox (kind, subject, body_text) values ('test', 'Over the cap', 'x');
set local role service_role;
select count(*) from public.claim_due_emails(20);
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Email: after 90 a day only one "more is waiting" notice goes out',
       (select status from public.email_outbox where subject = 'Over the cap') = 'pending'
         and (select count(*) from public.email_outbox where kind = 'cap_notice' and status = 'sending') = 1,
       null;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Email: owners cannot read the admin''s notification address', count(*) = 0, count(*) || ' visible'
from public.notify_setting;
do $$
begin
  perform public.claim_due_emails(20);
  insert into fittap_test.results values ('Email: the website cannot claim emails', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Email: the website cannot claim emails', sqlstate = '42501', sqlerrm);
end $$;
reset role;

-- ---------- Support chat (#37, migration 20261214040000) ----------
reset role;
delete from public.email_outbox where gym_id::text like 'a0000000-0000-4000-8000-%';
set local role authenticated;

-- Owner A and staff A share one conversation.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.send_support_message('Can the scanner use 2 networks?', array['a0000000-0000-4000-8000-000000000001/chat1.jpg']);
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.send_support_message('Staff here too', '{}');
  insert into fittap_test.results
  select 'Chat: staff can write, and share the conversation with the owner', count(*) = 2, count(*) || ' messages visible'
  from public.support_message;
exception when others then
  insert into fittap_test.results values ('Chat: staff can write, and share the conversation with the owner', false, sqlerrm);
end $$;

do $$
begin
  perform public.send_support_message('x', array['a0000000-0000-4000-8000-000000000002/x.jpg']);
  insert into fittap_test.results values ('Chat: photos must be in the gym''s own folder', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Chat: photos must be in the gym''s own folder', sqlerrm = 'bad_path', sqlerrm);
end $$;
do $$
begin
  perform public.admin_send_support_message('a0000000-0000-4000-8000-000000000001', 'Pretending to be FitTap', '{}');
  insert into fittap_test.results values ('Chat: a gym cannot write as FitTap', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Chat: a gym cannot write as FitTap', sqlerrm = 'not_allowed', sqlerrm);
end $$;
do $$
begin
  insert into public.support_message (gym_id, sender_role, body) values ('a0000000-0000-4000-8000-000000000001', 'admin', 'x');
  insert into fittap_test.results values ('Chat: the browser cannot write messages directly', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Chat: the browser cannot write messages directly', sqlstate = '42501', sqlerrm);
end $$;

-- Owner B sees nothing of gym A.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Chat: owner B cannot see gym A''s conversation or messages',
       (select count(*) from public.support_conversation) = 0 and (select count(*) from public.support_message) = 0, null;

-- Suspended gym C can still write.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
do $$
begin
  perform public.send_support_message('Why am I suspended?', '{}');
  insert into fittap_test.results values ('Chat: a suspended gym can still write', true, null);
exception when others then
  insert into fittap_test.results values ('Chat: a suspended gym can still write', false, sqlerrm);
end $$;

reset role;
insert into fittap_test.results (name, passed, detail)
select 'Chat: a burst rings the admin''s bell once', count(*) = 1, count(*) || ' notifications'
from public.notification
where user_id = 'b0000000-0000-4000-8000-000000000005' and kind = 'support_chat' and title like '%Test Gym A%';
insert into fittap_test.results (name, passed, detail)
select 'Chat: a burst is one waiting email', count(*) = 1 and bool_and(message_count = 2), count(*) || ' emails'
from public.email_outbox where kind = 'chat_digest' and gym_id = 'a0000000-0000-4000-8000-000000000001';

-- The admin reads it: the waiting email is skipped. A reply never queues one.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_mark_support_read('a0000000-0000-4000-8000-000000000001');
reset role;
select public.skip_read_chat_digests();
insert into fittap_test.results (name, passed, detail)
select 'Chat: messages the admin already read are not emailed',
       bool_and(status = case when gym_id = 'a0000000-0000-4000-8000-000000000001' then 'skipped' else 'pending' end),
       string_agg(status, ', ')
from public.email_outbox where kind = 'chat_digest' and gym_id::text like 'a0000000-0000-4000-8000-%';

insert into fittap_test.vars select 'emails_before', count(*)::text from public.email_outbox;
set local role authenticated;
select public.admin_send_support_message('a0000000-0000-4000-8000-000000000001', 'Yes, up to 3', '{}');
select public.admin_send_support_message('a0000000-0000-4000-8000-000000000001', 'In Settings', '{}');
reset role;
do $$
declare
  v_id bigint;
begin
  select email_id into v_id from public.email_outbox where subject = 'Waited long';
  perform public.finish_email(v_id, false, null, 'bad address', false);   -- fails for good: a bell, no email
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Email: emails cannot loop (admin messages and failed emails never queue another)',
       count(*) = (select v::int from fittap_test.vars where k = 'emails_before'), count(*) || ' in the queue'
from public.email_outbox;
insert into fittap_test.results (name, passed, detail)
select 'Email: a send that fails for good rings the admin''s bell', count(*) = 1, count(*) || ' notifications'
from public.notification where user_id = 'b0000000-0000-4000-8000-000000000005' and kind = 'email_failed';
insert into fittap_test.results (name, passed, detail)
select 'Chat: FitTap''s reply rings the owner''s and the staff''s bell once', count(*) = 2 and count(distinct user_id) = 2,
       count(*) || ' notifications'
from public.notification where kind = 'support_chat' and title = 'New message from FitTap'
  and user_id in ('b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002');

-- At most 30 messages an hour per gym (2 so far).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  i integer;
  v_sent integer := 2;
begin
  for i in 1..29 loop
    begin
      perform public.send_support_message('Message ' || i, '{}');
      v_sent := v_sent + 1;
    exception when others then
      insert into fittap_test.results values ('Chat: message 31 within the hour is refused',
        sqlerrm = 'too_many_messages' and v_sent = 30, sqlerrm || ' after ' || v_sent);
      return;
    end;
  end loop;
  insert into fittap_test.results values ('Chat: message 31 within the hour is refused', false, 'accepted');
end $$;

-- Retention: photos 1 year, messages 2 years.
reset role;
update public.support_message set created_at = now() - interval '13 months'
where attachment_paths = array['a0000000-0000-4000-8000-000000000001/chat1.jpg'];
select public.support_retention();
insert into fittap_test.results (name, passed, detail)
select 'Chat: photos are queued for deletion after 1 year, the text stays',
       count(*) = 1 and bool_and(cardinality(attachment_paths) = 0)
         and exists (select 1 from public.storage_cleanup where path = 'a0000000-0000-4000-8000-000000000001/chat1.jpg'),
       count(*) || ' messages'
from public.support_message where body = 'Can the scanner use 2 networks?';
update public.support_message set created_at = now() - interval '25 months' where body = 'Can the scanner use 2 networks?';
select public.support_retention();
insert into fittap_test.results (name, passed, detail)
select 'Chat: messages are deleted after 2 years', count(*) = 0, count(*) || ' left'
from public.support_message where body = 'Can the scanner use 2 networks?';

-- ---------- The timers' shared secret (migration 20261214050000) ----------
do $$
declare
  v_secret text := public.cron_secret();
begin
  insert into fittap_test.results values
    ('Timers: the secret is random, 64 characters, and stays the same',
     length(v_secret) = 64 and v_secret = public.cron_secret(), null),
    ('Timers: only the right secret is accepted',
     public.check_cron_secret(v_secret) and not public.check_cron_secret('wrong')
       and not public.check_cron_secret('') and not public.check_cron_secret(null), null);
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
begin
  perform public.cron_secret();
  insert into fittap_test.results values ('Timers: nobody can read the secret from the website, not even the admin', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Timers: nobody can read the secret from the website, not even the admin', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  perform public.check_cron_secret('guess');
  insert into fittap_test.results values ('Timers: the website cannot try out secrets', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Timers: the website cannot try out secrets', sqlstate = '42501', sqlerrm);
end $$;
reset role;

-- ---------- "Access ending soon" notice (migration 20261222000000) ----------
reset role;
update public.gym set next_due_date = public.manila_today() + 5, billing_cycle = 'monthly', monthly_fee_centavos = 150000
where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.gym set next_due_date = null where gym_id = 'a0000000-0000-4000-8000-000000000002';
insert into public.platform_setting (id) values (true) on conflict (id) do nothing;
update public.platform_setting
set gcash_number = '09171112222', gcash_name = 'FitTap Test', maya_number = '',
    contact_phone = '09170000000', contact_email = 'help@example.com'
where id;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.admin_send_access_notice('a0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Access notice: an owner cannot send one', false, 'it was sent');
exception when others then
  insert into fittap_test.results values ('Access notice: an owner cannot send one', sqlerrm = 'not_allowed', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.admin_send_access_notice('a0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Access notice: staff cannot send one', false, 'it was sent');
exception when others then
  insert into fittap_test.results values ('Access notice: staff cannot send one', sqlerrm = 'not_allowed', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v public.gym_access_notice;
begin
  v := public.admin_send_access_notice('a0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values
    ('Access notice: the admin sends one with the end date and days left',
     v.end_date = public.manila_today() + 5 and v.days_left = 5 and v.body like '%(5 days left)%',
     v.body),
    ('Access notice: the message says the gym, the price, how to pay and the contact',
     v.body like 'Test Gym A: FitTap access ends on %' and v.body like '%PHP 1,500.00%'
       and v.body like '%GCash 0917 111 2222 (FitTap Test)%' and v.body like '%Support > Chat%'
       and v.body like '%0917 000 0000 or help@example.com%',
     v.body),
    ('Access notice: no member data in the message',
     v.body not like '%Alma%' and v.body not like '%Ben %' and v.body not like '%0917 000 0001%',
     null);
end $$;
do $$
begin
  perform public.admin_send_access_notice('a0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Access notice: only one per gym per day', false, 'a second one was sent');
exception when others then
  insert into fittap_test.results values ('Access notice: only one per gym per day', sqlerrm = 'notice_sent_today', sqlerrm);
end $$;
do $$
begin
  perform public.admin_send_access_notice('a0000000-0000-4000-8000-000000000002');
  insert into fittap_test.results values ('Access notice: a gym without an end date (trial) is refused', false, 'it was sent');
exception when others then
  insert into fittap_test.results values ('Access notice: a gym without an end date (trial) is refused', sqlerrm = 'no_end_date', sqlerrm);
end $$;
do $$
begin
  insert into public.gym_access_notice (gym_id, end_date, days_left, title, body)
  values ('a0000000-0000-4000-8000-000000000002', current_date, 0, 'x', 'x');
  insert into fittap_test.results values ('Access notice: the website cannot write notices directly', false, 'the row was added');
exception when others then
  insert into fittap_test.results values ('Access notice: the website cannot write notices directly', sqlstate = '42501', sqlerrm);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Access notice: the admin can read the notices', count(*) = 1, count(*) || ' visible'
from public.gym_access_notice where gym_id = 'a0000000-0000-4000-8000-000000000001';

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Access notice: the owner can read their gym''s notice (for the banner)', count(*) = 1, count(*) || ' visible'
from public.gym_access_notice;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Access notice: staff cannot read notices (billing is owner-only)', count(*) = 0, count(*) || ' visible'
from public.gym_access_notice;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Access notice: another gym''s owner cannot read it', count(*) = 0, count(*) || ' visible'
from public.gym_access_notice;
reset role;

insert into fittap_test.results (name, passed, detail)
select 'Access notice: only the gym''s owner gets it in the bell (not staff, not other gyms)',
       count(*) filter (where user_id = 'b0000000-0000-4000-8000-000000000001') = 1 and count(*) = 1,
       count(*) || ' notifications'
from public.notification where kind = 'access_ending';
insert into fittap_test.results (name, passed, detail)
select 'Access notice: it is written to the audit log by the admin',
       count(*) = 1 and bool_and(actor_user_id = 'b0000000-0000-4000-8000-000000000005'),
       string_agg(detail, ' | ')
from public.audit_log where action = 'access_notice_sent' and gym_id = 'a0000000-0000-4000-8000-000000000001';

-- ---------- Card sharing protection (#40, migration 20261223000000) ----------
-- Eva (gym A, valid membership, card 04EEEEEEEEEEEE). Time is moved by
-- shifting her saved taps back, because now() is fixed inside this test.
reset role;
insert into public.member (member_id, gym_id, member_number, full_name, phone, photo_url, consent_at, consent_version) values
  ('d0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 50, 'Eva Test', '0917 000 0005', 'a0000000-0000-4000-8000-000000000001/50.jpg', now(), 'test');
insert into public.membership (membership_id, gym_id, member_id, plan_id, start_date, end_date, status) values
  ('e0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000001', public.manila_today() - 1, public.manila_today() + 28, 'active');
insert into public.nfc_card (gym_id, member_id, card_uid, card_number, status) values
  ('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', '04EEEEEEEEEEEE', 'T-0050', 'active');
-- Earlier tests leave a link request waiting on the test scanner; close it.
update public.link_request set status = 'cancelled' where status = 'pending';

insert into fittap_test.results (name, passed, detail)
select 'Repeat taps: new gyms start with Flag only and 30 minutes',
       bool_and(repeat_tap_mode = 'flag' and repeat_tap_minutes = 30), string_agg(repeat_tap_mode || ' ' || repeat_tap_minutes, ', ')
from public.gym where gym_id in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002');

set local role service_role;
do $$
declare
  v_hash  text := (select v from fittap_test.vars where k = 'hash_a');
  v_reply jsonb;
  v_rows  integer;
  v_last  public.checkin;
begin
  v_reply := public.scanner_tap(v_hash, '04EEEEEEEEEEEE');
  select count(*) into v_rows from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005';
  insert into fittap_test.results values ('Repeat taps: a first tap is allowed and saved, without a flag',
    (v_reply ->> 'allowed')::boolean and v_rows = 1
      and (select repeat_minutes from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005') is null,
    v_reply::text || ' rows=' || v_rows);

  v_reply := public.scanner_tap(v_hash, '04EEEEEEEEEEEE');
  select count(*) into v_rows from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005';
  insert into fittap_test.results values ('Repeat taps: the same card within 10 seconds is the same tap (not saved again)',
    (v_reply ->> 'allowed')::boolean and v_rows = 1, v_reply::text || ' rows=' || v_rows);
end $$;

reset role;
update public.checkin set scanned_at = scanned_at - interval '60 seconds' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
  v_rows  integer := (select count(*) from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005');
begin
  insert into fittap_test.results values ('Repeat taps: under 2 minutes is "already checked in": green, not saved, no flag',
    (v_reply ->> 'allowed')::boolean and v_reply ->> 'reason' = 'ok' and v_rows = 1, v_reply::text || ' rows=' || v_rows);
end $$;

reset role;
update public.checkin set scanned_at = scanned_at - interval '11 minutes' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
  v_last  public.checkin;
begin
  select * into v_last from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005' order by scanned_at desc limit 1;
  insert into fittap_test.results values ('Repeat taps: Flag only lets a tap after 12 minutes in, flagged "12 min"',
    (v_reply ->> 'allowed')::boolean and v_last.result = 'allowed' and v_last.repeat_minutes = 12,
    v_reply::text || ' result=' || v_last.result || ' minutes=' || coalesce(v_last.repeat_minutes::text, 'null'));
end $$;

-- Off: a normal check-in.
reset role;
update public.gym set repeat_tap_mode = 'off' where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.checkin set scanned_at = scanned_at - interval '5 minutes' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
  v_last  public.checkin;
begin
  select * into v_last from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005' order by scanned_at desc limit 1;
  insert into fittap_test.results values ('Repeat taps: Off saves a normal check-in without a flag',
    (v_reply ->> 'allowed')::boolean and v_last.repeat_minutes is null and v_last.scanned_at = now(), v_reply::text);
end $$;


-- Block: refused with reason "repeat"; the same card again within 10 s stays refused.
reset role;
update public.gym set repeat_tap_mode = 'block' where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.checkin set scanned_at = scanned_at - interval '20 minutes' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_hash  text := (select v from fittap_test.vars where k = 'hash_a');
  v_reply jsonb;
  v_last  public.checkin;
  v_rows  integer;
begin
  v_reply := public.scanner_tap(v_hash, '04EEEEEEEEEEEE');
  select * into v_last from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005' order by scanned_at desc limit 1;
  insert into fittap_test.results values ('Repeat taps: Block refuses a tap after 20 minutes (reason repeat, saved as repeat)',
    not (v_reply ->> 'allowed')::boolean and v_reply ->> 'reason' = 'repeat' and v_last.result = 'repeat'
      and v_last.repeat_minutes = 20, v_reply::text);
  insert into fittap_test.vars values ('repeat_tap', v_last.checkin_id::text);

  select count(*) into v_rows from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005';
  v_reply := public.scanner_tap(v_hash, '04EEEEEEEEEEEE');
  insert into fittap_test.results values ('Repeat taps: Block: the same card within 10 seconds stays refused, not saved again',
    v_reply ->> 'reason' = 'repeat'
      and (select count(*) from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005') = v_rows,
    v_reply::text);
end $$;

-- "Allow anyway"
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
begin
  perform public.allow_repeat_tap((select v from fittap_test.vars where k = 'repeat_tap')::uuid);
  insert into fittap_test.results values ('Repeat taps: another gym''s owner cannot "Allow anyway"', false, 'it was allowed');
exception when others then
  insert into fittap_test.results values ('Repeat taps: another gym''s owner cannot "Allow anyway"', sqlerrm = 'checkin_not_found', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  v_in public.checkin;
begin
  v_in := public.allow_repeat_tap((select v from fittap_test.vars where k = 'repeat_tap')::uuid);
  insert into fittap_test.results values ('Repeat taps: staff can "Allow anyway": a check-in that records who allowed it',
    v_in.result = 'allowed' and v_in.source = 'manual'
      and v_in.allowed_by = 'b0000000-0000-4000-8000-000000000002'
      and v_in.override_of = (select v from fittap_test.vars where k = 'repeat_tap')::uuid,
    v_in.result || ' ' || v_in.source);
exception when others then
  insert into fittap_test.results values ('Repeat taps: staff can "Allow anyway": a check-in that records who allowed it', false, sqlerrm);
end $$;
do $$
begin
  perform public.allow_repeat_tap((select v from fittap_test.vars where k = 'repeat_tap')::uuid);
  insert into fittap_test.results values ('Repeat taps: "Allow anyway" works only once per tap', false, 'allowed twice');
exception when others then
  insert into fittap_test.results values ('Repeat taps: "Allow anyway" works only once per tap', sqlerrm = 'already_allowed', sqlerrm);
end $$;
do $$
begin
  perform public.allow_repeat_tap((select checkin_id from public.checkin
    where member_id = 'd0000000-0000-4000-8000-000000000005' and result = 'allowed' and source = 'online' limit 1));
  insert into fittap_test.results values ('Repeat taps: "Allow anyway" refuses a tap that was not refused', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Repeat taps: "Allow anyway" refuses a tap that was not refused', sqlerrm = 'checkin_not_found', sqlerrm);
end $$;
do $$
begin
  perform public.save_repeat_tap_settings('off', 30);
  insert into fittap_test.results values ('Repeat taps: staff cannot change the setting (owner only)', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Repeat taps: staff cannot change the setting (owner only)', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  update public.checkin set repeat_minutes = 0 where member_id = 'd0000000-0000-4000-8000-000000000005';
  insert into fittap_test.results values ('Repeat taps: the browser cannot change check-ins directly', false, 'the update was accepted');
exception when others then
  insert into fittap_test.results values ('Repeat taps: the browser cannot change check-ins directly', sqlstate = '42501', sqlerrm);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Repeat taps: staff can read the flag for the live Check-ins screen', count(*) >= 2, count(*) || ' visible'
from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005' and repeat_minutes is not null;
reset role;

insert into fittap_test.results (name, passed, detail)
select 'Repeat taps: "Allow anyway" is in the gym log with the member number, not the name',
       count(*) = 1 and bool_and(detail like 'Member #50,%' and detail not like '%Eva%'), string_agg(detail, ' | ')
from public.gym_audit_log where action = 'repeat_tap_allowed';

-- Right after "Allow anyway", the card is green ("already checked in", not saved).
update public.checkin set scanned_at = now() - interval '30 seconds'
where checkin_id = (select v from fittap_test.vars where k = 'repeat_tap')::uuid;
set local role service_role;
do $$
declare
  v_rows  integer := (select count(*) from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005');
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
begin
  insert into fittap_test.results values ('Repeat taps: right after "Allow anyway" the card is green (already checked in)',
    (v_reply ->> 'allowed')::boolean
      and (select count(*) from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005') = v_rows,
    v_reply::text);
end $$;

-- After the window: normal again.
reset role;
update public.checkin set scanned_at = scanned_at - interval '45 minutes' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
  v_last  public.checkin;
begin
  select * into v_last from public.checkin where member_id = 'd0000000-0000-4000-8000-000000000005' order by scanned_at desc limit 1;
  insert into fittap_test.results values ('Repeat taps: Block lets a tap after the 30-minute window in, without a flag',
    (v_reply ->> 'allowed')::boolean and v_last.repeat_minutes is null and v_last.scanned_at = now(), v_reply::text);
end $$;

-- An ended membership gets the normal "expired", never "repeat".
reset role;
update public.membership set start_date = public.manila_today() - 30, end_date = public.manila_today() - 1
where membership_id = 'e0000000-0000-4000-8000-000000000005';
update public.checkin set scanned_at = scanned_at - interval '15 seconds' where member_id = 'd0000000-0000-4000-8000-000000000005';
set local role service_role;
do $$
declare
  v_reply jsonb := public.scanner_tap((select v from fittap_test.vars where k = 'hash_a'), '04EEEEEEEEEEEE');
begin
  insert into fittap_test.results values ('Repeat taps: an ended membership is "expired", never "repeat"',
    v_reply ->> 'reason' = 'expired', v_reply::text);
end $$;

-- Owner settings.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.save_repeat_tap_settings('lock', 30);
  insert into fittap_test.results values ('Repeat taps: an unknown mode is refused', false, 'saved');
exception when others then
  insert into fittap_test.results values ('Repeat taps: an unknown mode is refused', sqlerrm = 'bad_repeat_mode', sqlerrm);
end $$;
do $$
begin
  perform public.save_repeat_tap_settings('flag', 3);
  insert into fittap_test.results values ('Repeat taps: a window under 5 minutes is refused', false, 'saved');
exception when others then
  insert into fittap_test.results values ('Repeat taps: a window under 5 minutes is refused', sqlerrm = 'bad_repeat_minutes', sqlerrm);
end $$;
do $$
begin
  perform public.save_repeat_tap_settings('flag', 45);
  insert into fittap_test.results values ('Repeat taps: the owner saves Flag only, 45 minutes',
    (select repeat_tap_mode = 'flag' and repeat_tap_minutes = 45 from public.gym
     where gym_id = 'a0000000-0000-4000-8000-000000000001'), null);
end $$;
reset role;

-- ---------- Text member with consent (#14, migration 20261223010000) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Texts: members start without consent', bool_and(text_consent_at is null), count(*) || ' members'
from public.member where member_id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002');
do $$
begin
  perform public.record_reminder('d0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Texts: a tap is refused for a member who did not agree', false, 'it was recorded');
exception when others then
  insert into fittap_test.results values ('Texts: a tap is refused for a member who did not agree', sqlerrm = 'no_text_consent', sqlerrm);
end $$;
do $$
declare
  v_yes uuid;
  v_no  uuid;
begin
  v_yes := public.register_member('Texty Yes', '0917 000 0011', null,
    'a0000000-0000-4000-8000-000000000001/y.jpg', 'test', 'c0000000-0000-4000-8000-000000000001', 'cash', null, true);
  v_no := public.register_member('Texty No', '0917 000 0012', null,
    'a0000000-0000-4000-8000-000000000001/n.jpg', 'test', 'c0000000-0000-4000-8000-000000000001', 'cash', null);
  insert into fittap_test.results values ('Texts: registration saves the consent only when ticked',
    (select text_consent_at is not null from public.member where member_id = v_yes)
      and (select text_consent_at is null from public.member where member_id = v_no), null);
  insert into fittap_test.vars values ('texty_yes', v_yes::text);
end $$;
do $$
begin
  update public.member set text_consent_at = now() where member_id = 'd0000000-0000-4000-8000-000000000001';
  insert into fittap_test.results values ('Texts: the browser cannot set the consent directly', false, 'the update was accepted');
exception when others then
  insert into fittap_test.results values ('Texts: the browser cannot set the consent directly', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  v_reminder public.renewal_reminder;
begin
  perform public.set_text_consent('d0000000-0000-4000-8000-000000000001', true);
  v_reminder := public.record_reminder('d0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Texts: staff tick the consent, then a tap is recorded (who and which member)',
    v_reminder.sent_by = 'b0000000-0000-4000-8000-000000000002'
      and v_reminder.member_id = 'd0000000-0000-4000-8000-000000000001', null);
end $$;
do $$
begin
  perform public.save_text_template('Hi <first name>, <gym name> ends <date>.');
  insert into fittap_test.results values ('Texts: staff cannot change the template (owner only)', false, 'saved');
exception when others then
  insert into fittap_test.results values ('Texts: staff cannot change the template (owner only)', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
begin
  perform public.set_text_consent('d0000000-0000-4000-8000-000000000001', false);
  insert into fittap_test.results values ('Texts: another gym''s owner cannot change the consent', false, 'it was changed');
exception when others then
  insert into fittap_test.results values ('Texts: another gym''s owner cannot change the consent', sqlerrm = 'member_not_found', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.save_text_template('Hi <first name>, see you at the gym!');
  insert into fittap_test.results values ('Texts: a template without <gym name> and <date> is refused', false, 'saved');
exception when others then
  insert into fittap_test.results values ('Texts: a template without <gym name> and <date> is refused', sqlerrm = 'template_placeholders', sqlerrm);
end $$;
do $$
begin
  perform public.save_text_template('<first name> <gym name> <date> ' || repeat('x', 300));
  insert into fittap_test.results values ('Texts: a template over 300 characters is refused', false, 'saved');
exception when others then
  insert into fittap_test.results values ('Texts: a template over 300 characters is refused', sqlerrm = 'template_too_long', sqlerrm);
end $$;
do $$
begin
  perform public.save_text_template('Hi <first name>, your <gym name> membership ends on <date>. Salamat!');
  insert into fittap_test.results values ('Texts: the owner saves a template with the 3 placeholders',
    (select text_template like 'Hi <first name>%' from public.gym where gym_id = 'a0000000-0000-4000-8000-000000000001'), null);
  perform public.save_text_template('  ');
  insert into fittap_test.results values ('Texts: an empty template means the default text',
    (select text_template is null from public.gym where gym_id = 'a0000000-0000-4000-8000-000000000001'), null);
end $$;
reset role;

insert into fittap_test.results (name, passed, detail)
select 'Texts: consent changes are in the gym log with the member number, not the name',
       count(*) = 1 and bool_and(detail = 'Member #1'), string_agg(action || ': ' || detail, ' | ')
from public.gym_audit_log where action in ('text_consent_on', 'text_consent_off');

update public.member set anonymized_at = now(), full_name = 'Former member', phone = null
where member_id = (select v from fittap_test.vars where k = 'texty_yes')::uuid;
insert into fittap_test.results (name, passed, detail)
select 'Texts: anonymizing a member removes the consent', text_consent_at is null, coalesce(text_consent_at::text, 'removed')
from public.member where member_id = (select v from fittap_test.vars where k = 'texty_yes')::uuid;

-- ---------- FitTap's own QR codes (migration 20261223020000) ----------
reset role;
insert into storage.objects (bucket_id, name) values
  ('payment-qr', 'platform/fittap-test-gcash.png'),
  ('payment-qr', 'a0000000-0000-4000-8000-000000000002/fittap-test-gym-b.png');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'FitTap QR: an owner can open FitTap''s QR codes (for Pay now)', count(*) = 1, count(*) || ' visible'
from storage.objects where bucket_id = 'payment-qr' and name = 'platform/fittap-test-gcash.png';
insert into fittap_test.results (name, passed, detail)
select 'FitTap QR: an owner still cannot open another gym''s QR', count(*) = 0, count(*) || ' visible'
from storage.objects where bucket_id = 'payment-qr' and name like 'a0000000-0000-4000-8000-000000000002/%';
do $$
begin
  insert into storage.objects (bucket_id, name) values ('payment-qr', 'platform/fake.png');
  insert into fittap_test.results values ('FitTap QR: an owner cannot upload into FitTap''s folder', false, 'the upload was accepted');
exception when others then
  insert into fittap_test.results values ('FitTap QR: an owner cannot upload into FitTap''s folder', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  perform public.admin_set_platform_qr('gcash', 'platform/fittap-test-gcash.png');
  insert into fittap_test.results values ('FitTap QR: an owner cannot set FitTap''s QR', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('FitTap QR: an owner cannot set FitTap''s QR', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'FitTap QR: staff cannot open FitTap''s QR codes (paying is the owner''s job)', count(*) = 0, count(*) || ' visible'
from storage.objects where bucket_id = 'payment-qr' and name like 'platform/%';

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
begin
  perform public.admin_set_platform_qr('gcash', 'a0000000-0000-4000-8000-000000000001/x.png');
  insert into fittap_test.results values ('FitTap QR: a path outside platform/ is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('FitTap QR: a path outside platform/ is refused', sqlerrm = 'bad_path', sqlerrm);
end $$;
do $$
begin
  perform public.admin_set_platform_qr('gcash', 'platform/fittap-test-gcash.png');
  insert into fittap_test.results values ('FitTap QR: the admin sets the GCash QR',
    (select qr_gcash_path = 'platform/fittap-test-gcash.png' from public.platform_setting), null);
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'FitTap QR: the change is in the audit log', count(*) = 1, string_agg(detail, ' | ')
from public.audit_log where action = 'platform_qr_changed';
update storage.objects set created_at = now() - interval '2 days' where name like 'platform/fittap-test-%';
do $$
begin
  perform public.queue_orphan_files();
  insert into fittap_test.results values ('FitTap QR: the cleanup sweep keeps FitTap''s QR in use',
    not exists (select 1 from public.storage_cleanup where path = 'platform/fittap-test-gcash.png'), null);
end $$;

-- ---------- Daily cash closing (#41, migration 20261223030000) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  v_r jsonb;
begin
  perform public.record_walk_in('Cash Guest', 5000, 'cash', null);
  perform public.record_walk_in(null, 7000, 'gcash', 'REF-CASH-TEST');
  v_r := public.cash_day_report(public.manila_today());
  insert into fittap_test.results values ('Cash report: staff see only what they recorded, today',
    not (v_r ->> 'full_view')::boolean
      and jsonb_array_length(v_r -> 'items') >= 2
      and not exists (select 1 from jsonb_array_elements(v_r -> 'items') i where i ->> 'recorded_by' <> 'Staff A'),
    (v_r -> 'by_staff')::text);
end $$;
do $$
begin
  perform public.cash_day_report(public.manila_today() - 1);
  insert into fittap_test.results values ('Cash report: staff cannot open an earlier day', false, 'it opened');
exception when others then
  insert into fittap_test.results values ('Cash report: staff cannot open an earlier day', sqlstate = '42501', sqlerrm);
end $$;
do $$
declare
  v_c public.cash_closing;
begin
  v_c := public.close_cash_day(public.manila_today(), 123400, 'Short by a bit');
  insert into fittap_test.results values ('Cash closing: staff save the count; expected cash is worked out by the database',
    v_c.counted_cash_centavos = 123400 and v_c.closed_by = 'b0000000-0000-4000-8000-000000000002'
      and v_c.expected_cash_centavos = (
        select sum(a) from (
          select amount_centavos a from public.payment where gym_id = 'a0000000-0000-4000-8000-000000000001'
            and method = 'cash' and (paid_at at time zone 'Asia/Manila')::date = public.manila_today()
          union all
          select amount_centavos from public.walk_in where gym_id = 'a0000000-0000-4000-8000-000000000001'
            and method = 'cash' and (visited_at at time zone 'Asia/Manila')::date = public.manila_today()) t),
    'expected ' || v_c.expected_cash_centavos);
end $$;
do $$
begin
  perform public.close_cash_day(public.manila_today() - 1, 0, '');
  insert into fittap_test.results values ('Cash closing: staff cannot close an earlier day', false, 'it closed');
exception when others then
  insert into fittap_test.results values ('Cash closing: staff cannot close an earlier day', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  perform public.close_cash_day(public.manila_today(), -5, '');
  insert into fittap_test.results values ('Cash closing: a negative count is refused', false, 'it closed');
exception when others then
  insert into fittap_test.results values ('Cash closing: a negative count is refused', sqlerrm = 'bad_amount', sqlerrm);
end $$;
do $$
begin
  insert into public.cash_closing (gym_id, day, expected_cash_centavos, counted_cash_centavos)
  values ('a0000000-0000-4000-8000-000000000001', current_date - 3, 0, 0);
  insert into fittap_test.results values ('Cash closing: the browser cannot write closings directly', false, 'the row was added');
exception when others then
  insert into fittap_test.results values ('Cash closing: the browser cannot write closings directly', sqlstate = '42501', sqlerrm);
end $$;
reset role;

-- A walk-in saved after the day was closed.
insert into public.walk_in (gym_id, guest_name, amount_centavos, method, visited_at, recorded_by)
values ('a0000000-0000-4000-8000-000000000001', 'Late Guest', 3000, 'cash', now() + interval '1 second',
        'b0000000-0000-4000-8000-000000000002');
-- An earlier closing, to check who may read it.
insert into public.cash_closing (gym_id, day, expected_cash_centavos, counted_cash_centavos, closed_by)
values ('a0000000-0000-4000-8000-000000000001', public.manila_today() - 1, 1000, 1000, 'b0000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  v_r     jsonb := public.cash_day_report(public.manila_today());
  v_items jsonb := v_r -> 'items';
  v_sum   bigint;
begin
  select sum(x.value::bigint) into v_sum from jsonb_each_text(v_r -> 'by_method') x;
  insert into fittap_test.results values ('Cash report: the owner sees everyone''s payments, with totals that add up',
    (v_r ->> 'full_view')::boolean
      and exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'recorded_by' = 'Owner A')
      and exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'recorded_by' = 'Staff A')
      and v_sum = (v_r ->> 'total_centavos')::bigint
      and (select sum((s ->> 'total')::bigint) from jsonb_array_elements(v_r -> 'by_staff') s) = v_sum,
    'total ' || (v_r ->> 'total_centavos') || ' ' || (v_r -> 'by_method')::text);
  insert into fittap_test.results values ('Cash report: types are new member, renewal and walk-in',
    exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'kind' = 'new' and i ->> 'name' = 'Daily Tester')
      and exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'kind' = 'walk_in')
      and not exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'kind' not in ('new', 'renewal', 'walk_in')),
    (v_r -> 'by_kind')::text);
  insert into fittap_test.results values ('Cash report: a payment added after closing is marked',
    exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'name' = 'Late Guest' and (i ->> 'after_closing')::boolean)
      and not exists (select 1 from jsonb_array_elements(v_items) i where i ->> 'name' = 'Cash Guest' and (i ->> 'after_closing')::boolean),
    null);
  insert into fittap_test.results values ('Cash report: shows the closing with the difference and who closed',
    (v_r -> 'closing' ->> 'counted_cash_centavos')::int = 123400 and v_r -> 'closing' ->> 'closed_by' = 'Staff A'
      and (v_r -> 'closing' ->> 'difference_centavos')::int
          = 123400 - (v_r -> 'closing' ->> 'expected_cash_centavos')::int,
    (v_r -> 'closing')::text);
  insert into fittap_test.results values ('Cash report: the owner can open an earlier day',
    (public.cash_day_report(public.manila_today() - 1) ->> 'day')::date = public.manila_today() - 1, null);
end $$;
do $$
declare
  v_c public.cash_closing;
begin
  v_c := public.close_cash_day(public.manila_today(), 130400, 'Recounted');
  insert into fittap_test.results values ('Cash closing: a recount replaces the day''s closing (one per day)',
    (select count(*) from public.cash_closing where gym_id = 'a0000000-0000-4000-8000-000000000001' and day = public.manila_today()) = 1
      and v_c.closed_by = 'b0000000-0000-4000-8000-000000000001' and v_c.counted_cash_centavos = 130400, null);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Cash closing: the owner reads earlier closings', count(*) = 2, count(*) || ' visible' from public.cash_closing;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Cash closing: staff read only today''s closing', count(*) = 1 and bool_and(day = public.manila_today()), count(*) || ' visible'
from public.cash_closing;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Cash closing: another gym''s owner sees none of them', count(*) = 0, count(*) || ' visible' from public.cash_closing;
do $$
declare
  v_r jsonb := public.cash_day_report(public.manila_today());
begin
  insert into fittap_test.results values ('Cash report: another gym''s owner gets only their own gym',
    not exists (select 1 from jsonb_array_elements(v_r -> 'items') i where i ->> 'name' in ('Cash Guest', 'Late Guest', 'Daily Tester')),
    null);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_r jsonb := public.cash_day_report(public.manila_today(), 'a0000000-0000-4000-8000-000000000001');
begin
  insert into fittap_test.results values ('Cash report: the admin can open a gym''s report (View as gym)',
    (v_r ->> 'full_view')::boolean and jsonb_array_length(v_r -> 'items') >= 3, null);
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Cash closing: each count is in the gym log, without names', count(*) = 2
       and bool_and(detail like '%expected PHP%counted PHP%difference PHP%' and detail not like '%Guest%'),
       string_agg(detail, ' | ')
from public.gym_audit_log where action = 'cash_closed';

-- ---------- Admin income and lost gyms (#42, migration 20261223040000) ----------
update public.gym set next_due_date = public.manila_today() + 5, monthly_fee_centavos = 150000,
  billing_cycle = 'annual', annual_discount_percent = 10
where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.gym set next_due_date = public.manila_today() - 40, monthly_fee_centavos = 100000, billing_cycle = 'monthly'
where gym_id = 'a0000000-0000-4000-8000-000000000002';
update public.gym set next_due_date = public.manila_today() - 20, monthly_fee_centavos = 100000, billing_cycle = 'monthly'
where gym_id = 'a0000000-0000-4000-8000-000000000003';
create temp table income_before as select null::jsonb as r;
grant all on income_before to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.admin_income_summary();
  insert into fittap_test.results values ('Income: an owner cannot open the admin income summary', false, 'it opened');
exception when others then
  insert into fittap_test.results values ('Income: an owner cannot open the admin income summary', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  perform public.admin_mark_gym_lost('a0000000-0000-4000-8000-000000000001', public.manila_today(), 'test');
  insert into fittap_test.results values ('Lost gym: an owner cannot mark a gym as lost', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Lost gym: an owner cannot mark a gym as lost', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
begin
  perform public.admin_mark_gym_lost('a0000000-0000-4000-8000-000000000003', public.manila_today() + 1, 'Closed');
  insert into fittap_test.results values ('Lost gym: a date in the future is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Lost gym: a date in the future is refused', sqlerrm = 'bad_day', sqlerrm);
end $$;
do $$
begin
  perform public.admin_mark_gym_lost('a0000000-0000-4000-8000-000000000003', public.manila_today(), '   ');
  insert into fittap_test.results values ('Lost gym: a reason is required', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Lost gym: a reason is required', sqlerrm = 'reason_required', sqlerrm);
end $$;
do $$
declare
  v_r jsonb;
begin
  perform public.admin_mark_gym_lost('a0000000-0000-4000-8000-000000000003', public.manila_today(), 'Gym closed for good');
  v_r := public.admin_income_summary();
  update income_before set r = v_r;
  insert into income_before select v_r where not exists (select 1 from income_before);
  insert into fittap_test.results values ('Income: a lost gym is listed with its reason and left out of overdue',
    exists (select 1 from jsonb_array_elements(v_r -> 'lost') l
            where l ->> 'gym_name' = 'Test Gym C' and l ->> 'reason' = 'Gym closed for good')
      and not exists (select 1 from jsonb_array_elements(v_r -> 'overdue') o where o ->> 'gym_name' = 'Test Gym C')
      and (v_r -> 'by_status' ->> 'lost')::int >= 1 and (v_r ->> 'lost_month')::int >= 1,
    (v_r -> 'lost')::text);
  insert into fittap_test.results values ('Income: overdue counts every missed month from the due date',
    exists (select 1 from jsonb_array_elements(v_r -> 'overdue') o
            where o ->> 'gym_name' = 'Test Gym B' and (o ->> 'missed_cycles')::int = 2
              and (o ->> 'amount_centavos')::int = 200000 and (o ->> 'days_late')::int = 40),
    (v_r -> 'overdue')::text);
  insert into fittap_test.results values ('Income: due in the next 14 days, with the annual price',
    exists (select 1 from jsonb_array_elements(v_r -> 'due_soon') d
            where d ->> 'gym_name' = 'Test Gym A' and (d ->> 'amount_centavos')::int = 1620000),
    (v_r -> 'due_soon')::text);
  insert into fittap_test.results values ('Income: six months, the last one is this month''s collected',
    jsonb_array_length(v_r -> 'months') = 6
      and (v_r -> 'months' -> 5 ->> 'collected_centavos')::bigint = (v_r ->> 'collected_month_centavos')::bigint,
    (v_r -> 'months')::text);
end $$;
reset role;
insert into public.gym_payment (gym_id, kind, amount_centavos, method, covers_due_date)
values ('a0000000-0000-4000-8000-000000000002', 'subscription', 77700, 'cash', date_trunc('month', public.manila_today())::date);
set local role authenticated;
do $$
declare
  v_old jsonb := (select r from income_before);
  v_new jsonb := public.admin_income_summary();
begin
  insert into fittap_test.results values ('Income: a payment adds to collected and to expected this month',
    (v_new ->> 'collected_month_centavos')::bigint - (v_old ->> 'collected_month_centavos')::bigint = 77700
      and (v_new ->> 'expected_month_centavos')::bigint - (v_old ->> 'expected_month_centavos')::bigint = 77700,
    (v_old ->> 'collected_month_centavos') || ' -> ' || (v_new ->> 'collected_month_centavos'));
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Lost gym: the gym''s own owner cannot read the reason', count(*) = 0, count(*) || ' visible' from public.gym_loss;
do $$
begin
  insert into public.gym_loss (gym_id, left_on, reason) values ('a0000000-0000-4000-8000-000000000003', current_date, 'x');
  insert into fittap_test.results values ('Lost gym: the browser cannot write lost gyms directly', false, 'the row was added');
exception when others then
  insert into fittap_test.results values ('Lost gym: the browser cannot write lost gyms directly', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_r jsonb;
begin
  perform public.admin_unmark_gym_lost('a0000000-0000-4000-8000-000000000003');
  v_r := public.admin_income_summary();
  insert into fittap_test.results values ('Lost gym: undo brings the gym back into overdue',
    exists (select 1 from jsonb_array_elements(v_r -> 'overdue') o where o ->> 'gym_name' = 'Test Gym C')
      and not exists (select 1 from jsonb_array_elements(v_r -> 'lost') l where l ->> 'gym_name' = 'Test Gym C'),
    null);
end $$;
do $$
begin
  perform public.admin_unmark_gym_lost('a0000000-0000-4000-8000-000000000003');
  insert into fittap_test.results values ('Lost gym: undo twice is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Lost gym: undo twice is refused', sqlerrm = 'not_lost', sqlerrm);
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Lost gym: marking and undo are in the admin audit log', count(*) = 2
       and bool_or(action = 'gym_marked_lost' and detail like 'Left on %: Gym closed for good'),
       string_agg(action || ': ' || detail, ' | ')
from public.audit_log where gym_id = 'a0000000-0000-4000-8000-000000000003' and action in ('gym_marked_lost', 'gym_lost_undone');

-- ---------- CSV export (#23, migration 20261223050000) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  v_p jsonb := public.export_gym_data('payments', public.manila_today() - 30, public.manila_today()) -> 'rows';
  v_c jsonb := public.export_gym_data('checkins', public.manila_today() - 30, public.manila_today()) -> 'rows';
  v_m jsonb := public.export_gym_data('members') -> 'rows';
begin
  insert into fittap_test.results values ('Export: the owner gets payments with memberships and walk-ins',
    exists (select 1 from jsonb_array_elements(v_p) r where r ->> 'type' = 'membership')
      and exists (select 1 from jsonb_array_elements(v_p) r where r ->> 'type' = 'walk_in')
      and not exists (select 1 from jsonb_array_elements(v_p) r where r ->> 'name' = 'Dino Other'),
    jsonb_array_length(v_p) || ' rows');
  insert into fittap_test.results values ('Export: check-ins show the printed card number, never the chip UID',
    jsonb_array_length(v_c) > 0
      and exists (select 1 from jsonb_array_elements(v_c) r where r ->> 'card_number' like 'T-%')
      and v_c::text not like '%04FA17AB0000B2%' and v_c::text not like '%04CCCCCCCCCCCC%'
      and not exists (select 1 from jsonb_array_elements(v_c) r where r ? 'card_uid'),
    jsonb_array_length(v_c) || ' rows');
  insert into fittap_test.results values ('Export: members file has no photos and no anonymized members',
    exists (select 1 from jsonb_array_elements(v_m) r where r ->> 'name' = 'Alma Test' and r ->> 'phone' = '0917 000 0001')
      and not exists (select 1 from jsonb_array_elements(v_m) r where r ->> 'name' = 'Former member' or r ? 'photo_url')
      and v_m::text not like '%.jpg%'
      and not exists (select 1 from jsonb_array_elements(v_m) r where r ->> 'name' = 'Dino Other'),
    jsonb_array_length(v_m) || ' members');
end $$;
do $$
begin
  perform public.export_gym_data('payments', public.manila_today(), public.manila_today() + 1);
  insert into fittap_test.results values ('Export: a range ending in the future is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Export: a range ending in the future is refused', sqlerrm = 'bad_range', sqlerrm);
end $$;
do $$
begin
  perform public.export_gym_data('checkins', public.manila_today() - 400, public.manila_today());
  insert into fittap_test.results values ('Export: more than a year at once is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Export: more than a year at once is refused', sqlerrm = 'range_too_long', sqlerrm);
end $$;
do $$
begin
  perform public.export_gym_data('photos');
  insert into fittap_test.results values ('Export: unknown file kinds are refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Export: unknown file kinds are refused', sqlerrm = 'bad_export_kind', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
do $$
declare
  v_r jsonb := public.export_gym_data('members');
begin
  insert into fittap_test.results values ('Export: the owner of a suspended gym can still export their own data',
    v_r ->> 'kind' = 'members'
      and exists (select 1 from public.gym_audit_log where action = 'data_exported' and gym_id = 'a0000000-0000-4000-8000-000000000003'),
    null);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.export_gym_data('members');
  insert into fittap_test.results values ('Export: staff cannot export', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Export: staff cannot export', sqlstate = '42501', sqlerrm);
end $$;

select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
begin
  perform public.export_gym_data('members');
  insert into fittap_test.results values ('Export: the admin must name the gym (View as gym)', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Export: the admin must name the gym (View as gym)', sqlerrm = 'gym_not_found', sqlerrm);
end $$;
do $$
declare
  v_m jsonb := public.export_gym_data('members', null, null, 'a0000000-0000-4000-8000-000000000002') -> 'rows';
begin
  insert into fittap_test.results values ('Export: the admin gets only the gym they view',
    exists (select 1 from jsonb_array_elements(v_m) r where r ->> 'name' = 'Dino Other')
      and not exists (select 1 from jsonb_array_elements(v_m) r where r ->> 'name' = 'Alma Test'),
    jsonb_array_length(v_m) || ' members');
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Export: owner exports are in the gym log, without names', count(*) = 3
       and bool_and(detail like '%CSV:%' and detail not like '%Alma%'), string_agg(detail, ' | ')
from public.gym_audit_log where action = 'data_exported' and gym_id = 'a0000000-0000-4000-8000-000000000001';
insert into fittap_test.results (name, passed, detail)
select 'Export: admin exports are in the admin audit log', count(*) = 1 and bool_and(detail like 'Members CSV: % member%'),
       string_agg(detail, ' | ')
from public.audit_log where action = 'data_exported' and gym_id = 'a0000000-0000-4000-8000-000000000002';

-- ---------- Peak hours (migration 20261223060000) ----------
-- Gym B gets 3 allowed check-ins on a known Manila weekday at 18:xx, one
-- denied tap, and one 40 days ago (outside 30 days, inside 90).
insert into public.checkin (gym_id, member_id, result, source, scanned_at) values
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'allowed', 'manual', ((public.manila_today() - 2)::timestamp + interval '18 hours 5 minutes') at time zone 'Asia/Manila'),
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'allowed', 'manual', ((public.manila_today() - 2)::timestamp + interval '18 hours 40 minutes') at time zone 'Asia/Manila'),
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'allowed', 'manual', ((public.manila_today() - 9)::timestamp + interval '18 hours 59 minutes') at time zone 'Asia/Manila'),
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'allowed', 'manual', ((public.manila_today() - 40)::timestamp + interval '7 hours') at time zone 'Asia/Manila');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
declare
  v_30  jsonb := public.peak_hours(30);
  v_90  jsonb := public.peak_hours(90);
  v_dow int := extract(isodow from public.manila_today() - 2)::int;
  v_dow9 int := extract(isodow from public.manila_today() - 9)::int;
begin
  insert into fittap_test.results values ('Peak hours: counts by Manila weekday and hour',
    exists (select 1 from jsonb_array_elements(v_30 -> 'cells') c
            where (c ->> 'weekday')::int = v_dow and (c ->> 'hour')::int = 18
              and (c ->> 'count')::int = case when v_dow = v_dow9 then 3 else 2 end),
    (v_30 -> 'cells')::text);
  insert into fittap_test.results values ('Peak hours: 30 days leaves out older check-ins; 90 days has them',
    not exists (select 1 from jsonb_array_elements(v_30 -> 'cells') c where (c ->> 'hour')::int = 7)
      and exists (select 1 from jsonb_array_elements(v_90 -> 'cells') c where (c ->> 'hour')::int = 7),
    null);
  insert into fittap_test.results values ('Peak hours: only counts, no names or member ids',
    v_90::text not like '%Dino%' and v_90::text not like '%d0000000%', null);
end $$;
do $$
begin
  perform public.peak_hours(7);
  insert into fittap_test.results values ('Peak hours: only 30 or 90 days', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Peak hours: only 30 or 90 days', sqlerrm = 'bad_range', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.peak_hours(30);
  insert into fittap_test.results values ('Peak hours: staff cannot open it (Reports is owner only)', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Peak hours: staff cannot open it (Reports is owner only)', sqlstate = '42501', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  v_r jsonb := public.peak_hours(90);
begin
  insert into fittap_test.results values ('Peak hours: another gym''s check-ins are not counted',
    (select coalesce(sum((c ->> 'count')::int), 0) from jsonb_array_elements(v_r -> 'cells') c)
      = (select count(*) from public.checkin x where x.gym_id = 'a0000000-0000-4000-8000-000000000001'
         and x.result = 'allowed' and (x.scanned_at at time zone 'Asia/Manila')::date > public.manila_today() - 90),
    null);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_r jsonb := public.peak_hours(90, 'a0000000-0000-4000-8000-000000000002');
begin
  insert into fittap_test.results values ('Peak hours: the admin can open a gym (View as gym)',
    exists (select 1 from jsonb_array_elements(v_r -> 'cells') c where (c ->> 'hour')::int = 18), null);
end $$;
reset role;

-- ---------- Test gyms (migration 20261223070000) ----------
update public.gym set next_due_date = public.manila_today() + 3 where gym_id = 'a0000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
begin
  perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000002', true);
  insert into fittap_test.results values ('Test gym: an owner cannot mark a gym as a test gym', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Test gym: an owner cannot mark a gym as a test gym', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  update public.gym set is_test = true where gym_id = 'a0000000-0000-4000-8000-000000000002';
  insert into fittap_test.results values ('Test gym: the browser cannot set is_test directly',
    not (select is_test from public.gym where gym_id = 'a0000000-0000-4000-8000-000000000002'), 'the flag changed');
exception when others then
  insert into fittap_test.results values ('Test gym: the browser cannot set is_test directly', sqlstate = '42501', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_before jsonb := public.admin_income_summary();
  v_after  jsonb;
  v_n      integer;
begin
  v_before := public.admin_income_summary();
  perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000002', true);
  perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000001', true);
  v_after := public.admin_income_summary();
  insert into fittap_test.results values ('Test gym: left out of overdue, due soon and the gym counts',
    exists (select 1 from jsonb_array_elements(v_before -> 'overdue') o where o ->> 'gym_name' = 'Test Gym B')
      and exists (select 1 from jsonb_array_elements(v_before -> 'due_soon') o where o ->> 'gym_name' = 'Test Gym A')
      and not exists (select 1 from jsonb_array_elements(v_after -> 'overdue') o where o ->> 'gym_name' in ('Test Gym A', 'Test Gym B'))
      and not exists (select 1 from jsonb_array_elements(v_after -> 'due_soon') o where o ->> 'gym_name' in ('Test Gym A', 'Test Gym B'))
      and (v_after -> 'by_status' ->> 'active')::int = (v_before -> 'by_status' ->> 'active')::int - 2
      and (v_after ->> 'overdue_centavos')::int < (v_before ->> 'overdue_centavos')::int
      and (v_after ->> 'expected_month_centavos')::int <= (v_before ->> 'expected_month_centavos')::int,
    (v_after -> 'by_status')::text);
  select count(*) into v_n from public.audit_log where action = 'gym_marked_test' and gym_id = 'a0000000-0000-4000-8000-000000000002';
  insert into fittap_test.results values ('Test gym: marking it is in the admin audit log', v_n = 1, v_n || ' entries');
  begin
    perform public.admin_send_access_notice('a0000000-0000-4000-8000-000000000001');
    insert into fittap_test.results values ('Test gym: gets no access notice', false, 'it was sent');
  exception when others then
    insert into fittap_test.results values ('Test gym: gets no access notice', sqlerrm = 'test_gym', sqlerrm);
  end;
  begin
    perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000002', true);
    insert into fittap_test.results values ('Test gym: marking it twice says nothing changed', false, 'it worked');
  exception when others then
    insert into fittap_test.results values ('Test gym: marking it twice says nothing changed', sqlerrm = 'no_change', sqlerrm);
  end;
  perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000002', false);
  perform public.admin_set_gym_test('a0000000-0000-4000-8000-000000000001', false);
  v_after := public.admin_income_summary();
  insert into fittap_test.results values ('Test gym: undo counts the gym again',
    exists (select 1 from jsonb_array_elements(v_after -> 'overdue') o where o ->> 'gym_name' = 'Test Gym B')
      and (v_after -> 'by_status' ->> 'active')::int = (v_before -> 'by_status' ->> 'active')::int,
    (v_after -> 'by_status')::text);
end $$;
reset role;

-- ---------- Light loading (migration 20261223080000) ----------
-- An old, finished membership of Alma (she also has a running one): not loaded.
insert into public.membership (membership_id, gym_id, member_id, plan_id, start_date, end_date, status) values
  ('e0000000-0000-4000-8000-0000000000a9', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'c0000000-0000-4000-8000-000000000001', public.manila_today() - 130, public.manila_today() - 101, 'active');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into fittap_test.results
select 'Light loading: the latest membership of an expired member is loaded',
  exists (select 1 from public.loaded_memberships('a0000000-0000-4000-8000-000000000001') where membership_id = 'e0000000-0000-4000-8000-000000000003'), null;
insert into fittap_test.results
select 'Light loading: a running membership is loaded, an old finished one is not',
  exists (select 1 from public.loaded_memberships('a0000000-0000-4000-8000-000000000001') where membership_id = 'e0000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.loaded_memberships('a0000000-0000-4000-8000-000000000001') where membership_id = 'e0000000-0000-4000-8000-0000000000a9'), null;
insert into fittap_test.results
select 'Light loading: an owner gets no memberships of another gym',
  count(*) = 0, count(*) || ' rows' from public.loaded_memberships('a0000000-0000-4000-8000-000000000002');
insert into fittap_test.results
select 'Light loading: the owner gets the payments of the loaded memberships (also old ones)',
  exists (select 1 from public.loaded_payments('a0000000-0000-4000-8000-000000000001') where membership_id = 'e0000000-0000-4000-8000-000000000003'), null;
insert into fittap_test.results
select 'Light loading: gym numbers only for the own gym',
  count(*) = 1 and bool_and(gym_id = 'a0000000-0000-4000-8000-000000000001'), count(*) || ' gyms' from public.gym_stats();
do $$
declare
  v jsonb := public.gym_report(public.manila_today() - 89, public.manila_today(), 'a0000000-0000-4000-8000-000000000002');
begin
  insert into fittap_test.results values ('Report: the owner gets totals and days of their own gym (another gym id is ignored)',
    (v -> 'totals' ->> 'memberships')::bigint >= 200000 and jsonb_typeof(v -> 'days') = 'array', (v -> 'totals')::text);
end $$;
do $$
begin
  perform public.gym_report(public.manila_today(), public.manila_today() - 1);
  insert into fittap_test.results values ('Report: a range that ends before it starts is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Report: a range that ends before it starts is refused', sqlerrm = 'bad_range', sqlerrm);
end $$;
do $$
begin
  perform public.gym_report(public.manila_today() - 400, public.manila_today());
  insert into fittap_test.results values ('Report: more than a year is refused', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Report: more than a year is refused', sqlerrm = 'bad_range', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
insert into fittap_test.results
select 'Light loading: staff get only today''s payments',
  not exists (select 1 from public.loaded_payments('a0000000-0000-4000-8000-000000000001') where paid_at < now() - interval '1 day'), null;
do $$
begin
  perform public.gym_report(public.manila_today() - 29, public.manila_today());
  insert into fittap_test.results values ('Report: staff cannot open the income report', false, 'it opened');
exception when others then
  insert into fittap_test.results values ('Report: staff cannot open the income report', sqlstate = '42501', sqlerrm);
end $$;
reset role;
set local role anon;
do $$
begin
  perform count(*) from public.loaded_memberships('a0000000-0000-4000-8000-000000000001');
  insert into fittap_test.results values ('Light loading: not callable without login', false, 'it worked');
exception when others then
  insert into fittap_test.results values ('Light loading: not callable without login', sqlstate = '42501', sqlerrm);
end $$;
reset role;

-- ---------- Payment index (migration 20261223100000) ----------
insert into fittap_test.results
select 'Index: payments by membership (member history, loaded payments, cash report)',
  exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'payment' and indexname = 'payment_membership'), null;

-- ---------- Move a scanner (S4, migration 20261224000000) ----------
reset role;
insert into public.gym (gym_id, gym_name, slug, status, next_member_number, is_test) values
  ('a0000000-0000-4000-8000-000000000009', 'Test Gym T (test gym)', 'fittap-test-t', 'active', 1, true);
insert into public.nfc_card (gym_id, member_id, card_uid, card_number, status) values
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', '04BBBB000000B1', 'B-0001', 'active');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_reply jsonb;
  v_s     record;
begin
  v_reply := public.admin_register_scanner(null, 'Move box');
  insert into fittap_test.vars values
    ('move_id', v_reply ->> 'scanner_id'),
    ('move_hash', encode(extensions.digest(v_reply ->> 'token', 'sha256'), 'hex'));
  select s.scanner_id, s.gym_id, s.hardware_status, s.is_default into v_s from public.scanner s where s.scanner_id = (v_reply ->> 'scanner_id')::uuid;
  insert into fittap_test.results values ('Move: a scanner registered without a gym is in stock and not a default',
    v_s.gym_id is null and v_s.hardware_status = 'in_stock' and not v_s.is_default
      and length(v_reply ->> 'token') = 48, concat_ws(' ', v_s.gym_id, v_s.hardware_status, v_s.is_default));

  v_reply := public.admin_move_scanner(v_s.scanner_id, 'a0000000-0000-4000-8000-000000000001', 'at_gym');
  select s.scanner_id, s.gym_id, s.hardware_status, s.is_default into v_s from public.scanner s where s.scanner_id = v_s.scanner_id;
  insert into fittap_test.results values ('Move: stock to gym A, which already has a default: at gym A, not the default',
    v_s.gym_id = 'a0000000-0000-4000-8000-000000000001' and v_s.hardware_status = 'at_gym' and not v_s.is_default
      and (select count(*) from public.scanner s where s.gym_id = v_s.gym_id and s.is_default) = 1,
    v_reply::text);
end $$;

-- A tap at gym A while it is there (this check-in must stay with gym A).
reset role;
set local role service_role;
insert into fittap_test.vars
select 'move_tap_a', (public.scanner_tap((select v from fittap_test.vars where k = 'move_hash'), '04CCCCCCCCCCCC'))::text;
reset role;
insert into fittap_test.results
select 'Move: at gym A, the scanner lets in gym A''s member',
  (v::jsonb ->> 'allowed')::boolean is true or v::jsonb ->> 'reason' = 'repeat', v
from fittap_test.vars where k = 'move_tap_a';

-- Set the traps before moving gym A -> gym B: same wifi_version in both gyms,
-- the old gym's Wi-Fi names, a pending "Forget", a last report 1 hour ago
-- from firmware 1.5.0 (so the offline timers watch it), it is gym A's
-- default, a card link waiting on it, an automatic outage ticket.
update public.gym set wifi_version = 7 where gym_id in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002');
update public.scanner set is_default = false where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.scanner
set is_default = true, wifi_version_applied = 7, wifi_ssid = 'Old gym Wi-Fi', wifi_rssi = -60,
    local_ssid = 'Old local Wi-Fi', forget_local = true, last_seen_at = now() - interval '1 hour',
    firmware_version = '1.5.0'
where scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid;
-- Yesterday's check-in at gym A (today's tap above was a repeat, rule #40, so not saved).
insert into public.checkin (gym_id, member_id, scanner_id, card_uid, result, source, scanned_at) values
  ('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   (select v from fittap_test.vars where k = 'move_id')::uuid, '04CCCCCCCCCCCC', 'allowed', 'online', now() - interval '1 day');
insert into public.link_request (gym_id, scanner_id, member_id) values
  ('a0000000-0000-4000-8000-000000000001', (select v from fittap_test.vars where k = 'move_id')::uuid,
   'd0000000-0000-4000-8000-000000000003');
insert into fittap_test.vars
select 'move_ticket', (public.insert_ticket('a0000000-0000-4000-8000-000000000001', null, 'scanner_offline', 'high',
  'Move box scanner offline', 'Test outage', s, '{}', now() - interval '2 hours')).ticket_id::text
from public.scanner s where s.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'move_id')::uuid,
                                 'a0000000-0000-4000-8000-000000000002', 'at_gym');
reset role;

insert into fittap_test.results
select 'Move: gym A to gym B with the same wifi_version: gym B''s number goes above both',
  g.wifi_version > 7, 'gym B wifi_version ' || g.wifi_version
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000002';
insert into fittap_test.results
select 'Move: the old gym''s Wi-Fi names, "Forget" and last report are cleared',
  s.wifi_ssid is null and s.wifi_rssi is null and s.local_ssid is null and not s.forget_local
    and s.last_seen_at is null and s.gym_id = 'a0000000-0000-4000-8000-000000000002', row_to_json(s)::text
from public.scanner s where s.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid;
insert into fittap_test.results
select 'Move: the card link waiting on the scanner is cancelled',
  not exists (select 1 from public.link_request l
              where l.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid and l.status = 'pending'), null;
insert into fittap_test.results
select 'Move: gym A''s next working scanner becomes its default; gym B keeps its own default',
  (select count(*) from public.scanner s where s.gym_id = 'a0000000-0000-4000-8000-000000000001' and s.is_default) = 1
    and (select count(*) from public.scanner s where s.gym_id = 'a0000000-0000-4000-8000-000000000002' and s.is_default) = 1
    and not (select s.is_default from public.scanner s where s.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid),
  null;

-- Rule 3: the last report is cleared, so before its Wi-Fi is set up at gym B
-- the two timers send gym B nothing: no "scanner offline" notice (every 10
-- minutes) and no offline ticket (6 AM to 10 PM Manila). The control puts
-- the old report back in a block that is undone, to prove that the timers
-- would have warned gym B without rule 3.
select public.check_scanners_offline();
select public.support_ticket_jobs();
insert into fittap_test.results (name, passed, detail)
select 'Move: before its Wi-Fi is set up, gym B gets no false "scanner offline" notice',
  count(*) = 0, count(*) || ' notices'
from public.notification n
where n.user_id in (select u.user_id from public.app_user u
                    where u.gym_id = 'a0000000-0000-4000-8000-000000000002')
  and n.title like '%Move box%';
insert into fittap_test.results (name, passed, detail)
select 'Move: before its Wi-Fi is set up, gym B gets no false offline ticket',
  count(*) = 0, count(*) || ' tickets'
from public.support_ticket t
where t.gym_id = 'a0000000-0000-4000-8000-000000000002'
  and t.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid;
do $$
declare
  v_id      uuid := (select v from fittap_test.vars where k = 'move_id')::uuid;
  v_day     boolean := extract(hour from now() at time zone 'Asia/Manila') between 6 and 21;
  v_notices integer;
  v_tickets integer;
begin
  begin
    update public.scanner set last_seen_at = now() - interval '1 hour' where scanner_id = v_id;
    perform public.check_scanners_offline();
    perform public.support_ticket_jobs();
    select count(*) into v_notices from public.notification n
    where n.user_id in (select u.user_id from public.app_user u
                        where u.gym_id = 'a0000000-0000-4000-8000-000000000002')
      and n.title like '%Move box%';
    select count(*) into v_tickets from public.support_ticket t
    where t.gym_id = 'a0000000-0000-4000-8000-000000000002' and t.scanner_id = v_id;
    raise exception 'fittap_undo';   -- undoes the block, keeps the counts
  exception when raise_exception then
    if sqlerrm <> 'fittap_undo' then raise; end if;
  end;
  insert into fittap_test.results (name, passed, detail) values (
    'Move: control: with the old last report, gym B would get the notice (and 6 AM to 10 PM the ticket)',
    v_notices > 0 and v_tickets = case when v_day then 1 else 0 end,
    v_notices || ' notices, ' || v_tickets || ' tickets at '
      || to_char(now() at time zone 'Asia/Manila', 'HH24:MI') || ' Manila');
end
$$;

-- The same token now works for gym B only.
set local role service_role;
insert into fittap_test.vars
select 'move_tap_b', (public.scanner_tap((select v from fittap_test.vars where k = 'move_hash'), '04BBBB000000B1'))::text;
insert into fittap_test.vars
select 'move_tap_old', (public.scanner_tap((select v from fittap_test.vars where k = 'move_hash'), '04CCCCCCCCCCCC'))::text;
insert into fittap_test.vars
select 'move_beat', (public.scanner_heartbeat((select v from fittap_test.vars where k = 'move_hash'), '1.5.0',
                                              '{"wifi_version": 7}'::jsonb))::text;
reset role;
insert into fittap_test.results
select 'Move: the same token lets in gym B''s member',
  (v::jsonb ->> 'allowed')::boolean is true or v::jsonb ->> 'reason' = 'repeat', v
from fittap_test.vars where k = 'move_tap_b';
insert into fittap_test.results
select 'Move: the same token refuses gym A''s card',
  (v::jsonb ->> 'allowed')::boolean is not true and v::jsonb ->> 'reason' = 'unknown', v
from fittap_test.vars where k = 'move_tap_old';
insert into fittap_test.results
select 'Move: the heartbeat sends gym B''s new Wi-Fi list number (the scanner fetches it)',
  (v::jsonb ->> 'ok')::boolean and (v::jsonb ->> 'wifi_version')::integer <> 7
    and (v::jsonb ->> 'forget_local')::boolean is false, v
from fittap_test.vars where k = 'move_beat';

-- Old check-ins and tickets stay with gym A; the ticket is not "back online".
select public.support_ticket_jobs();
insert into fittap_test.results
select 'Move: the check-in made at gym A stays with gym A',
  exists (select 1 from public.checkin c
          where c.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid
            and c.gym_id = 'a0000000-0000-4000-8000-000000000001')
  and exists (select 1 from public.checkin c
          where c.scanner_id = (select v from fittap_test.vars where k = 'move_id')::uuid
            and c.gym_id = 'a0000000-0000-4000-8000-000000000002'), null;
insert into fittap_test.results
select 'Move: gym A''s outage ticket stays with gym A and is not marked back online from gym B',
  t.gym_id = 'a0000000-0000-4000-8000-000000000001' and t.back_online_at is null, row_to_json(t)::text
from public.support_ticket t where t.ticket_id = (select v from fittap_test.vars where k = 'move_ticket')::uuid;

-- To repair and back, test gym to real gym, refusals.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_id    uuid := (select v from fittap_test.vars where k = 'move_id')::uuid;
  v_s     record;
  v_reply jsonb;
  v_other uuid;
begin
  perform public.admin_move_scanner(v_id, null, 'in_repair');
  select s.scanner_id, s.gym_id, s.hardware_status, s.is_default into v_s from public.scanner s where s.scanner_id = v_id;
  insert into fittap_test.results values ('Move: to repair means no gym and no default',
    v_s.gym_id is null and v_s.hardware_status = 'in_repair' and not v_s.is_default, concat_ws(' ', v_s.gym_id, v_s.hardware_status, v_s.is_default));

  v_reply := public.admin_move_scanner(v_id, 'a0000000-0000-4000-8000-000000000009', 'at_gym');
  select s.scanner_id, s.gym_id, s.hardware_status, s.is_default into v_s from public.scanner s where s.scanner_id = v_id;
  insert into fittap_test.results values ('Move: back from repair into a gym with no scanner: it becomes the default',
    v_s.gym_id = 'a0000000-0000-4000-8000-000000000009' and v_s.is_default and (v_reply ->> 'is_default')::boolean,
    v_reply::text);

  perform public.admin_move_scanner(v_id, 'a0000000-0000-4000-8000-000000000001', 'at_gym');
  select s.scanner_id, s.gym_id, s.hardware_status, s.is_default into v_s from public.scanner s where s.scanner_id = v_id;
  insert into fittap_test.results values ('Move: test gym to real gym (gym A keeps one default, the test gym has none left)',
    v_s.gym_id = 'a0000000-0000-4000-8000-000000000001'
      and (select count(*) from public.scanner s where s.gym_id = 'a0000000-0000-4000-8000-000000000001' and s.is_default) = 1
      and not exists (select 1 from public.scanner s where s.gym_id = 'a0000000-0000-4000-8000-000000000009' and s.is_default)
      and (select g.is_test from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000009')
      and not (select g.is_test from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000001'),
    concat_ws(' ', v_s.gym_id, v_s.hardware_status, v_s.is_default));

  begin
    perform public.admin_move_scanner(v_id, 'a0000000-0000-4000-8000-000000000001', 'at_gym');
    insert into fittap_test.results values ('Move: to where it already is is refused', false, 'it ran');
  exception when others then
    insert into fittap_test.results values ('Move: to where it already is is refused', sqlerrm = 'scanner_already_there', sqlerrm);
  end;
  begin
    perform public.admin_move_scanner(v_id, null, 'at_gym');
    insert into fittap_test.results values ('Move: "at a gym" without a gym is refused', false, 'it ran');
  exception when others then
    insert into fittap_test.results values ('Move: "at a gym" without a gym is refused', sqlerrm = 'gym_required', sqlerrm);
  end;

  v_other := (public.admin_register_scanner(null, 'Revoked box') ->> 'scanner_id')::uuid;
  perform public.admin_revoke_scanner(v_other);
  begin
    perform public.admin_move_scanner(v_other, 'a0000000-0000-4000-8000-000000000001', 'at_gym');
    insert into fittap_test.results values ('Move: a revoked scanner is refused', false, 'it ran');
  exception when others then
    insert into fittap_test.results values ('Move: a revoked scanner is refused', sqlerrm = 'scanner_not_found', sqlerrm);
  end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'move_id')::uuid, null, 'in_stock');
reset role;
set local role service_role;
insert into fittap_test.vars
select 'move_beat_stock', (public.scanner_heartbeat((select v from fittap_test.vars where k = 'move_hash'), '1.5.0'))::text;
reset role;
insert into fittap_test.results
select 'Move: in stock, the same token is refused until it is moved to a gym (screen: "Scanner revoked")',
  v::jsonb ->> 'error' = 'unauthorized', v
from fittap_test.vars where k = 'move_beat_stock';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.admin_move_scanner((select v from fittap_test.vars where k = 'move_id')::uuid, null, 'in_stock');
  insert into fittap_test.results values ('Move: an owner cannot move a scanner', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Move: an owner cannot move a scanner', sqlstate = '42501', sqlerrm);
end $$;
reset role;
-- Wi-Fi list (rule 2): the scanner may already hold the old gym's newest list
-- without having reported it. "Wifi box" last reported 7 while gym A is at 9
-- and gym B at 8: without counting gym A's 9, gym B would become 9 and the
-- scanner would keep gym A's list.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_reply jsonb;
begin
  v_reply := public.admin_register_scanner(null, 'Wifi box');
  insert into fittap_test.vars values
    ('wifi_id', v_reply ->> 'scanner_id'),
    ('wifi_hash', encode(extensions.digest(v_reply ->> 'token', 'sha256'), 'hex'));
  perform public.admin_move_scanner((v_reply ->> 'scanner_id')::uuid, 'a0000000-0000-4000-8000-000000000001', 'at_gym');
end $$;
reset role;
update public.gym set wifi_version = 9 where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.gym set wifi_version = 8 where gym_id = 'a0000000-0000-4000-8000-000000000002';
update public.scanner set wifi_version_applied = 7
where scanner_id = (select v from fittap_test.vars where k = 'wifi_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'wifi_id')::uuid,
                                 'a0000000-0000-4000-8000-000000000002', 'at_gym');
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Move: gym A to B: the scanner counts as holding gym A''s newest list (9) and gym B goes above it',
  s.wifi_version_applied = 9 and g.wifi_version = 10,
  'scanner ' || coalesce(s.wifi_version_applied::text, 'null') || ', gym B ' || g.wifi_version
from public.scanner s, public.gym g
where s.scanner_id = (select v from fittap_test.vars where k = 'wifi_id')::uuid
  and g.gym_id = 'a0000000-0000-4000-8000-000000000002';
set local role service_role;
insert into fittap_test.vars
select 'wifi_beat_b', (public.scanner_heartbeat((select v from fittap_test.vars where k = 'wifi_hash'), '1.5.0',
                                                '{"wifi_version": 9}'::jsonb))::text;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Move: gym A to B: a scanner holding gym A''s list 9 gets a new number, so it fetches gym B''s list',
  (v::jsonb ->> 'wifi_version')::integer = 10, v
from fittap_test.vars where k = 'wifi_beat_b';

-- Gym A to stock to gym B: the move to stock keeps gym A's number on the
-- scanner, because in stock there is no gym to compare with.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'wifi_id')::uuid,
                                 'a0000000-0000-4000-8000-000000000001', 'at_gym');
reset role;
update public.gym set wifi_version = 12 where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.gym set wifi_version = 11 where gym_id = 'a0000000-0000-4000-8000-000000000002';
update public.scanner set wifi_version_applied = 7
where scanner_id = (select v from fittap_test.vars where k = 'wifi_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'wifi_id')::uuid, null, 'in_stock');
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Move: gym A to stock: the scanner keeps gym A''s newest number (12) while in stock',
  s.gym_id is null and s.hardware_status = 'in_stock' and s.wifi_version_applied = 12,
  concat_ws(' ', s.hardware_status, s.wifi_version_applied)
from public.scanner s where s.scanner_id = (select v from fittap_test.vars where k = 'wifi_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_move_scanner((select v from fittap_test.vars where k = 'wifi_id')::uuid,
                                 'a0000000-0000-4000-8000-000000000002', 'at_gym');
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Move: gym A to stock to gym B: gym B goes above gym A''s 12, so the scanner fetches gym B''s list',
  g.wifi_version = 13, 'gym B ' || g.wifi_version
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000002';

insert into fittap_test.results
select 'Move: every move is in the audit log (gym A, gym B, the test gym)',
  (select count(*) from public.audit_log a where a.action = 'scanner_moved'
     and a.gym_id in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
                      'a0000000-0000-4000-8000-000000000009')) >= 5, null;

-- ---------- Fees (C9): the admin changes a gym's fees ----------
-- Gym A: setup fee paid, one subscription payment of 1,500 already made.
-- Gym B: setup fee not paid yet.
update public.gym set monthly_fee_centavos = 150000, setup_fee_centavos = 150000, setup_fee_paid_at = now(),
  billing_cycle = 'monthly'
where gym_id = 'a0000000-0000-4000-8000-000000000001';
update public.gym set monthly_fee_centavos = 150000, setup_fee_centavos = 150000, setup_fee_paid_at = null
where gym_id = 'a0000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_record_gym_payment('a0000000-0000-4000-8000-000000000001', 'subscription', 150000, 'cash', null);
reset role;
insert into fittap_test.vars
select 'fees_audit_before', count(*)::text from public.audit_log a where a.action = 'fees_changed';

-- Owner and staff are refused.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 100, 150000);
  insert into fittap_test.results values ('Fees: an owner cannot change the fees', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Fees: an owner cannot change the fees', sqlstate = '42501', sqlerrm);
end $$;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 100, 150000);
  insert into fittap_test.results values ('Fees: staff cannot change the fees', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Fees: staff cannot change the fees', sqlstate = '42501', sqlerrm);
end $$;
reset role;
set local role anon;
do $$
begin
  perform public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 100, 150000);
  insert into fittap_test.results values ('Fees: a visitor without login cannot call it', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Fees: a visitor without login cannot call it', sqlstate = '42501', sqlerrm);
end $$;
reset role;

-- Same limits as Approve > A new gym: both fees above zero.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
do $$
declare
  v_case record;
  v_ok   boolean := true;
  v_seen text := '';
begin
  for v_case in select * from (values (0, 150000), (150000, 0), (-100, 150000), (null::integer, 150000), (150000, null::integer)) t(m, s) loop
    begin
      perform public.admin_set_fees('a0000000-0000-4000-8000-000000000002', v_case.m, v_case.s);
      v_ok := false;
      v_seen := v_seen || ' ran(' || coalesce(v_case.m::text, 'null') || ',' || coalesce(v_case.s::text, 'null') || ')';
    exception when others then
      if sqlerrm <> 'bad_fee' then v_ok := false; v_seen := v_seen || ' ' || sqlerrm; end if;
    end;
  end loop;
  insert into fittap_test.results values ('Fees: zero, negative or empty fees are refused (bad_fee)', v_ok, nullif(v_seen, ''));
end $$;
do $$
begin
  perform public.admin_set_fees('a0000000-0000-4000-8000-0000000000ff', 100000, 100000);
  insert into fittap_test.results values ('Fees: an unknown gym is refused', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Fees: an unknown gym is refused', sqlerrm = 'gym_not_found', sqlerrm);
end $$;

-- Setup fee paid: it cannot change; the monthly fee can.
do $$
begin
  perform public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 150000, 200000);
  insert into fittap_test.results values ('Fees: a paid setup fee cannot change', false, 'it ran');
exception when others then
  insert into fittap_test.results values ('Fees: a paid setup fee cannot change', sqlerrm = 'setup_fee_paid', sqlerrm);
end $$;
select public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 180000, 150000);
-- Gym B's setup fee is not paid: both can change.
select public.admin_set_fees('a0000000-0000-4000-8000-000000000002', 120000, 99900);
reset role;

insert into fittap_test.results (name, passed, detail)
select 'Fees: gym A gets the new monthly fee and keeps its paid setup fee',
  g.monthly_fee_centavos = 180000 and g.setup_fee_centavos = 150000,
  g.monthly_fee_centavos || ' / ' || g.setup_fee_centavos
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000001';
insert into fittap_test.results (name, passed, detail)
select 'Fees: the payment made before keeps its amount (1,500)',
  bool_and(p.amount_centavos = 150000) and count(*) >= 1, string_agg(p.amount_centavos::text, ',')
from public.gym_payment p where p.gym_id = 'a0000000-0000-4000-8000-000000000001' and p.kind = 'subscription';
insert into fittap_test.results (name, passed, detail)
select 'Fees: the next payment uses the new fee (1,800)',
  public.gym_cycle_price(g) = 180000, public.gym_cycle_price(g)::text
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000001';
insert into fittap_test.results (name, passed, detail)
select 'Fees: an unpaid setup fee can change (gym B)',
  g.monthly_fee_centavos = 120000 and g.setup_fee_centavos = 99900,
  g.monthly_fee_centavos || ' / ' || g.setup_fee_centavos
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000002';

-- The same amounts again: no change and no audit line.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.admin_set_fees('a0000000-0000-4000-8000-000000000001', 180000, 150000);
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Fees: each change is in the audit log with the old and new amounts (2 lines, none for no change)',
  count(*) = (select v::integer from fittap_test.vars where k = 'fees_audit_before') + 2
  and bool_and(a.detail like '% to %') and bool_and(a.actor_user_id = 'b0000000-0000-4000-8000-000000000005'),
  string_agg(a.detail, ' | ')
from public.audit_log a where a.action = 'fees_changed';

-- ---------- Walk-in price and receipt pictures (migration 20261226000000) ----------
reset role;
-- Finished uploads (files made by the browser). A = gym A, B = gym B.
insert into storage.objects (bucket_id, name) values
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-w1.jpg'),
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-renew.jpg'),
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-reg.jpg'),
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-old.jpg'),
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-unused.jpg'),
  ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000002/fittap-test-b.jpg');

insert into fittap_test.results (name, passed, detail)
select 'Receipts: the bucket is private, JPEG/PNG, 500 KB',
  not b.public and b.file_size_limit = 512000 and b.allowed_mime_types @> array['image/jpeg', 'image/png']
  and cardinality(b.allowed_mime_types) = 2, b.file_size_limit::text
from storage.buckets b where b.id = 'member-payment-proofs';
insert into fittap_test.results (name, passed, detail)
select 'Receipts: one version of each payment function (old ones dropped)',
  count(*) = 3, string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ' | ')
from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('register_member', 'renew_membership', 'record_walk_in');
insert into fittap_test.results (name, passed, detail)
select 'Receipts: anon cannot run the new functions',
  not has_function_privilege('anon', 'public.set_walk_in_price(integer)', 'execute')
  and not has_function_privilege('anon', 'public.record_walk_in(text, integer, text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.delete_old_payment_proofs()', 'execute')
  and not has_function_privilege('authenticated', 'public.checked_proof_path(text, uuid)', 'execute'), null;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

do $$
declare
  v_row public.walk_in;
begin
  v_row := public.record_walk_in('Pic Only', 10000, 'gcash', null,
    'a0000000-0000-4000-8000-000000000001/fittap-test-w1.jpg');
  insert into fittap_test.results values ('Receipts: GCash with a picture only is saved',
    v_row.proof_path = 'a0000000-0000-4000-8000-000000000001/fittap-test-w1.jpg' and v_row.reference_no is null,
    v_row.proof_path);
end $$;
do $$
declare
  v_row public.walk_in;
begin
  v_row := public.record_walk_in('Ref Only', 10000, 'maya', ' 1234 5678 ');
  insert into fittap_test.results values ('Receipts: Maya with a reference number only is saved (old call still works)',
    v_row.reference_no = '1234 5678' and v_row.proof_path is null, v_row.reference_no);
end $$;
do $$
begin
  perform public.record_walk_in('Neither', 10000, 'gcash', '  ', null);
  insert into fittap_test.results values ('Receipts: GCash with neither is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Receipts: GCash with neither is refused',
    sqlerrm = 'proof_or_reference_required', sqlerrm);
end $$;
do $$
declare
  v_row public.walk_in;
begin
  v_row := public.record_walk_in('Cash Guest', 10000, 'cash', null, null);
  insert into fittap_test.results values ('Receipts: cash needs neither', v_row.walkin_id is not null, null);
end $$;
do $$
begin
  perform public.record_walk_in('Other gym', 10000, 'gcash', null,
    'a0000000-0000-4000-8000-000000000002/fittap-test-b.jpg');
  insert into fittap_test.results values ('Receipts: a picture of another gym is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Receipts: a picture of another gym is refused', sqlerrm = 'bad_proof_path', sqlerrm);
end $$;
do $$
begin
  perform public.record_walk_in('Made up', 10000, 'gcash', null,
    'a0000000-0000-4000-8000-000000000001/not-uploaded.jpg');
  insert into fittap_test.results values ('Receipts: a picture that was never uploaded is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Receipts: a picture that was never uploaded is refused', sqlerrm = 'bad_proof_path', sqlerrm);
end $$;
do $$
declare
  v_ms public.membership;
  v_p  public.payment;
begin
  v_ms := public.renew_membership('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
    100000, 'gcash', null, 'a0000000-0000-4000-8000-000000000001/fittap-test-renew.jpg');
  select * into v_p from public.payment where membership_id = v_ms.membership_id;
  insert into fittap_test.results values ('Receipts: a renewal with a picture only is saved',
    v_p.proof_path = 'a0000000-0000-4000-8000-000000000001/fittap-test-renew.jpg', v_p.proof_path);
end $$;
do $$
begin
  perform public.renew_membership('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
    100000, 'maya', '', null);
  insert into fittap_test.results values ('Receipts: a renewal with neither is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Receipts: a renewal with neither is refused',
    sqlerrm = 'proof_or_reference_required', sqlerrm);
end $$;
do $$
declare
  v_member uuid;
  v_p      public.payment;
begin
  v_member := public.register_member('Proof Tester', '0917 000 0077', null,
    'a0000000-0000-4000-8000-000000000001/proof.jpg', 'test',
    'c0000000-0000-4000-8000-000000000001', 'gcash', null, false,
    'a0000000-0000-4000-8000-000000000001/fittap-test-reg.jpg');
  insert into fittap_test.vars values ('proof_member', v_member::text);
  select p.* into v_p from public.payment p join public.membership ms on ms.membership_id = p.membership_id
  where ms.member_id = v_member;
  insert into fittap_test.results values ('Receipts: a new member with a picture only is saved',
    v_p.proof_path = 'a0000000-0000-4000-8000-000000000001/fittap-test-reg.jpg', v_p.proof_path);
end $$;
do $$
begin
  perform public.register_member('No Proof', '0917 000 0078', null,
    'a0000000-0000-4000-8000-000000000001/np.jpg', 'test',
    'c0000000-0000-4000-8000-000000000001', 'gcash', null, false, null);
  insert into fittap_test.results values ('Receipts: a new member paid by GCash with neither is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Receipts: a new member paid by GCash with neither is refused',
    sqlerrm = 'proof_or_reference_required', sqlerrm);
end $$;

insert into fittap_test.results (name, passed, detail)
select 'Receipts: the owner can open their gym''s pictures', count(*) = 5, count(*) || ' visible'
from storage.objects where bucket_id = 'member-payment-proofs';
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the owner''s cash report gives the picture path',
  exists (select 1 from jsonb_array_elements(r -> 'items') i
          where i ->> 'proof_path' = 'a0000000-0000-4000-8000-000000000001/fittap-test-w1.jpg'
            and (i ->> 'has_proof')::boolean)
  and exists (select 1 from jsonb_array_elements(r -> 'items') i
              where i ->> 'name' = 'Ref Only' and not (i ->> 'has_proof')::boolean), null
from (select public.cash_day_report(public.manila_today()) as r) x;
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the CSV export says Picture yes/no (never the path)',
  exists (select 1 from jsonb_array_elements(r -> 'rows') i where i ->> 'name' = 'Pic Only' and i ->> 'picture' = 'yes')
  and exists (select 1 from jsonb_array_elements(r -> 'rows') i where i ->> 'name' = 'Ref Only' and i ->> 'picture' = 'no')
  and position('fittap-test-w1' in r::text) = 0, null
from (select public.export_gym_data('payments', public.manila_today(), public.manila_today()) as r) x;

-- Walk-in price.
do $$
begin
  perform public.set_walk_in_price(0);
  insert into fittap_test.results values ('Walk-in price: zero is refused', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Walk-in price: zero is refused', sqlerrm = 'bad_price', sqlerrm);
end $$;
select public.set_walk_in_price(15000);
insert into fittap_test.results (name, passed, detail)
select 'Walk-in price: the owner changes it', g.walk_in_default_centavos = 15000, g.walk_in_default_centavos::text
from public.gym g where g.gym_id = 'a0000000-0000-4000-8000-000000000001';

-- Staff A: uploads and saves, but cannot open; cannot change the price.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare
  v_row public.walk_in;
begin
  insert into storage.objects (bucket_id, name)
  values ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000001/fittap-test-staff.jpg');
  v_row := public.record_walk_in('Staff Pic', 10000, 'gcash', null,
    'a0000000-0000-4000-8000-000000000001/fittap-test-staff.jpg');
  insert into fittap_test.results values ('Receipts: staff can upload a picture and save the walk-in',
    v_row.proof_path is not null, v_row.proof_path);
exception when others then
  insert into fittap_test.results values ('Receipts: staff can upload a picture and save the walk-in', false, sqlerrm);
end $$;
do $$
begin
  insert into storage.objects (bucket_id, name)
  values ('member-payment-proofs', 'a0000000-0000-4000-8000-000000000002/fittap-test-staff-b.jpg');
  insert into fittap_test.results values ('Receipts: staff cannot upload into another gym''s folder', false, 'the upload was accepted');
exception when others then
  insert into fittap_test.results values ('Receipts: staff cannot upload into another gym''s folder', sqlstate = '42501', sqlerrm);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Receipts: staff cannot open the pictures (not even their own upload)', count(*) = 0, count(*) || ' visible'
from storage.objects where bucket_id = 'member-payment-proofs';
insert into fittap_test.results (name, passed, detail)
select 'Receipts: staff''s cash report says "picture added" without the path',
  exists (select 1 from jsonb_array_elements(r -> 'items') i
          where i ->> 'name' = 'Staff Pic' and (i ->> 'has_proof')::boolean and i -> 'proof_path' = 'null'::jsonb)
  and position('fittap-test' in r::text) = 0, null
from (select public.cash_day_report(public.manila_today()) as r) x;
do $$
begin
  perform public.set_walk_in_price(20000);
  insert into fittap_test.results values ('Walk-in price: staff cannot change it', false, 'it was saved');
exception when others then
  insert into fittap_test.results values ('Walk-in price: staff cannot change it', sqlstate = '42501', sqlerrm);
end $$;

-- Owner B, the admin (also in View as gym) and anon cannot open gym A's pictures.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Receipts: another gym''s owner cannot open them', count(*) = 0, count(*) || ' visible'
from storage.objects where bucket_id = 'member-payment-proofs' and name like 'a0000000-0000-4000-8000-000000000001/%';
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the FitTap admin cannot open them', count(*) = 0, count(*) || ' visible'
from storage.objects where bucket_id = 'member-payment-proofs';
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the admin''s View as gym cash report has no picture paths',
  position('fittap-test' in r::text) = 0
  and exists (select 1 from jsonb_array_elements(r -> 'items') i where (i ->> 'has_proof')::boolean), null
from (select public.cash_day_report(public.manila_today(), 'a0000000-0000-4000-8000-000000000001') as r) x;
reset role;
set local role anon;
do $$
declare
  v_n integer;
begin
  select count(*) into v_n from storage.objects where bucket_id = 'member-payment-proofs';
  insert into fittap_test.results values ('Receipts: anon cannot open them', v_n = 0, v_n || ' visible');
exception when others then
  insert into fittap_test.results values ('Receipts: anon cannot open them', sqlstate = '42501', sqlerrm);
end $$;
reset role;

insert into fittap_test.results (name, passed, detail)
select 'Walk-in price: the change is in the gym log (old to new)', count(*) = 1, string_agg(detail, ' | ')
from public.gym_audit_log where action = 'walk_in_price_changed' and detail like '% to %';

-- The table rule: GCash/Maya without number and without picture cannot exist.
do $$
begin
  update public.walk_in set proof_path = null where guest_name = 'Pic Only';
  insert into fittap_test.results values ('Receipts: the table refuses GCash without number and picture', false, 'it was changed');
exception when others then
  insert into fittap_test.results values ('Receipts: the table refuses GCash without number and picture', sqlstate = '23514', sqlerrm);
end $$;

-- 90 days: an old GCash payment with a picture and no number.
insert into public.payment (gym_id, membership_id, amount_centavos, method, reference_no, proof_path, paid_at) values
  ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000003', 100000, 'gcash', null,
   'a0000000-0000-4000-8000-000000000001/fittap-test-old.jpg', now() - interval '91 days');
do $$
declare
  v_n integer;
begin
  v_n := public.delete_old_payment_proofs();
  insert into fittap_test.results values ('Receipts 90 days: one old picture is deleted', v_n = 1, v_n::text);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Receipts 90 days: the payment stays, marked "picture deleted" (no reference number)',
  count(*) = 1 and bool_and(p.proof_path is null and p.proof_deleted_at is not null and p.reference_no is null), count(*)::text
from public.payment p
where p.membership_id = 'e0000000-0000-4000-8000-000000000003' and p.method = 'gcash';
insert into fittap_test.results (name, passed, detail)
select 'Receipts 90 days: the file is on the cleanup list, newer pictures stay',
  exists (select 1 from public.storage_cleanup c where c.bucket = 'member-payment-proofs'
          and c.path = 'a0000000-0000-4000-8000-000000000001/fittap-test-old.jpg')
  and exists (select 1 from public.walk_in w where w.proof_path = 'a0000000-0000-4000-8000-000000000001/fittap-test-w1.jpg'), null;

-- Cleanup sweep: used pictures stay, the unused upload goes.
update storage.objects set created_at = now() - interval '2 days'
where bucket_id = 'member-payment-proofs' and name like '%fittap-test-%';
select public.queue_orphan_files();
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the cleanup sweep keeps used pictures and lists the unused one',
  bool_or(c.path like '%fittap-test-unused.jpg')
  and not bool_or(c.path like '%fittap-test-w1.jpg' or c.path like '%fittap-test-renew.jpg'
                  or c.path like '%fittap-test-reg.jpg' or c.path like '%fittap-test-staff.jpg'),
  string_agg(c.path, ' | ')
from public.storage_cleanup c where c.bucket = 'member-payment-proofs';

-- Anonymizing a member deletes their receipt pictures.
select public.anonymize_member_row((select v from fittap_test.vars where k = 'proof_member')::uuid, null, null);
insert into fittap_test.results (name, passed, detail)
select 'Receipts: anonymizing a member deletes their pictures (payment stays)',
  count(*) = 1 and bool_and(p.proof_path is null and p.proof_deleted_at is not null)
  and exists (select 1 from public.storage_cleanup c where c.bucket = 'member-payment-proofs'
              and c.path = 'a0000000-0000-4000-8000-000000000001/fittap-test-reg.jpg'), count(*)::text
from public.payment p join public.membership ms on ms.membership_id = p.membership_id
where ms.member_id = (select v from fittap_test.vars where k = 'proof_member')::uuid;
insert into fittap_test.results (name, passed, detail)
select 'Receipts: the 90-day job runs every day', count(*) = 1, max(schedule)
from cron.job where jobname = 'fittap-payment-proofs-90-days';

-- ---------- Billing between FitTap and the gyms (migration 20261227000000) ----------
-- The dates are played with set_config('fittap.today', ...): only a direct
-- database session may do that (see billing_today()). D = 2027-03-10.
reset role;
select set_config('request.jwt.claims', '', true);
update public.notify_setting set auto_pause = true, email_owners = true, notify_email = 'fittap-test-admin@example.com',
                                 notify_paused = false;

-- Gyms G01..G24 (monthly ₱599 unless said), owners for some of them.
insert into public.gym (gym_id, gym_name, slug, status, monthly_fee_centavos, next_due_date, billing_cycle)
select ('a1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'Bill Gym ' || n,
       'fittap-test-bill-' || n, 'active', 59900, date '2027-03-10', 'monthly'
from generate_series(1, 24) n;
insert into auth.users (id, email, aud, role)
select ('b1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
       'fittap-test-bill-owner-' || n || '@example.com', 'authenticated', 'authenticated'
from generate_series(1, 24) n;
insert into public.app_user (user_id, gym_id, role, display_name, email)
select ('b1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
       ('a1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'owner', 'Bill Owner ' || n,
       'fittap-test-bill-owner-' || n || '@example.com'
from generate_series(1, 24) n;
-- A staff member at G01 (must never see the bill).
insert into auth.users (id, email, aud, role) values
  ('b1000000-0000-4000-8000-000000000099', 'fittap-test-bill-staff@example.com', 'authenticated', 'authenticated');
insert into public.app_user (user_id, gym_id, role, display_name, email) values
  ('b1000000-0000-4000-8000-000000000099', 'a1000000-0000-4000-8000-000000000001', 'staff', 'Bill Staff',
   'fittap-test-bill-staff@example.com');

create function fittap_test.g(n integer) returns uuid language sql immutable as $$
  select ('a1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
create function fittap_test.o(n integer) returns uuid language sql immutable as $$
  select ('b1000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
create function fittap_test.d(k integer) returns date language sql immutable as $$
  select date '2027-03-10' + k $$;
create function fittap_test.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"' || p || '","role":"authenticated"}', true) $$;
create function fittap_test.on_day(p date) returns void language sql as $$
  select set_config('fittap.today', p::text, true) $$;
-- Runs the 8:00 AM job for each day (only for the gyms in p_gyms; the
-- others are made "lost" for the run and back afterwards).
create function fittap_test.run_days(p_from date, p_to date, p_gyms uuid[]) returns void language plpgsql as $$
declare
  v_day date;
begin
  insert into public.gym_loss (gym_id, left_on, reason)
  select g.gym_id, date '2027-01-01', 'fittap-test-hide' from public.gym g
  where not g.gym_id = any (p_gyms) and not exists (select 1 from public.gym_loss l where l.gym_id = g.gym_id);
  for v_day in select generate_series(p_from, p_to, interval '1 day')::date loop
    perform set_config('fittap.today', v_day::text, true);
    perform public.billing_daily(v_day);
  end loop;
  delete from public.gym_loss l where l.reason = 'fittap-test-hide';
end $$;
create function fittap_test.stages(p_gym uuid) returns text language sql as $$
  select coalesce(string_agg(n.stage || '@' || (n.sent_on - date '2027-03-10'), ',' order by n.sent_on, n.stage), '')
  from public.billing_notice n where n.gym_id = p_gym $$;
create function fittap_test.gym(p uuid) returns public.gym language sql as $$
  select * from public.gym where gym_id = p $$;

-- ---- The ONE stop date ----
insert into fittap_test.results (name, passed, detail)
select 'Billing: grace not used yet: the stop date is D+8 (kept in gym.stop_date)',
  g.stop_date = fittap_test.d(8) and public.gym_stop_date(g) = fittap_test.d(8), g.stop_date::text
from public.gym g where g.gym_id = fittap_test.g(1);
update public.gym set grace_used_for = date '2027-01-10' where gym_id = fittap_test.g(4);
insert into fittap_test.results (name, passed, detail)
select 'Billing: grace used for an earlier due date: the stop date is D+1',
  g.stop_date = fittap_test.d(1), g.stop_date::text from public.gym g where g.gym_id = fittap_test.g(4);
insert into fittap_test.results (name, passed, detail)
select 'Billing: the due date''s day is kept (Jan 31, Feb 28, Mar 31; yearly Feb 29 to Feb 28)',
  public.add_billing_cycle(date '2027-01-31', 'monthly', 31) = date '2027-02-28'
  and public.add_billing_cycle(date '2027-02-28', 'monthly', 31) = date '2027-03-31'
  and public.add_billing_cycle(date '2028-02-29', 'annual', 29) = date '2029-02-28'
  and public.add_billing_cycle(date '2027-12-15', 'monthly', 15) = date '2028-01-15', null;

-- ---- 1. First time late: 7 days of grace, 30 days before to 10 days after ----
select fittap_test.run_days(fittap_test.d(-30), fittap_test.d(10), array[fittap_test.g(1)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing first late: reminders 7, 3, 1 days before and on D, then D+1, D+4, D+7 (last day), paused D+8',
  fittap_test.stages(fittap_test.g(1)) = 'before-7@-7,before-3@-3,before-1@-1,due@0,late-1@1,late-4@4,last-2027-03-18@7,stops-tomorrow-2027-03-18@7,paused-2027-03-18@8',
  fittap_test.stages(fittap_test.g(1));
insert into fittap_test.results (name, passed, detail)
select 'Billing first late: grace_used_for = D, paused on D+8 (status suspended, scanner not revoked)',
  g.grace_used_for = fittap_test.d(0) and g.status = 'suspended' and g.paused_on = fittap_test.d(8), g.status || ' ' || g.paused_on
from public.gym g where g.gym_id = fittap_test.g(1);
insert into fittap_test.results (name, passed, detail)
select 'Billing first late: the owner got the late text with the stop date',
  exists (select 1 from public.notification n where n.user_id = fittap_test.o(1) and n.kind = 'bill_late'
          and n.body = 'Payment is late. This is your only grace period. The scanner stops on Mar 18, 2027.')
  and exists (select 1 from public.notification n where n.user_id = fittap_test.o(1) and n.title = 'Last day to pay FitTap'
          and n.body like '%Today is the last day%Mar 18, 2027 at 8:00 AM.'), null;
insert into fittap_test.results (name, passed, detail)
select 'Billing first late: each owner message is one bell and one email to the owner (none to staff)',
  (select count(*) from public.notification n where n.user_id = fittap_test.o(1) and n.kind like 'bill_%') = 8
  and (select count(*) from public.email_outbox e where e.gym_id = fittap_test.g(1) and e.audience = 'owner') = 8
  and not exists (select 1 from public.notification n where n.user_id = 'b1000000-0000-4000-8000-000000000099' and n.kind like 'bill_%'),
  (select count(*) from public.notification n where n.user_id = fittap_test.o(1) and n.kind like 'bill_%')::text;
insert into fittap_test.results (name, passed, detail)
select 'Billing: the admin gets "stops tomorrow" (bell and email) and "is paused"',
  exists (select 1 from public.notification n where n.user_id = 'b0000000-0000-4000-8000-000000000005'
          and n.title = 'Bill Gym 1 stops tomorrow' and n.body like 'Already paid? Record it.%')
  and exists (select 1 from public.email_outbox e where e.kind = 'bill_stops_tomorrow' and e.gym_id = fittap_test.g(1) and e.audience = 'admin')
  and exists (select 1 from public.email_outbox e where e.kind = 'bill_gym_paused' and e.gym_id = fittap_test.g(1) and e.audience = 'admin'), null;
insert into fittap_test.results (name, passed, detail)
select 'Billing: the pause is in the audit log; the paused bell no longer says the scanners still work',
  exists (select 1 from public.audit_log a where a.gym_id = fittap_test.g(1) and a.action = 'gym_paused')
  and exists (select 1 from public.audit_log a where a.gym_id = fittap_test.g(1) and a.action = 'grace_used')
  and exists (select 1 from public.notification n where n.user_id = 'b1000000-0000-4000-8000-000000000099'
              and n.kind = 'gym_suspended' and n.body not like '%still work%'), null;
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: amount, due date and stop date, a link to the FitTap plan page, no member data',
  bool_and(e.body_text like '%Amount: PHP 599.00%' and e.body_text like '%Due date: Mar 10, 2027%' and e.link = '/plan'
           and e.body_text like '%Gym: Bill Gym 1%' and e.body_text not like '%Test%'), count(*)::text
from public.email_outbox e where e.gym_id = fittap_test.g(1) and e.audience = 'owner' and e.kind in ('bill_reminder', 'bill_late');

-- ---- 2. The job runs twice: nothing goes out twice ----
select fittap_test.run_days(fittap_test.d(-8), fittap_test.d(2), array[fittap_test.g(2)]);
select fittap_test.run_days(fittap_test.d(-8), fittap_test.d(2), array[fittap_test.g(2)]);
select fittap_test.run_days(fittap_test.d(2), fittap_test.d(2), array[fittap_test.g(2)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: the job running twice sends each reminder once',
  fittap_test.stages(fittap_test.g(2)) = 'before-7@-7,before-3@-3,before-1@-1,due@0,late-1@1'
  and (select count(*) from public.notification n where n.user_id = fittap_test.o(2) and n.kind like 'bill_%') = 5
  and (select count(*) from public.email_outbox e where e.gym_id = fittap_test.g(2)) = 5,
  fittap_test.stages(fittap_test.g(2));

-- ---- 3. The job misses days: the latest message goes out on the next run ----
select fittap_test.run_days(fittap_test.d(-8), fittap_test.d(-4), array[fittap_test.g(3)]);
select fittap_test.run_days(fittap_test.d(-2), fittap_test.d(6), array[fittap_test.g(3)]);
select fittap_test.run_days(fittap_test.d(8), fittap_test.d(9), array[fittap_test.g(3)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a missed day (D-3, D+7) still sends the 3-day reminder (on D-2); the pause still comes on D+8',
  fittap_test.stages(fittap_test.g(3)) = 'before-7@-7,before-3@-2,before-1@-1,due@0,late-1@1,late-4@4,paused-2027-03-18@8'
  and (fittap_test.gym(fittap_test.g(3))).paused_on = fittap_test.d(8),
  fittap_test.stages(fittap_test.g(3));

-- ---- 4. Second time late: no grace ----
select fittap_test.run_days(fittap_test.d(-30), fittap_test.d(3), array[fittap_test.g(4)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing second late: no grace, the admin warning on D, paused on D+1, no late messages',
  fittap_test.stages(fittap_test.g(4)) = 'before-7@-7,before-3@-3,before-1@-1,due@0,stops-tomorrow-2027-03-11@0,paused-2027-03-11@1',
  fittap_test.stages(fittap_test.g(4));
insert into fittap_test.results (name, passed, detail)
select 'Billing second late: 3 days before, 1 day before and on D say the grace period is used',
  count(*) = 3 and bool_and(n.body = 'Your grace period is used. If this isn''t paid on Mar 10, 2027, the scanner stops on Mar 11, 2027 at 8:00 AM.'),
  count(*)::text || ' ' || min(n.body)
from public.notification n where n.user_id = fittap_test.o(4) and n.kind = 'bill_reminder'
  and n.dedupe_key in ('bill-2027-03-10-before-3', 'bill-2027-03-10-before-1', 'bill-2027-03-10-due');
insert into fittap_test.results (name, passed, detail)
select 'Billing second late: the 7-day reminder is the normal one',
  exists (select 1 from public.notification n where n.user_id = fittap_test.o(4) and n.dedupe_key = 'bill-2027-03-10-before-7'
          and n.body = 'Please pay PHP 599.00 by Mar 10, 2027. Thank you!'), null;

-- ---- 5. The grace week given back ----
update public.gym set grace_used_for = date '2027-01-10' where gym_id = fittap_test.g(5);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
do $$
begin
  perform public.admin_reset_grace(fittap_test.g(5), '  ');
  insert into fittap_test.results values ('Billing: giving the grace back needs a reason', false, 'it was allowed');
exception when others then
  insert into fittap_test.results values ('Billing: giving the grace back needs a reason', sqlerrm = 'reason_required', sqlerrm);
end $$;
do $$
begin
  perform public.admin_reset_grace(fittap_test.g(6), 'x');
  insert into fittap_test.results values ('Billing: an unused grace cannot be given back', false, 'it was allowed');
exception when others then
  insert into fittap_test.results values ('Billing: an unused grace cannot be given back', sqlerrm = 'grace_not_used', sqlerrm);
end $$;
select public.admin_reset_grace(fittap_test.g(5), 'Bank was down');
reset role;
select set_config('request.jwt.claims', '', true);
select fittap_test.run_days(fittap_test.d(-1), fittap_test.d(9), array[fittap_test.g(5)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: grace given back: stop date D+8 again, paused on D+8, in the audit log',
  (fittap_test.gym(fittap_test.g(5))).paused_on = fittap_test.d(8)
  and exists (select 1 from public.audit_log a where a.gym_id = fittap_test.g(5) and a.action = 'grace_given_back'
              and a.detail like '%Bank was down%'),
  fittap_test.stages(fittap_test.g(5));

-- ---- 6-9. Paying early, on D, in the grace week, while paused ----
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(-5));
select public.admin_record_gym_payment(fittap_test.g(6), 'subscription', 59900, 'gcash', 'REF-6');
select fittap_test.on_day(fittap_test.d(0));
select public.admin_record_gym_payment(fittap_test.g(7), 'subscription', 59900, 'cash', null);
select fittap_test.on_day(fittap_test.d(3));
reset role;
select set_config('request.jwt.claims', '', true);
select fittap_test.run_days(fittap_test.d(1), fittap_test.d(3), array[fittap_test.g(8)]);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select public.admin_record_gym_payment(fittap_test.g(8), 'subscription', 59900, 'maya', 'REF-8');
reset role;
select set_config('request.jwt.claims', '', true);
select fittap_test.run_days(fittap_test.d(-30), fittap_test.d(10), array[fittap_test.g(6), fittap_test.g(7), fittap_test.g(8)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: paying early keeps the day (due Apr 10) and is never paused; no late messages',
  g.next_due_date = date '2027-04-10' and g.status = 'active' and g.grace_used_for is null
  and fittap_test.stages(fittap_test.g(6)) = '',
  g.next_due_date || ' ' || fittap_test.stages(fittap_test.g(6))
from public.gym g where g.gym_id = fittap_test.g(6);
insert into fittap_test.results (name, passed, detail)
select 'Billing: paying on D: due Apr 10, grace not used',
  g.next_due_date = date '2027-04-10' and g.status = 'active' and g.grace_used_for is null, g.next_due_date::text
from public.gym g where g.gym_id = fittap_test.g(7);
insert into fittap_test.results (name, passed, detail)
select 'Billing: paying in the grace week: due Apr 10 (counted from D), grace used, next stop date Apr 11',
  g.next_due_date = date '2027-04-10' and g.grace_used_for = fittap_test.d(0) and g.stop_date = date '2027-04-11'
  and g.status = 'active', g.next_due_date || ' ' || g.stop_date
from public.gym g where g.gym_id = fittap_test.g(8);

-- A scanner, a member and a card at G09 for the tap tests.
insert into public.scanner (scanner_id, gym_id, scanner_name, token_hash, hardware_status, is_default) values
  ('f1000000-0000-4000-8000-000000000009', fittap_test.g(9), 'Bill door',
   encode(extensions.digest('test-token-bill-9', 'sha256'), 'hex'), 'at_gym', true);
insert into public.plan (plan_id, gym_id, plan_name, duration_days, price_centavos) values
  ('c1000000-0000-4000-8000-000000000009', fittap_test.g(9), 'Monthly', 30, 100000);
insert into public.member (member_id, gym_id, member_number, full_name, phone, photo_url, consent_at, consent_version) values
  ('d1000000-0000-4000-8000-000000000009', fittap_test.g(9), 1, 'Paid Member', '0917 000 1009',
   'a1000000-0000-4000-8000-000000000009/1.jpg', now(), 'test');
insert into public.membership (gym_id, member_id, plan_id, start_date, end_date, status) values
  (fittap_test.g(9), 'd1000000-0000-4000-8000-000000000009', 'c1000000-0000-4000-8000-000000000009',
   public.manila_today() - 1, public.manila_today() + 20, 'active');
insert into public.nfc_card (gym_id, member_id, card_uid, card_number, status) values
  (fittap_test.g(9), 'd1000000-0000-4000-8000-000000000009', '04B1B1B1B1B1B9', 'B-0009', 'active');

select fittap_test.run_days(fittap_test.d(-1), fittap_test.d(9), array[fittap_test.g(9)]);
set local role service_role;
do $$
declare
  v_hash  text := encode(extensions.digest('test-token-bill-9', 'sha256'), 'hex');
  v_reply jsonb;
  v_n     integer;
  v_beat  jsonb;
begin
  select count(*) into v_n from public.checkin c where c.gym_id = fittap_test.g(9);
  insert into public.link_request (gym_id, member_id, scanner_id, status, expires_at)
  values (fittap_test.g(9), 'd1000000-0000-4000-8000-000000000009', 'f1000000-0000-4000-8000-000000000009', 'pending',
          now() + interval '5 minutes');
  v_reply := public.scanner_tap(v_hash, '04B1B1B1B1B1B9');
  insert into fittap_test.results values ('Billing paused tap: allowed=false, reason "paused" (link mode refused too)',
    v_reply ->> 'mode' = 'checkin' and v_reply ->> 'allowed' = 'false' and v_reply ->> 'reason' = 'paused', v_reply::text);
  insert into fittap_test.results values ('Billing paused tap: no check-in saved, the link request stays open',
    (select count(*) from public.checkin c where c.gym_id = fittap_test.g(9)) = v_n
    and exists (select 1 from public.link_request l where l.gym_id = fittap_test.g(9) and l.status = 'pending'), null);
  update public.link_request l set status = 'cancelled' where l.gym_id = fittap_test.g(9);
  v_beat := public.scanner_heartbeat(v_hash, '1.6.0');
  insert into fittap_test.results values ('Billing paused: heartbeats keep working (scanner not revoked)',
    (v_beat ->> 'ok')::boolean and exists (select 1 from public.scanner s
      where s.scanner_id = 'f1000000-0000-4000-8000-000000000009' and s.status = 'active'), v_beat::text);
exception when others then
  insert into fittap_test.results values ('Billing paused tap', false, sqlerrm);
end $$;
reset role;
select set_config('request.jwt.claims', '', true);
-- Paused D+8 and D+9; paid on D+10: 3 paused days are not charged.
select fittap_test.as_user('b1000000-0000-4000-8000-000000000009');
set local role authenticated;
insert into fittap_test.results (name, passed, detail)
select 'Billing paused: the owner can still look members up', count(*) = 1, count(*)::text
from public.member where gym_id = fittap_test.g(9);
reset role;
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(10));
select public.admin_record_gym_payment(fittap_test.g(9), 'subscription', 59900, 'cash', null);
reset role;
select set_config('request.jwt.claims', '', true);
insert into fittap_test.results (name, passed, detail)
select 'Billing: paying while paused ends the pause; 3 paused days added (due Apr 13, not Apr 10)',
  g.status = 'active' and g.next_due_date = date '2027-04-13' and g.paused_on is null and g.paused_days_owed = 0
  and g.billing_day = 13, g.status || ' ' || g.next_due_date
from public.gym g where g.gym_id = fittap_test.g(9);
insert into fittap_test.results (name, passed, detail)
select 'Billing: the pause end is in the audit log and the owner is told',
  exists (select 1 from public.audit_log a where a.gym_id = fittap_test.g(9) and a.action = 'gym_reactivated')
  and exists (select 1 from public.notification n where n.user_id = fittap_test.o(9) and n.kind = 'gym_reactivated'), null;
set local role service_role;
do $$
declare
  v_reply jsonb;
begin
  v_reply := public.scanner_tap(encode(extensions.digest('test-token-bill-9', 'sha256'), 'hex'), '04B1B1B1B1B1B9');
  insert into fittap_test.results values ('Billing: after paying, the tap lets the member in again',
    v_reply ->> 'allowed' = 'true', v_reply::text);
end $$;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---- 10-13. Receipts: waiting, rejected, privacy ----
insert into storage.objects (bucket_id, name) values
  ('fittap-receipts', 'a1000000-0000-4000-8000-000000000010/r10.jpg'),
  ('fittap-receipts', 'a1000000-0000-4000-8000-000000000012/r12.jpg'),
  ('fittap-receipts', 'a1000000-0000-4000-8000-000000000013/r13.jpg');
update public.gym set grace_used_for = date '2027-01-10' where gym_id = fittap_test.g(11);
select fittap_test.on_day(fittap_test.d(0));
select fittap_test.as_user(fittap_test.o(10));
select public.owner_send_fittap_receipt('gcash', 'GC-10', 'a1000000-0000-4000-8000-000000000010/r10.jpg');
select fittap_test.as_user(fittap_test.o(11));
select public.owner_send_fittap_receipt('maya', 'MY-11', null);
select fittap_test.as_user(fittap_test.o(12));
select public.owner_send_fittap_receipt('gcash', null, 'a1000000-0000-4000-8000-000000000012/r12.jpg');
select fittap_test.on_day(fittap_test.d(-1));
select fittap_test.as_user(fittap_test.o(13));
select public.owner_send_fittap_receipt('gcash', 'GC-13', 'a1000000-0000-4000-8000-000000000013/r13.jpg');
do $$
begin
  perform public.owner_send_fittap_receipt('gcash', 'AGAIN', null);
  insert into fittap_test.results values ('Billing receipts: only one waiting at a time', false, 'a second was accepted');
exception when others then
  insert into fittap_test.results values ('Billing receipts: only one waiting at a time', sqlerrm = 'receipt_waiting', sqlerrm);
end $$;
select fittap_test.as_user(fittap_test.o(14));
do $$
begin
  perform public.owner_send_fittap_receipt('gcash', '  ', null);
  insert into fittap_test.results values ('Billing receipts: a picture or a reference number is needed', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Billing receipts: a picture or a reference number is needed', sqlerrm = 'receipt_needs_proof', sqlerrm);
end $$;
do $$
begin
  perform public.owner_send_fittap_receipt('gcash', null, 'a1000000-0000-4000-8000-000000000010/r10.jpg');
  insert into fittap_test.results values ('Billing receipts: another gym''s picture cannot be used', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Billing receipts: another gym''s picture cannot be used', sqlerrm = 'bad_proof_path', sqlerrm);
end $$;
select fittap_test.as_user('b1000000-0000-4000-8000-000000000099');
do $$
begin
  perform public.owner_send_fittap_receipt('gcash', 'STAFF', null);
  insert into fittap_test.results values ('Billing receipts: staff cannot send one (owner only)', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Billing receipts: staff cannot send one (owner only)', sqlerrm = 'not_allowed', sqlerrm);
end $$;
reset role;
select set_config('request.jwt.claims', '', true);
insert into fittap_test.results (name, passed, detail)
select 'Billing receipts: the admin gets a bell and an email "receipt to check"; the gym log has it',
  (select count(*) from public.notification n where n.user_id = 'b0000000-0000-4000-8000-000000000005' and n.kind = 'receipt_to_check') = 4
  and (select count(*) from public.email_outbox e where e.kind = 'bill_receipt' and e.audience = 'admin' and e.gym_id::text like 'a1000000-%') = 4
  and (select count(*) from public.gym_audit_log l where l.action = 'fittap_receipt_sent' and l.gym_id::text like 'a1000000-%') = 4, null;

select fittap_test.run_days(fittap_test.d(1), fittap_test.d(5), array[fittap_test.g(10), fittap_test.g(11), fittap_test.g(12), fittap_test.g(13)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a receipt sent on D counts as on time: no grace used, no late messages',
  g.grace_used_for is null and fittap_test.stages(g.gym_id) = '', fittap_test.stages(g.gym_id)
from public.gym g where g.gym_id = fittap_test.g(10);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a waiting receipt holds the pause up to 3 days (no grace: stop D+1, paused D+4)',
  g.paused_on = fittap_test.d(4) and g.status = 'suspended', g.status || ' ' || coalesce(g.paused_on::text, '-')
from public.gym g where g.gym_id = fittap_test.g(11);
-- Confirm G10 on D+2... (done at D+5 here: the day does not matter for the due date)
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(5));
select public.admin_confirm_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(10)));
insert into fittap_test.results (name, passed, detail)
select 'Billing Confirm: the payment is recorded, the due date moves, the receipt is confirmed, the owner is told',
  g.next_due_date = date '2027-04-10' and g.grace_used_for is null
  and r.status = 'confirmed' and r.gym_payment_id is not null
  and exists (select 1 from public.gym_payment p where p.gym_payment_id = r.gym_payment_id and p.amount_centavos = 59900
              and p.reference_no = 'GC-10' and p.covers_due_date = fittap_test.d(0))
  and exists (select 1 from public.notification n where n.user_id = fittap_test.o(10) and n.kind = 'bill_confirmed'
              and n.body like '%Apr 10, 2027%')
  and exists (select 1 from public.email_outbox e where e.gym_id = fittap_test.g(10) and e.kind = 'bill_confirmed' and e.audience = 'owner'),
  g.next_due_date::text
from public.gym g join public.gym_receipt r on r.gym_id = g.gym_id where g.gym_id = fittap_test.g(10);
select public.admin_confirm_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(11)));
insert into fittap_test.results (name, passed, detail)
select 'Billing Confirm while paused: the pause ends in the same step (2 paused days added)',
  g.status = 'active' and g.next_due_date = date '2027-04-12', g.status || ' ' || g.next_due_date
from public.gym g where g.gym_id = fittap_test.g(11);
do $$
begin
  perform public.admin_confirm_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(10)));
  insert into fittap_test.results values ('Billing Confirm: a receipt cannot be confirmed twice', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing Confirm: a receipt cannot be confirmed twice', sqlerrm = 'receipt_not_waiting', sqlerrm);
end $$;
do $$
begin
  perform public.admin_reject_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(12)), '');
  insert into fittap_test.results values ('Billing Not received: needs a reason', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing Not received: needs a reason', sqlerrm = 'reason_required', sqlerrm);
end $$;
-- G13 (receipt D-1) rejected on D+2: the grace week counts, no pause yet.
select fittap_test.on_day(fittap_test.d(2));
select public.admin_reject_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(13)), 'No payment with this number');
insert into fittap_test.results (name, passed, detail)
select 'Billing Not received before the stop date: the grace week starts to count (stop D+8), owner told with the reason',
  g.grace_used_for = fittap_test.d(0) and g.status = 'active' and g.stop_date = fittap_test.d(8)
  and exists (select 1 from public.notification n where n.user_id = fittap_test.o(13) and n.kind = 'bill_rejected'
              and n.body = 'No payment with this number')
  and exists (select 1 from public.email_outbox e where e.gym_id = fittap_test.g(13) and e.kind = 'bill_rejected'
              and e.body_text like '%Reason: No payment with this number%'),
  g.status || ' ' || g.stop_date
from public.gym g where g.gym_id = fittap_test.g(13);
reset role;
select set_config('request.jwt.claims', '', true);
-- G12 (receipt on D) held past D+8; rejected on D+9: paused at once.
select fittap_test.run_days(fittap_test.d(6), fittap_test.d(9), array[fittap_test.g(12)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a waiting receipt holds the pause after the stop date (D+9: still active)',
  g.status = 'active', g.status from public.gym g where g.gym_id = fittap_test.g(12);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(9));
select public.admin_reject_gym_receipt((select receipt_id from public.gym_receipt where gym_id = fittap_test.g(12)), 'Not in our GCash');
insert into fittap_test.results (name, passed, detail)
select 'Billing Not received after the stop date: the pause starts at once',
  g.status = 'suspended' and g.paused_on = fittap_test.d(9) and g.grace_used_for = fittap_test.d(0),
  g.status || ' ' || coalesce(g.paused_on::text, '-')
from public.gym g where g.gym_id = fittap_test.g(12);

insert into storage.objects (bucket_id, name) values ('fittap-receipts', 'a1000000-0000-4000-8000-000000000001/r1.jpg');
select fittap_test.as_user(fittap_test.o(1));
do $$
begin
  perform public.owner_send_fittap_receipt('maya', 'MY-1', 'a1000000-0000-4000-8000-000000000001/r1.jpg');
  insert into fittap_test.results values ('Billing receipts: a paused gym''s owner can still send a receipt', true, null);
exception when others then
  insert into fittap_test.results values ('Billing receipts: a paused gym''s owner can still send a receipt', false, sqlerrm);
end $$;
-- Privacy of the bill and its pictures.
select fittap_test.as_user(fittap_test.o(13));
set local role authenticated;
insert into fittap_test.results (name, passed, detail)
select 'Billing privacy: the owner sees their own receipt and picture',
  (select count(*) from public.gym_receipt) = 1
  and (select count(*) from storage.objects where bucket_id = 'fittap-receipts') = 1, null;
select fittap_test.as_user('b1000000-0000-4000-8000-000000000099');
insert into fittap_test.results (name, passed, detail)
select 'Billing privacy: staff see no receipts, no receipt pictures and no FitTap payments',
  (select count(*) from public.gym_receipt) = 0
  and (select count(*) from storage.objects where bucket_id = 'fittap-receipts') = 0
  and (select count(*) from public.gym_payment) = 0, null;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('fittap-receipts', 'a1000000-0000-4000-8000-000000000001/staff.jpg');
  insert into fittap_test.results values ('Billing privacy: staff cannot upload a FitTap receipt', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Billing privacy: staff cannot upload a FitTap receipt', sqlstate = '42501', sqlerrm);
end $$;
select fittap_test.as_user(fittap_test.o(1));
do $$
begin
  insert into storage.objects (bucket_id, name) values ('fittap-receipts', 'a1000000-0000-4000-8000-000000000001/paused-owner.jpg');
  insert into fittap_test.results values ('Billing privacy: a paused gym''s owner can still upload a receipt', true, null);
exception when others then
  insert into fittap_test.results values ('Billing privacy: a paused gym''s owner can still upload a receipt', false, sqlerrm);
end $$;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('fittap-receipts', 'a1000000-0000-4000-8000-000000000002/other.jpg');
  insert into fittap_test.results values ('Billing privacy: an owner cannot upload into another gym''s folder', false, 'accepted');
exception when others then
  insert into fittap_test.results values ('Billing privacy: an owner cannot upload into another gym''s folder', sqlstate = '42501', sqlerrm);
end $$;
insert into fittap_test.results (name, passed, detail)
select 'Billing privacy: another gym''s owner sees none of their receipts or pictures',
  (select count(*) from public.gym_receipt where gym_id <> fittap_test.g(1)) = 0
  and (select count(*) from storage.objects where bucket_id = 'fittap-receipts' and name not like 'a1000000-0000-4000-8000-000000000001/%') = 0, null;
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
insert into fittap_test.results (name, passed, detail)
select 'Billing privacy: the FitTap admin opens all receipts and pictures',
  (select count(*) from public.gym_receipt where gym_id::text like 'a1000000-%') = 5
  and (select count(*) from storage.objects where bucket_id = 'fittap-receipts' and name like 'a1000000-%') >= 5, null;
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
declare
  v_n integer;
begin
  select count(*) into v_n from storage.objects where bucket_id = 'fittap-receipts';
  insert into fittap_test.results values ('Billing privacy: anon sees no FitTap receipts', v_n = 0, v_n || ' visible');
exception when others then
  insert into fittap_test.results values ('Billing privacy: anon sees no FitTap receipts', sqlstate = '42501', sqlerrm);
end $$;
reset role;
insert into fittap_test.results (name, passed, detail)
select 'Billing: the new bucket is private and the cleanup sweep knows it',
  not b.public and pg_get_functiondef('public.queue_orphan_files()'::regprocedure) like '%fittap-receipts%', null
from storage.buckets b where b.id = 'fittap-receipts';

-- ---- 14. More time given ----
update public.gym set grace_used_for = date '2027-01-10' where gym_id = fittap_test.g(14);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(0));
do $$
begin
  perform public.admin_give_more_time(fittap_test.g(14), fittap_test.d(31), 'too far');
  insert into fittap_test.results values ('Billing Give more time: at most 30 days', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing Give more time: at most 30 days', sqlerrm = 'bad_stop_date', sqlerrm);
end $$;
do $$
begin
  perform public.admin_give_more_time(fittap_test.g(14), fittap_test.d(10), '');
  insert into fittap_test.results values ('Billing Give more time: needs a reason', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing Give more time: needs a reason', sqlerrm = 'reason_required', sqlerrm);
end $$;
select public.admin_give_more_time(fittap_test.g(14), fittap_test.d(10), 'Owner in hospital');
reset role;
select set_config('request.jwt.claims', '', true);
select fittap_test.run_days(fittap_test.d(0), fittap_test.d(12), array[fittap_test.g(14)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing Give more time: the new stop date is used (last day D+9, paused D+10), in the audit log',
  g.paused_on = fittap_test.d(10) and fittap_test.stages(g.gym_id) like '%last-2027-03-20@9%'
  and exists (select 1 from public.audit_log a where a.gym_id = g.gym_id and a.action = 'more_time_given'),
  fittap_test.stages(g.gym_id)
from public.gym g where g.gym_id = fittap_test.g(14);
-- More time for G01 (paused since D+8) ends the pause.
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(10));
select public.admin_give_more_time(fittap_test.g(1), fittap_test.d(15), 'Paying on Friday');
insert into fittap_test.results (name, passed, detail)
select 'Billing Give more time while paused: the gym works again until the new stop date',
  g.status = 'active' and g.stop_date = fittap_test.d(15) and g.paused_days_owed = 3, g.status || ' ' || g.paused_days_owed
from public.gym g where g.gym_id = fittap_test.g(1);
do $$
begin
  perform public.admin_suspend_gym(fittap_test.g(1));
  insert into fittap_test.results values ('Billing Suspend: only on or after the stop date', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing Suspend: only on or after the stop date', sqlerrm = 'not_overdue', sqlerrm);
end $$;
select fittap_test.on_day(fittap_test.d(15));
select public.admin_suspend_gym(fittap_test.g(1));
insert into fittap_test.results (name, passed, detail)
select 'Billing Suspend: allowed from the stop date on (same function)', g.status = 'suspended', g.status
from public.gym g where g.gym_id = fittap_test.g(1);
reset role;
select set_config('request.jwt.claims', '', true);

-- ---- 15. Test, lost and trial gyms; the switch ----
update public.gym set is_test = true where gym_id = fittap_test.g(15);
insert into public.gym_loss (gym_id, left_on, reason) values (fittap_test.g(16), date '2027-03-01', 'closed');
update public.gym set status = 'trial', next_due_date = null, trial_ends_on = null where gym_id = fittap_test.g(17);
update public.gym set status = 'trial', next_due_date = null, trial_ends_on = fittap_test.d(0) where gym_id = fittap_test.g(18);
select fittap_test.run_days(fittap_test.d(-30), fittap_test.d(10),
  array[fittap_test.g(15), fittap_test.g(16), fittap_test.g(17), fittap_test.g(18)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a test gym is never paused (and no "stops tomorrow" for the admin)',
  g.status = 'active' and fittap_test.stages(g.gym_id) not like '%stops-tomorrow%', g.status
from public.gym g where g.gym_id = fittap_test.g(15);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a lost gym is never paused and gets no messages',
  g.status = 'active' and fittap_test.stages(g.gym_id) = '', fittap_test.stages(g.gym_id)
from public.gym g where g.gym_id = fittap_test.g(16);
insert into fittap_test.results (name, passed, detail)
select 'Billing: a free trial without end date is never paused and has no stop date',
  g.status = 'trial' and g.stop_date is null and fittap_test.stages(g.gym_id) = '', g.status
from public.gym g where g.gym_id = fittap_test.g(17);
insert into fittap_test.results (name, passed, detail)
select 'Billing: "Free until" works as the first due date (same reminders, paused D+8)',
  g.status = 'suspended' and g.paused_on = fittap_test.d(8)
  and fittap_test.stages(g.gym_id) like 'before-7@-7,before-3@-3,before-1@-1,due@0,late-1@1%', fittap_test.stages(g.gym_id)
from public.gym g where g.gym_id = fittap_test.g(18);
-- Pay early in the free trial: no free days lost.
update public.gym set status = 'trial', next_due_date = null, trial_ends_on = fittap_test.d(0) where gym_id = fittap_test.g(19);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(fittap_test.d(-10));
select public.admin_record_gym_payment(fittap_test.g(19), 'subscription', 59900, 'cash', null);
insert into fittap_test.results (name, passed, detail)
select 'Billing: paying early in the free trial keeps the free days (due Apr 10, active)',
  g.next_due_date = date '2027-04-10' and g.status = 'active', g.status || ' ' || g.next_due_date
from public.gym g where g.gym_id = fittap_test.g(19);
-- The switch off: nothing is paused, the preview lists the gym.
update public.notify_setting set auto_pause = false;
select fittap_test.on_day(fittap_test.d(20));
insert into fittap_test.results (name, passed, detail)
select 'Billing switch off: the Settings list shows the gyms that would be paused at the next run',
  exists (select 1 from public.admin_billing_preview() p where p.gym_id = fittap_test.g(20))
  and not exists (select 1 from public.admin_billing_preview() p where p.gym_id in (fittap_test.g(15), fittap_test.g(16), fittap_test.g(17))),
  (select count(*) from public.admin_billing_preview())::text;
reset role;
select set_config('request.jwt.claims', '', true);
select fittap_test.run_days(fittap_test.d(-1), fittap_test.d(20), array[fittap_test.g(20)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing switch off: a late gym is not paused, the owner still gets the bell',
  g.status = 'active' and not exists (select 1 from public.billing_notice n where n.gym_id = g.gym_id and n.stage like 'stops%')
  and exists (select 1 from public.notification n where n.user_id = fittap_test.o(20) and n.kind = 'bill_late'), g.status
from public.gym g where g.gym_id = fittap_test.g(20);
update public.notify_setting set auto_pause = true;

-- ---- 16. Yearly plan and a due date on the 31st ----
update public.gym set billing_cycle = 'annual', annual_discount_percent = 10 where gym_id = fittap_test.g(21);
select fittap_test.run_days(fittap_test.d(-31), fittap_test.d(10), array[fittap_test.g(21)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing yearly: also 30 days before; the amount is the yearly price; paused D+8',
  fittap_test.stages(g.gym_id) like 'before-30@-30,before-7@-7,before-3@-3,before-1@-1,due@0,late-1@1,late-4@4,last-2027-03-18@7,stops-tomorrow-2027-03-18@7,paused-2027-03-18@8'
  and exists (select 1 from public.email_outbox e where e.gym_id = g.gym_id and e.body_text like '%Amount: PHP 6,469.20%'),
  fittap_test.stages(g.gym_id)
from public.gym g where g.gym_id = fittap_test.g(21);
update public.gym set next_due_date = date '2027-01-31' where gym_id = fittap_test.g(22);
select fittap_test.run_days(date '2027-01-01', date '2027-02-10', array[fittap_test.g(22)]);
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select fittap_test.on_day(date '2027-02-10');
select public.admin_record_gym_payment(fittap_test.g(22), 'subscription', 59900, 'cash', null);
insert into fittap_test.results (name, passed, detail)
select 'Billing due on the 31st: last day Feb 7, paused Feb 8; paid Feb 10: due Feb 28 + 3 paused days',
  fittap_test.stages(g.gym_id) like '%last-2027-02-08@-31%' and g.status = 'active' and g.next_due_date = date '2027-03-03',
  fittap_test.stages(g.gym_id) || ' ' || g.next_due_date
from public.gym g where g.gym_id = fittap_test.g(22);
update public.gym set next_due_date = date '2027-01-31', billing_day = null, paused_days_owed = 0 where gym_id = fittap_test.g(23);
select fittap_test.on_day(date '2027-01-20');
select public.admin_record_gym_payment(fittap_test.g(23), 'subscription', 59900, 'cash', null);
select public.admin_record_gym_payment(fittap_test.g(23), 'subscription', 59900, 'cash', null);
insert into fittap_test.results (name, passed, detail)
select 'Billing due on the 31st, paid early twice: Feb 28, then Mar 31 (the day is kept)',
  g.next_due_date = date '2027-03-31', g.next_due_date::text from public.gym g where g.gym_id = fittap_test.g(23);

-- ---- 17. Adding a gym: "Free until"; the old call still works ----
select fittap_test.on_day(date '2027-03-01');
do $$
declare
  v_old uuid;
  v_new uuid;
begin
  v_old := public.admin_add_gym('fittap-test-old-call', 'Cebu', 59900, 250000, 'monthly', 10);
  v_new := public.admin_add_gym('fittap-test-free', 'Cebu', 59900, 250000, 'monthly', 10, date '2027-03-31');
  insert into fittap_test.results values ('Billing: the old Add gym call still works (trial without end date)',
    (select g.trial_ends_on is null and g.stop_date is null and g.status = 'trial' from public.gym g where g.gym_id = v_old), null);
  insert into fittap_test.results values ('Billing: Add gym with "Free until": first due date and stop date set',
    (select g.trial_ends_on = date '2027-03-31' and g.stop_date = date '2027-04-08' from public.gym g where g.gym_id = v_new), null);
  perform public.admin_set_free_until(v_old, date '2027-04-15');
  insert into fittap_test.results values ('Billing: an existing trial gym gets "Free until" when the admin sets it',
    (select g.trial_ends_on = date '2027-04-15' from public.gym g where g.gym_id = v_old)
    and exists (select 1 from public.audit_log a where a.gym_id = v_old and a.action = 'free_until_set'), null);
end $$;
do $$
begin
  perform public.admin_set_free_until(fittap_test.g(6), date '2027-04-15');
  insert into fittap_test.results values ('Billing: "Free until" only for a trial gym', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing: "Free until" only for a trial gym', sqlerrm = 'not_trial', sqlerrm);
end $$;

-- ---- 18. Only the admin uses the admin tools; the switches are logged ----
select fittap_test.as_user(fittap_test.o(6));
set local role authenticated;
do $$
begin
  perform public.admin_give_more_time(fittap_test.g(6), fittap_test.d(20), 'x');
  insert into fittap_test.results values ('Billing: an owner cannot give themselves more time', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing: an owner cannot give themselves more time', sqlerrm = 'not_allowed', sqlerrm);
end $$;
do $$
begin
  perform public.admin_confirm_gym_receipt((select receipt_id from public.gym_receipt limit 1));
  insert into fittap_test.results values ('Billing: an owner cannot confirm a receipt', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing: an owner cannot confirm a receipt', sqlerrm = 'not_allowed', sqlerrm);
end $$;
do $$
begin
  perform public.billing_daily(null);
  insert into fittap_test.results values ('Billing: a signed-in user cannot run the daily job', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing: a signed-in user cannot run the daily job', sqlstate = '42501', sqlerrm);
end $$;
do $$
begin
  perform public.billing_today();
  insert into fittap_test.results values ('Billing: a signed-in user cannot call billing_today', false, 'allowed');
exception when others then
  insert into fittap_test.results values ('Billing: a signed-in user cannot call billing_today', sqlstate = '42501', sqlerrm);
end $$;
reset role;
select fittap_test.as_user('b0000000-0000-4000-8000-000000000005');
select public.admin_set_billing_switches(false, false);
insert into fittap_test.results (name, passed, detail)
select 'Billing: the two switches are saved and written to the audit log',
  not s.auto_pause and not s.email_owners
  and exists (select 1 from public.audit_log a where a.action = 'auto_pause_changed')
  and exists (select 1 from public.audit_log a where a.action = 'email_owners_changed'), null
from public.notify_setting s;
delete from public.email_outbox where kind in ('test', 'owner_test');  -- earlier checks used the hourly limit
select public.admin_send_owner_test_email('fittap-test-owner-mail@example.com');
reset role;
select set_config('request.jwt.claims', '', true);

-- ---- 19. Emails: each its own address ----
-- "Email owners" off: owner messages still ring the bell, but are not emailed.
select fittap_test.on_day(fittap_test.d(-7));
update public.gym set next_due_date = fittap_test.d(0) where gym_id = fittap_test.g(24);
select fittap_test.run_days(fittap_test.d(-7), fittap_test.d(-7), array[fittap_test.g(24)]);
insert into fittap_test.results (name, passed, detail)
select 'Billing emails off: the bell still rings, no owner email is queued',
  exists (select 1 from public.notification n where n.user_id = fittap_test.o(24) and n.kind = 'bill_reminder')
  and not exists (select 1 from public.email_outbox e where e.gym_id = fittap_test.g(24)), null;
-- Older owner rows (queued while on) are skipped while off; the test email still goes.
update public.email_outbox set status = 'sent', sent_at = now() - interval '2 days' where status = 'pending' and kind not in ('owner_test', 'bill_reminder', 'bill_stops_tomorrow');
update public.email_outbox set send_after = now() - interval '1 minute' where status = 'pending';
update public.notify_setting set notify_email = '', notify_paused = false;
create temp table fittap_claim1 on commit drop as select * from public.claim_due_emails(20);
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: with "Email owners" off only the owner test email goes (to the typed address)',
  count(*) = 1 and min(to_email) = 'fittap-test-owner-mail@example.com' and min(audience) = 'owner', count(*)::text
from fittap_claim1;
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: an empty admin address skips only admin emails; owner emails skipped as "owner emails off"',
  exists (select 1 from public.email_outbox e where e.audience = 'admin' and e.status = 'skipped' and e.last_error = 'no notify_email set')
  and exists (select 1 from public.email_outbox e where e.audience = 'owner' and e.status = 'skipped' and e.last_error = 'owner emails off'), null;
-- "Email owners" on, the admin address empty AND paused: owner emails still go, each to its own owner.
update public.notify_setting set email_owners = true, notify_email = 'fittap-test-admin@example.com', notify_paused = true;
insert into public.email_outbox (kind, audience, gym_id, subject, body_text, link) values
  ('bill_reminder', 'owner', fittap_test.g(2), 's', 'b', '/plan'),
  ('bill_reminder', 'owner', fittap_test.g(3), 's', 'b', '/plan'),
  ('bill_receipt', 'admin', fittap_test.g(3), 's', 'b', '/admin/receipts');
update public.email_outbox set send_after = now() - interval '1 minute' where status = 'pending';
create temp table fittap_claim2 on commit drop as select * from public.claim_due_emails(20);
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: admin emails paused, owner emails still go, each to that gym''s own owner',
  count(*) = 2
  and bool_and(c.audience = 'owner')
  and exists (select 1 from fittap_claim2 c2 join public.email_outbox e using (email_id)
              where e.gym_id = fittap_test.g(2) and c2.to_email = 'fittap-test-bill-owner-2@example.com')
  and exists (select 1 from fittap_claim2 c2 join public.email_outbox e using (email_id)
              where e.gym_id = fittap_test.g(3) and c2.to_email = 'fittap-test-bill-owner-3@example.com'),
  string_agg(c.to_email, ',')
from fittap_claim2 c;
-- A gym without an active owner: skipped, never sent to someone else.
update public.app_user set is_active = false where user_id = fittap_test.o(24);
insert into public.email_outbox (kind, audience, gym_id, subject, body_text, link, send_after) values
  ('bill_reminder', 'owner', fittap_test.g(24), 's', 'b', '/plan', now() - interval '1 minute');
create temp table fittap_claim3 on commit drop as select * from public.claim_due_emails(20);
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: no active owner: skipped, not sent to anyone',
  not exists (select 1 from fittap_claim3 c join public.email_outbox e using (email_id) where e.gym_id = fittap_test.g(24))
  and exists (select 1 from public.email_outbox e where e.gym_id = fittap_test.g(24) and e.status = 'skipped' and e.last_error = 'no active owner'), null;
insert into fittap_test.results (name, passed, detail)
select 'Billing emails: the 90 a day limit counts owner emails too', pg_get_functiondef('public.claim_due_emails(integer)'::regprocedure) like '%90 - v_sent%', null;
insert into fittap_test.results (name, passed, detail)
select 'Billing: the daily job runs every day at 8:00 AM Manila',
  exists (select 1 from cron.job j where j.jobname = 'fittap-billing-daily' and j.schedule = '0 0 * * *'), null;

-- ---------- Report (raising it undoes everything above) ----------
do $$
declare
  v_report text;
  v_failed integer;
  v_total  integer;
begin
  select count(*) filter (where passed is not true),
         count(*),
         string_agg(case when passed is true then 'PASS  ' else 'FAIL  ' end || name
                    || case when passed is true then '' else coalesce('  [' || detail || ']', '') end,
                    E'\n' order by at)
  into v_failed, v_total, v_report
  from fittap_test.results;
  raise exception E'FitTap schema checks: % of % failed\n\n%\n\n(This error is on purpose: it undoes all test data.)',
    v_failed, v_total, v_report;
end $$;
