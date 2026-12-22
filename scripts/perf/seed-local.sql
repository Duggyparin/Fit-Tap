-- =====================================================================
-- FitTap performance tests: test data for the LOCAL copy only.
-- Never run this on the live project.
--
-- One gym "Perf Test Gym" (all ids start with f0000000-), an owner and a
-- staff member, 1,000 fake members with cards, 3 test scanners, and 90 days
-- of history: about 300 check-ins a day, renewals, walk-ins, cash closings.
-- Scanner tokens are fixed test words (local only): perf-scanner-1, -2, -3.
-- Run:  psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f seed-local.sql
-- =====================================================================

begin;

insert into auth.users (id, email, aud, role) values
  ('f0000000-0000-4000-8000-0000000000a1', 'perf-owner@example.com', 'authenticated', 'authenticated'),
  ('f0000000-0000-4000-8000-0000000000a2', 'perf-staff@example.com', 'authenticated', 'authenticated');

insert into public.gym (gym_id, gym_name, slug, status, next_member_number, monthly_fee_centavos, next_due_date, created_at)
values ('f0000000-0000-4000-8000-000000000001', 'Perf Test Gym', 'perf-test-gym', 'active', 1001, 150000,
        public.manila_today() + 9, now() - interval '120 days');

insert into public.app_user (user_id, gym_id, role, display_name, email, accepted_at) values
  ('f0000000-0000-4000-8000-0000000000a1', 'f0000000-0000-4000-8000-000000000001', 'owner', 'Perf Owner', 'perf-owner@example.com', now()),
  ('f0000000-0000-4000-8000-0000000000a2', 'f0000000-0000-4000-8000-000000000001', 'staff', 'Perf Staff', 'perf-staff@example.com', now());

insert into public.plan (plan_id, gym_id, plan_name, duration_days, price_centavos) values
  ('f0000000-0000-4000-8000-0000000000b1', 'f0000000-0000-4000-8000-000000000001', 'Monthly', 30, 100000),
  ('f0000000-0000-4000-8000-0000000000b2', 'f0000000-0000-4000-8000-000000000001', 'Student', 30, 80000);

-- 3 scanners at the front door, tokens perf-scanner-1..3 (stored as SHA-256).
insert into public.scanner (scanner_id, gym_id, scanner_name, token_hash, status, hardware_status, firmware_version, last_seen_at)
select ('f0000000-0000-4000-8000-0000000000c' || n)::uuid, 'f0000000-0000-4000-8000-000000000001',
       'Perf scanner ' || n, encode(extensions.digest('perf-scanner-' || n, 'sha256'), 'hex'),
       'active', 'at_gym', '1.4.0', now()
from generate_series(1, 3) n;

-- 1,000 members: names from two short lists (fake), phone 0917 9xx xxxx.
insert into public.member (member_id, gym_id, member_number, full_name, phone, photo_url, consent_at, consent_version, created_at)
select ('f1000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       'f0000000-0000-4000-8000-000000000001', i,
       (array['Juan','Maria','Jose','Ana','Mark','Kristine','Paolo','Bea','Carlo','Liza','Ramon','Joy','Nico','Grace','Rey','Ella'])[1 + i % 16]
         || ' ' ||
       (array['Santos','Reyes','Cruz','Bautista','Garcia','Mendoza','Torres','Flores','Ramos','Villanueva','Castro','Aquino','Dela Cruz','Navarro'])[1 + (i / 16) % 14]
         || ' ' || i,
       '0917 9' || lpad((i / 10000)::text, 2, '0') || ' ' || lpad((i % 10000)::text, 4, '0'),
       'f0000000-0000-4000-8000-000000000001/perf-' || i || '.jpg',
       now() - interval '100 days', 'perf', now() - ((i % 100) || ' days')::interval
from generate_series(1, 1000) i;

-- Current membership: 700 running, 250 ended, 50 frozen.
insert into public.membership (membership_id, gym_id, member_id, plan_id, start_date, end_date, status, frozen_on, created_by)
select ('f2000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       'f0000000-0000-4000-8000-000000000001',
       ('f1000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       case when i % 5 = 0 then 'f0000000-0000-4000-8000-0000000000b2'::uuid else 'f0000000-0000-4000-8000-0000000000b1'::uuid end,
       e - 29, e,
       case when i > 950 then 'frozen' else 'active' end,
       case when i > 950 then public.manila_today() - 3 end,
       case when i % 2 = 0 then 'f0000000-0000-4000-8000-0000000000a1'::uuid else 'f0000000-0000-4000-8000-0000000000a2'::uuid end
from (select i, case when i <= 700 or i > 950 then public.manila_today() + (i % 29) + 1
                     else public.manila_today() - (i % 60) - 1 end as e
      from generate_series(1, 1000) i) t;

-- Two earlier months for everyone (renewal history inside the 90 days).
insert into public.membership (gym_id, member_id, plan_id, start_date, end_date, status, created_by)
select m.gym_id, m.member_id, m.plan_id, m.start_date - 30 * k, m.end_date - 30 * k, 'active', m.created_by
from public.membership m cross join generate_series(1, 2) k
where m.gym_id = 'f0000000-0000-4000-8000-000000000001';

-- One payment per membership, on its first day; GCash/Maya with a reference.
insert into public.payment (gym_id, membership_id, amount_centavos, method, reference_no, paid_at, recorded_by)
select m.gym_id, m.membership_id, p.price_centavos,
       (array['cash','cash','gcash','maya'])[1 + abs(hashtext(m.membership_id::text)) % 4],
       case when abs(hashtext(m.membership_id::text)) % 4 >= 2 then 'PERF' || left(replace(m.membership_id::text, '-', ''), 10) end, (m.start_date::timestamp + interval '7 hours' + (abs(hashtext(m.membership_id::text)) % 720) * interval '1 minute') at time zone 'Asia/Manila',
       m.created_by
from public.membership m join public.plan p on p.plan_id = m.plan_id
where m.gym_id = 'f0000000-0000-4000-8000-000000000001' and m.start_date <= public.manila_today();

-- A card for every member (UIDs F0..., 7 bytes; printed numbers P-0001...).
insert into public.nfc_card (gym_id, member_id, card_uid, card_number, status, assigned_at)
select 'f0000000-0000-4000-8000-000000000001', ('f1000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       'F0' || upper(lpad(to_hex(i), 12, '0')), 'P-' || lpad(i::text, 4, '0'), 'active', now() - interval '100 days'
from generate_series(1, 1000) i;

-- 90 days x 300 check-ins, more at 6-9 AM and 5-8 PM (Manila).
insert into public.checkin (gym_id, member_id, scanner_id, card_uid, result, source, scanned_at, synced_at)
select 'f0000000-0000-4000-8000-000000000001', ('f1000000-0000-4000-8000-' || lpad(mem::text, 12, '0'))::uuid,
       ('f0000000-0000-4000-8000-0000000000c' || (1 + n % 3))::uuid,
       'F0' || upper(lpad(to_hex(mem), 12, '0')),
       case when mem > 950 then 'frozen' when mem > 700 then 'expired' else 'allowed' end,
       'online', at, at
from (
  select d, n, 1 + abs(hashtext(d::text || '-' || n)) % 1000 as mem,
         ((public.manila_today() - d)::timestamp
           + ((array[6,6,7,7,8,9,10,12,15,16,17,17,18,18,19,20])[1 + n % 16] || ' hours')::interval
           + ((n * 7) % 60) * interval '1 minute') at time zone 'Asia/Manila' as at
  from generate_series(1, 89) d cross join generate_series(1, 300) n
) t;

-- 15 walk-ins a day, 90 days.
insert into public.walk_in (gym_id, guest_name, amount_centavos, method, reference_no, visited_at, recorded_by)
select 'f0000000-0000-4000-8000-000000000001', 'Guest ' || d || '-' || n, 10000,
       case when n % 3 = 0 then 'gcash' else 'cash' end,
       case when n % 3 = 0 then 'PERFW' || d || n end,
       ((public.manila_today() - d)::timestamp + ((8 + n % 12) || ' hours')::interval) at time zone 'Asia/Manila',
       'f0000000-0000-4000-8000-0000000000a2'
from generate_series(0, 89) d cross join generate_series(1, 15) n;

-- Subscription payments to FitTap (3 months).
insert into public.gym_payment (gym_id, kind, amount_centavos, method, reference_no, paid_at, covers_due_date)
select 'f0000000-0000-4000-8000-000000000001', 'subscription', 150000, 'gcash', 'PERFSUB' || k,
       now() - (k * 30 || ' days')::interval, public.manila_today() + 9 - 30 * k
from generate_series(1, 3) k;

commit;

analyze public.member;
analyze public.checkin;
analyze public.payment;
analyze public.walk_in;
analyze public.membership;
analyze public.nfc_card;
