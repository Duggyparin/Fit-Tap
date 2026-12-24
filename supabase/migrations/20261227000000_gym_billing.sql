-- =====================================================================
-- FitTap: billing between FitTap and the gyms (Part B, 2026-12-24).
--
-- Builds on what exists (next_due_date, Suspend/Reactivate, the 8:00 AM
-- daily job, email_outbox and send-email); no second version.
--
-- D = the gym's due date (next_due_date, or "Free until" for a trial gym).
-- 1. ONE function gives the stop date: gym_stop_date(gym).
--      D + 8  if the one grace week is not used yet, or used for this D;
--      D + 1  otherwise ("grace already used");
--      a later date the admin gave with "Give more time" (for this D only).
--    A trigger keeps gym.stop_date equal to it, so the website, the daily
--    job, Suspend and admin_suspend_gym all read the same date.
-- 2. gym.grace_used_for: the D the grace week was used for (empty = not
--    used). Set the first time a gym is late (D + 1, not paid, no receipt
--    sent on or before D waiting). The admin can give it back (reason).
-- 3. billing_daily() at 8:00 AM Manila (pg_cron): owner reminders (7, 3, 1
--    days before, on D; yearly plans also 30 days before), late reminders
--    in the grace week, "stops tomorrow" for the admin, and the automatic
--    pause. Each message goes out once (billing_notice), also when the job
--    runs twice; a missed day sends the latest message on the next run.
-- 4. The pause is status 'suspended' (the scanner is NOT revoked).
--    scanner_tap answers allowed=false, reason 'paused' for a paused gym,
--    saves no check-in and refuses link mode; heartbeats keep working.
--    Reading stays allowed, so the front desk can look members up.
-- 5. Paying: the owner sends a receipt (picture and/or reference number,
--    new private bucket fittap-receipts: only that gym's owner and the
--    admin open it). The admin confirms (payment recorded, due date moved,
--    pause ended, in one transaction) or presses "Not received" (reason).
--    Paused days are added to the next due date (not charged).
-- 6. Safety: switch "Pause automatically" (notify_setting.auto_pause, OFF
--    at go-live). Never paused: test gyms, lost gyms (gym_loss), trial
--    gyms without "Free until". A waiting receipt holds the pause up to 3
--    days after the stop date. "Give more time" (up to 30 days).
-- 7. Email: each email gets its own address (owner emails go to the gym's
--    active owner); switch "Email owners" (notify_setting.email_owners, OFF
--    until the domain is verified in Resend). An empty or paused admin
--    address no longer stops owner emails. Still at most 90 a day.
-- 8. Free trial: trial_ends_on ("Free until") works as the first due date.
--    Paying early keeps the free days (the new due date counts from it).
--
-- The old website keeps working with this database: every old function
-- keeps its name and arguments (admin_add_gym only gets an optional one).
-- =====================================================================

-- ---------- 1. New columns and tables ----------

alter table public.gym
  add column trial_ends_on     date,      -- "Free until": the first due date of a trial gym
  add column grace_used_for    date,      -- the due date the one grace week was used for
  add column stop_override     date,      -- "Give more time": a later stop date ...
  add column stop_override_for date,      -- ... for this due date only
  add column billing_day       smallint check (billing_day between 1 and 31), -- the due date's day of the month
  add column paused_on         date,      -- first day of the current pause
  add column paused_days_owed  integer not null default 0 check (paused_days_owed >= 0),
  add column stop_date         date;      -- = gym_stop_date(gym), kept by a trigger

alter table public.notify_setting
  add column auto_pause   boolean not null default false,  -- "Pause automatically"
  add column email_owners boolean not null default false;  -- "Email owners"

-- Emails: who it is for, and an explicit address (owner test email only).
alter table public.email_outbox
  add column audience text not null default 'admin' check (audience in ('admin', 'owner')),
  add column to_email text;
alter table public.email_outbox drop constraint email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind in (
  'ticket_new', 'ticket_owner_update', 'chat_digest', 'cap_notice', 'test',
  'owner_test', 'bill_reminder', 'bill_late', 'bill_paused', 'bill_confirmed', 'bill_rejected',
  'bill_receipt', 'bill_stops_tomorrow', 'bill_gym_paused'));

-- Which billing message went out for which due date (each once).
create table public.billing_notice (
  gym_id   uuid not null references public.gym (gym_id) on delete cascade,
  due_date date not null,
  stage    text not null,
  sent_on  date not null,
  primary key (gym_id, due_date, stage)
);

-- A receipt the owner sends for FitTap's fee.
create table public.gym_receipt (
  receipt_id      uuid primary key default gen_random_uuid(),
  gym_id          uuid not null references public.gym (gym_id) on delete cascade,
  due_date        date,                            -- the due date it pays (null: trial without end)
  amount_centavos integer not null check (amount_centavos > 0),
  method          text not null check (method in ('gcash', 'maya')),
  reference_no    text check (reference_no is null or char_length(reference_no) between 1 and 40),
  proof_path      text,                            -- file in the fittap-receipts bucket
  status          text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  sent_by         uuid references public.app_user (user_id) on delete set null,
  sent_at         timestamptz not null default now(),
  sent_on         date not null,                   -- Manila day it was sent
  decided_by      uuid references public.app_user (user_id) on delete set null,
  decided_at      timestamptz,
  reject_reason   text,
  gym_payment_id  uuid references public.gym_payment (gym_payment_id) on delete set null,
  check (reference_no is not null or proof_path is not null)
);
create unique index gym_receipt_one_waiting on public.gym_receipt (gym_id) where status = 'pending';
create index gym_receipt_gym on public.gym_receipt (gym_id, sent_at desc);

alter table public.billing_notice enable row level security;
alter table public.gym_receipt enable row level security;

create policy billing_notice_admin_read on public.billing_notice for select to authenticated
  using ((select public.is_platform_admin()));
-- The bill is for the owner and the admin only (not staff, not other gyms).
create policy gym_receipt_read on public.gym_receipt for select to authenticated
  using ((select public.is_platform_admin())
         or (gym_id = (select public.my_gym_id()) and (select public.my_role()) = 'owner'));

-- ---------- 2. Dates ----------

-- Today in Manila. Only a direct database session (the rules check) may
-- play another day with set_config('fittap.today', ...); the website and
-- the scanners come in as "authenticator" and always get the real day.
create or replace function public.billing_today()
returns date
language sql
stable
set search_path = ''
as $$
  select coalesce(
    case when session_user = 'postgres' then nullif(current_setting('fittap.today', true), '')::date end,
    public.manila_today())
$$;

-- The next due date: one month or 12 months on, keeping the day of the
-- month (Jan 31 -> Feb 28 -> Mar 31).
create or replace function public.add_billing_cycle(p_date date, p_cycle text, p_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  with m as (
    select (date_trunc('month', p_date)
            + (case when p_cycle = 'annual' then 12 else 1 end) * interval '1 month')::date as first_day
  )
  select m.first_day + least(p_day, extract(day from (m.first_day + interval '1 month' - interval '1 day'))::integer) - 1
  from m
$$;

-- D: the due date the gym is billed for (null = nothing due: trial without end).
create or replace function public.gym_bill_due(p_gym public.gym)
returns date
language sql
stable
set search_path = ''
as $$
  select coalesce(p_gym.next_due_date, p_gym.trial_ends_on)
$$;

-- THE stop date (see the top of this file). Null = nothing due.
create or replace function public.gym_stop_date(p_gym public.gym)
returns date
language sql
stable
set search_path = ''
as $$
  select case
    when public.gym_bill_due(p_gym) is null then null
    when p_gym.stop_override is not null and p_gym.stop_override_for = public.gym_bill_due(p_gym)
      then p_gym.stop_override
    when p_gym.grace_used_for is null or p_gym.grace_used_for = public.gym_bill_due(p_gym)
      then public.gym_bill_due(p_gym) + 8
    else public.gym_bill_due(p_gym) + 1
  end
$$;

-- Why a gym is never paused automatically (null = it may be paused).
create or replace function public.gym_pause_exempt(p_gym public.gym)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_gym.is_test then 'test gym'
    when exists (select 1 from public.gym_loss l where l.gym_id = p_gym.gym_id) then 'lost gym'
    when public.gym_bill_due(p_gym) is null then 'free trial'
  end
$$;

-- Is a receipt waiting for the admin?
create or replace function public.gym_receipt_waiting(p_gym_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.gym_receipt r where r.gym_id = p_gym_id and r.status = 'pending')
$$;

-- Should the gym be paused on p_today (the switch is checked by the caller)?
-- A waiting receipt holds it up to 3 days after the stop date.
create or replace function public.gym_pause_due(p_gym public.gym, p_today date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_gym.status <> 'suspended'
     and public.gym_pause_exempt(p_gym) is null
     and public.gym_stop_date(p_gym) is not null
     and p_today >= public.gym_stop_date(p_gym)
     and (not public.gym_receipt_waiting(p_gym.gym_id) or p_today >= public.gym_stop_date(p_gym) + 3)
$$;

-- Keeps stop_date, paused_on and paused_days_owed right on every change.
create or replace function public.gym_billing_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'suspended' and (tg_op = 'INSERT' or old.status <> 'suspended') then
    new.paused_on := coalesce(new.paused_on, public.billing_today());
  elsif tg_op = 'UPDATE' and old.status = 'suspended' and new.status <> 'suspended' then
    -- Every calendar day with a pause is given back on the next payment.
    if old.paused_on is not null then
      new.paused_days_owed := new.paused_days_owed + greatest(public.billing_today() - old.paused_on + 1, 0);
    end if;
    new.paused_on := null;
  end if;
  new.stop_date := public.gym_stop_date(new);
  return new;
end
$$;

create trigger gym_billing_fields before insert or update on public.gym
  for each row execute function public.gym_billing_fields();

-- Existing gyms get their stop date (no other field changes). Gyms that are
-- already suspended keep paused_on empty: no days are credited for them.
update public.gym g set stop_date = public.gym_stop_date(g);

-- ---------- 3. Messages ----------

create or replace function public.date_text(p_date date)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(to_char(p_date, 'Mon FMDD, YYYY'))
$$;

-- Queues an email. Owner emails only while "Email owners" is on.
create or replace function public.queue_bill_email(p_kind text, p_audience text, p_gym_id uuid,
                                                   p_subject text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_audience = 'owner'
     and not coalesce((select s.email_owners from public.notify_setting s where s.id), false) then
    return;
  end if;
  insert into public.email_outbox (kind, audience, gym_id, subject, body_text, link)
  values (p_kind, p_audience, p_gym_id, left(p_subject, 200), p_body, p_link);
end
$$;

-- One billing message to the gym's owner: bell, and email if switched on.
-- Returns false if it was already sent (billing_notice).
create or replace function public.send_bill_notice(p_gym public.gym, p_due date, p_stage text, p_today date,
                                                   p_kind text, p_title text, p_body text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.billing_notice (gym_id, due_date, stage, sent_on)
  values (p_gym.gym_id, p_due, p_stage, p_today)
  on conflict do nothing;
  if not found then
    return false;
  end if;
  perform public.notify_gym(p_gym.gym_id, false, p_kind, p_title, p_body, '/plan',
                            'bill-' || p_due || '-' || p_stage);
  perform public.queue_bill_email(p_kind, 'owner', p_gym.gym_id, 'FitTap: ' || p_title,
    'Gym: ' || p_gym.gym_name || E'\n\n' || p_body
      || E'\n\nAmount: ' || public.peso_text(public.gym_cycle_price(p_gym))
      || E'\nDue date: ' || public.date_text(p_due)
      || coalesce(E'\nScanner stops on: ' || public.date_text(public.gym_stop_date(p_gym)), '')
      || E'\n\nPay or send your receipt in FitTap: More > FitTap plan.',
    '/plan');
  return true;
end
$$;

-- The first time a gym is late: the grace week is used for this due date.
create or replace function public.billing_mark_grace(p_gym_id uuid, p_today date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym public.gym;
  v_due date;
begin
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  v_due := public.gym_bill_due(v_gym);
  if v_due is null or v_gym.grace_used_for is not null or p_today < v_due + 1
     or v_gym.status = 'suspended'
     or exists (select 1 from public.gym_loss l where l.gym_id = p_gym_id) then
    return;
  end if;
  -- A receipt sent on or before D counts as paid on time.
  if exists (select 1 from public.gym_receipt r
             where r.gym_id = p_gym_id and r.status = 'pending' and r.sent_on <= v_due) then
    return;
  end if;
  update public.gym g set grace_used_for = v_due where g.gym_id = p_gym_id;
  perform public.log_admin('grace_used', p_gym_id, 'Grace week used for the due date ' || public.date_text(v_due));
end
$$;

-- Pauses a gym now (the callers check the switch and gym_pause_due).
create or replace function public.billing_pause(p_gym_id uuid, p_today date, p_why text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym public.gym;
  v_due date;
begin
  update public.gym g set status = 'suspended'
  where g.gym_id = p_gym_id and g.status <> 'suspended'
  returning * into v_gym;
  if not found then
    return;
  end if;
  v_due := public.gym_bill_due(v_gym);
  perform public.log_admin('gym_paused', p_gym_id, p_why);
  perform public.send_bill_notice(v_gym, v_due, 'paused-' || p_today, p_today, 'bill_paused',
    'Your scanner is paused',
    'FitTap was not paid (due ' || public.date_text(v_due) || '). The scanner does not let members in until the payment is confirmed. Pay now in More > FitTap plan.');
  perform public.notify_admins('gym_paused', v_gym.gym_name || ' is paused',
    'Not paid (due ' || public.date_text(v_due) || '). It works again when you record the payment.',
    '/admin/gyms/' || p_gym_id, 'paused-' || p_gym_id || '-' || p_today);
  perform public.queue_bill_email('bill_gym_paused', 'admin', p_gym_id,
    'FitTap: ' || v_gym.gym_name || ' is paused',
    'Gym: ' || v_gym.gym_name || E'\nAmount: ' || public.peso_text(public.gym_cycle_price(v_gym))
      || E'\nDue date: ' || public.date_text(v_due)
      || E'\n\nThe scanner stopped letting members in today. Record the payment to end the pause.',
    '/admin/gyms/' || p_gym_id);
end
$$;

-- ---------- 4. The daily job (8:00 AM Manila) ----------

create or replace function public.billing_daily(p_today date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today   date := coalesce(p_today, public.billing_today());
  v_setting public.notify_setting;
  v_id      uuid;
  v_gym     public.gym;
  v_due     date;
  v_stop    date;
  v_k       integer;
  v_stage   text;
  v_title   text;
  v_body    text;
  v_grace   boolean;
  v_paused  integer := 0;
begin
  select * into v_setting from public.notify_setting s where s.id;

  for v_id in
    select g.gym_id from public.gym g
    where g.status <> 'suspended' and public.gym_bill_due(g) is not null
      and not exists (select 1 from public.gym_loss l where l.gym_id = g.gym_id)
  loop
    perform public.billing_mark_grace(v_id, v_today);
    select * into v_gym from public.gym g where g.gym_id = v_id;
    v_due := public.gym_bill_due(v_gym);
    v_stop := public.gym_stop_date(v_gym);
    v_k := v_today - v_due;
    -- The grace week applies (or more time was given).
    v_grace := v_stop > v_due + 1;

    -- Owner reminders: the latest step reached, once. None while a receipt waits.
    v_stage := case
      when v_k between -30 and -8 and v_gym.billing_cycle = 'annual' then 'before-30'
      when v_k between -7 and -4 then 'before-7'
      when v_k between -3 and -2 then 'before-3'
      when v_k = -1 then 'before-1'
      when v_k = 0 then 'due'
      when v_k >= 1 and v_today = v_stop - 1 then 'last-' || v_stop
      when v_k between 1 and 3 and v_today < v_stop then 'late-1'
      when v_k >= 4 and v_today < v_stop then 'late-4'
    end;
    if v_stage is not null and not public.gym_receipt_waiting(v_id) then
      if v_k <= 0 then
        v_title := case when v_k = 0 then 'Your FitTap payment is due today'
                        else 'Your FitTap payment is due on ' || public.date_text(v_due) end;
        v_body := 'Please pay ' || public.peso_text(public.gym_cycle_price(v_gym)) || ' by '
                  || public.date_text(v_due) || '. Thank you!';
        if not v_grace and v_stage in ('before-3', 'before-1', 'due') then
          v_body := case when v_stop = v_due + 1 and v_gym.grace_used_for is not null
                         then 'Your grace period is used. ' else '' end
                    || 'If this isn''t paid on ' || public.date_text(v_due) || ', the scanner stops on '
                    || public.date_text(v_stop) || ' at 8:00 AM.';
        end if;
        perform public.send_bill_notice(v_gym, v_due, v_stage, v_today, 'bill_reminder', v_title, v_body);
      else
        if v_stage like 'last-%' then
          v_title := 'Last day to pay FitTap';
          v_body := 'Payment is late. This is your only grace period. Today is the last day: the scanner stops on '
                    || public.date_text(v_stop) || ' at 8:00 AM.';
        else
          v_title := 'Your FitTap payment is late';
          v_body := 'Payment is late. This is your only grace period. The scanner stops on '
                    || public.date_text(v_stop) || '.';
        end if;
        perform public.send_bill_notice(v_gym, v_due, v_stage, v_today, 'bill_late', v_title, v_body);
      end if;
    end if;

    -- The admin, the day before a pause (without grace: on the due date).
    if v_setting.auto_pause and public.gym_pause_exempt(v_gym) is null and v_today = v_stop - 1 then
      insert into public.billing_notice (gym_id, due_date, stage, sent_on)
      values (v_id, v_due, 'stops-tomorrow-' || v_stop, v_today)
      on conflict do nothing;
      if found then
        perform public.notify_admins('gym_stops_tomorrow', v_gym.gym_name || ' stops tomorrow',
          'Already paid? Record it.' || case when public.gym_receipt_waiting(v_id)
                                              then ' A receipt is waiting to be checked.' else '' end,
          '/admin/gyms/' || v_id, 'stops-' || v_id || '-' || v_stop);
        perform public.queue_bill_email('bill_stops_tomorrow', 'admin', v_id,
          'FitTap: ' || v_gym.gym_name || ' stops tomorrow',
          v_gym.gym_name || ' stops tomorrow. Already paid? Record it.'
            || E'\n\nAmount: ' || public.peso_text(public.gym_cycle_price(v_gym))
            || E'\nDue date: ' || public.date_text(v_due)
            || E'\nStop date: ' || public.date_text(v_stop) || ' at 8:00 AM',
          '/admin/gyms/' || v_id);
      end if;
    end if;

    -- The pause.
    if v_setting.auto_pause and public.gym_pause_due(v_gym, v_today) then
      perform public.billing_pause(v_id, v_today,
        'Paused automatically: not paid (due ' || public.date_text(v_due) || ', stop date '
        || public.date_text(v_stop) || ')');
      v_paused := v_paused + 1;
    end if;
  end loop;
  return v_paused;
end
$$;

-- The old 3-days-before message is replaced by the billing reminders.
create or replace function public.daily_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.manila_today();
  v_gym   record;
  v_count integer;
begin
  for v_gym in select * from public.gym g where g.status <> 'suspended' loop
    select count(*) into v_count
    from public.member m
    where m.gym_id = v_gym.gym_id and m.status = 'active' and m.anonymized_at is null
      and (select max(ms.end_date) from public.membership ms
           where ms.member_id = m.member_id and ms.status in ('active', 'frozen'))
          between v_today and v_today + 6;
    if v_count > 0 then
      perform public.notify_gym(v_gym.gym_id, true, 'memberships_expiring',
        case when v_count = 1 then '1 membership ends this week'
             else v_count || ' memberships end this week' end,
        'Remind them to renew before their last day.',
        '/members?filter=expiring', 'expiring-' || v_today);
    end if;

    if v_gym.next_due_date is not null and v_gym.next_due_date < v_today then
      perform public.notify_admins('gym_overdue', v_gym.gym_name || ': payment overdue',
        'Due since ' || to_char(v_gym.next_due_date, 'Mon DD') || '.',
        '/admin/gyms/' || v_gym.gym_id, 'overdue-' || v_gym.gym_id || '-' || v_gym.next_due_date);
    end if;
  end loop;

  delete from public.notification n
  where n.read_at is not null and n.created_at < now() - interval '60 days';
end
$$;

-- The bell for a pause no longer says the scanners still work.
create or replace function public.on_gym_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'suspended' and old.status <> 'suspended' then
    perform public.notify_gym(new.gym_id, true, 'gym_suspended', 'Your gym is paused',
      'The scanners do not let members in right now. You can still look up members and let paid members in by hand. Changes cannot be saved until FitTap is paid.',
      '/');
  elsif old.status = 'suspended' and new.status <> 'suspended' then
    perform public.notify_gym(new.gym_id, true, 'gym_reactivated', 'Your gym is active again',
      'Thank you! The scanners let members in again and you can make changes.', '/');
  end if;
  return null;
end
$$;

-- ---------- 5. The scanner ----------

alter function public.scanner_tap(text, text) rename to scanner_tap_core;

-- A paused gym: "not allowed, paused", no check-in saved, no card linked.
create or replace function public.scanner_tap(p_token_hash text, p_uid text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner public.scanner;
begin
  select * into v_scanner from public.scanner s
  where s.token_hash = p_token_hash and s.status = 'active' and s.gym_id is not null;
  if found and exists (select 1 from public.gym g where g.gym_id = v_scanner.gym_id and g.status = 'suspended') then
    if upper(regexp_replace(coalesce(p_uid, ''), '[^0-9A-Fa-f]', '', 'g')) !~ '^[0-9A-F]{8}([0-9A-F]{6}([0-9A-F]{6})?)?$' then
      return jsonb_build_object('error', 'bad_uid');
    end if;
    update public.scanner s set last_seen_at = now() where s.scanner_id = v_scanner.scanner_id;
    return jsonb_build_object('mode', 'checkin', 'allowed', false, 'reason', 'paused',
                              'name', '', 'days_left', 0);
  end if;
  return public.scanner_tap_core(p_token_hash, p_uid);
end
$$;

-- ---------- 6. Payments ----------

-- Records a subscription payment, moves the due date (keeping the free days
-- and adding the paused days) and ends the pause when no longer late.
create or replace function public.record_subscription_payment(
  p_gym_id uuid, p_amount_centavos integer, p_method text, p_reference_no text, p_today date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym     public.gym;
  v_due     date;
  v_day     integer;
  v_new     date;
  v_id      uuid;
  v_was     text;
  v_now     public.gym;
begin
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  v_due := public.gym_bill_due(v_gym);
  v_day := coalesce(v_gym.billing_day, extract(day from coalesce(v_due, p_today))::integer);
  v_new := public.add_billing_cycle(coalesce(v_due, p_today), v_gym.billing_cycle, v_day);

  insert into public.gym_payment
    (gym_id, kind, amount_centavos, method, reference_no, covers_due_date, recorded_by)
  values (p_gym_id, 'subscription', p_amount_centavos, p_method,
          nullif(trim(coalesce(p_reference_no, '')), ''), v_due, auth.uid())
  returning gym_payment_id into v_id;

  v_was := v_gym.status;
  update public.gym g
  set next_due_date = v_new,
      billing_day = v_day,
      status = case when g.status = 'trial' then 'active'
                    when g.status = 'suspended' and v_new >= p_today then 'active'
                    else g.status end
  where g.gym_id = p_gym_id
  returning * into v_now;

  -- Paused days are not charged.
  if v_now.paused_days_owed > 0 then
    update public.gym g
    set next_due_date = g.next_due_date + g.paused_days_owed,
        billing_day = extract(day from g.next_due_date + g.paused_days_owed)::integer,
        paused_days_owed = 0
    where g.gym_id = p_gym_id;
  end if;

  if v_was = 'suspended' and v_now.status <> 'suspended' then
    perform public.log_admin('gym_reactivated', p_gym_id, 'Pause ended: payment recorded');
  end if;
  return v_id;
end
$$;

-- Same arguments as before. Also ends the pause; a waiting receipt is
-- marked as this payment (so it cannot be counted twice).
create or replace function public.admin_record_gym_payment(
  p_gym_id          uuid,
  p_kind            text,
  p_amount_centavos integer,
  p_method          text,
  p_reference_no    text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym public.gym;
  v_id  uuid;
begin
  perform public.require_admin();
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if p_method in ('gcash', 'maya') and length(trim(coalesce(p_reference_no, ''))) = 0 then
    raise exception 'reference_required';
  end if;

  if p_kind = 'setup' then
    insert into public.gym_payment
      (gym_id, kind, amount_centavos, method, reference_no, covers_due_date, recorded_by)
    values (p_gym_id, 'setup', p_amount_centavos, p_method,
            case when p_method in ('gcash', 'maya') then trim(p_reference_no) end, null, auth.uid());
    update public.gym g set setup_fee_paid_at = now() where g.gym_id = p_gym_id;
  else
    v_id := public.record_subscription_payment(p_gym_id, p_amount_centavos, p_method,
              case when p_method in ('gcash', 'maya') then p_reference_no end, public.billing_today());
    update public.gym_receipt r
    set status = 'confirmed', decided_by = auth.uid(), decided_at = now(), gym_payment_id = v_id
    where r.gym_id = p_gym_id and r.status = 'pending';
  end if;

  perform public.log_admin('payment_recorded', p_gym_id,
    case p_kind when 'setup' then 'Setup fee: ' else 'Subscription: ' end
    || public.peso_text(p_amount_centavos) || ' by ' || p_method);
end
$$;

-- Suspend: only on or after the stop date.
create or replace function public.admin_suspend_gym(p_gym_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.gym g set status = 'suspended'
  where g.gym_id = p_gym_id and g.status <> 'suspended'
    and public.gym_stop_date(g) is not null and public.billing_today() >= public.gym_stop_date(g);
  if not found then
    raise exception 'not_overdue';
  end if;
  perform public.log_admin('gym_suspended', p_gym_id, 'Suspended');
end
$$;

-- ---------- 7. Receipts ----------

-- The owner sends a receipt: GCash or Maya, a reference number and/or a
-- picture (at least one). Works while paused. One waiting at a time.
create or replace function public.owner_send_fittap_receipt(p_method text, p_reference_no text, p_proof_path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
  v_gym  public.gym;
  v_ref  text := nullif(trim(coalesce(p_reference_no, '')), '');
  v_path text := nullif(trim(coalesce(p_proof_path, '')), '');
  v_id   uuid;
  v_amount integer;
begin
  v_user := public.require_gym_reader(array['owner']);      -- also while paused
  if p_method is null or p_method not in ('gcash', 'maya') then
    raise exception 'bad_method';
  end if;
  if v_ref is null and v_path is null then
    raise exception 'receipt_needs_proof';
  end if;
  if v_ref is not null and char_length(v_ref) > 40 then
    raise exception 'reference_too_long';
  end if;
  if v_path is not null and (v_path not like v_user.gym_id::text || '/%' or v_path like '%..%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'fittap-receipts' and o.name = v_path)) then
    raise exception 'bad_proof_path';
  end if;
  select * into v_gym from public.gym g where g.gym_id = v_user.gym_id for update;
  if public.gym_receipt_waiting(v_gym.gym_id) then
    raise exception 'receipt_waiting';
  end if;
  v_amount := public.gym_cycle_price(v_gym);
  if v_amount <= 0 then
    raise exception 'bad_fee';
  end if;

  insert into public.gym_receipt (gym_id, due_date, amount_centavos, method, reference_no, proof_path, sent_by, sent_on)
  values (v_gym.gym_id, public.gym_bill_due(v_gym), v_amount, p_method, v_ref, v_path, v_user.user_id,
          public.billing_today())
  returning receipt_id into v_id;

  perform public.log_gym(v_gym.gym_id, v_user.user_id, 'fittap_receipt_sent',
    'Receipt for FitTap: ' || public.peso_text(v_amount) || ' by ' || p_method);
  perform public.notify_admins('receipt_to_check', v_gym.gym_name || ' sent a payment receipt',
    public.peso_text(v_amount) || ' by ' || p_method || '. Check it in Payments to check.',
    '/admin/receipts', 'receipt-' || v_id);
  perform public.queue_bill_email('bill_receipt', 'admin', v_gym.gym_id,
    'FitTap: receipt to check from ' || v_gym.gym_name,
    'Gym: ' || v_gym.gym_name || E'\nAmount: ' || public.peso_text(v_amount) || ' by ' || p_method
      || coalesce(E'\nDue date: ' || public.date_text(public.gym_bill_due(v_gym)), '')
      || E'\n\nOpen Payments to check to confirm it.',
    '/admin/receipts');
  return v_id;
end
$$;

-- Confirm: records the payment, moves the due date, ends the pause.
create or replace function public.admin_confirm_gym_receipt(p_receipt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin   public.app_user;
  v_receipt public.gym_receipt;
  v_id      uuid;
  v_gym     public.gym;
begin
  v_admin := public.require_admin();
  select * into v_receipt from public.gym_receipt r where r.receipt_id = p_receipt_id and r.status = 'pending' for update;
  if not found then
    raise exception 'receipt_not_waiting';
  end if;
  v_id := public.record_subscription_payment(v_receipt.gym_id, v_receipt.amount_centavos, v_receipt.method,
            v_receipt.reference_no, public.billing_today());
  update public.gym_receipt r
  set status = 'confirmed', decided_by = v_admin.user_id, decided_at = now(), gym_payment_id = v_id
  where r.receipt_id = p_receipt_id;
  select * into v_gym from public.gym g where g.gym_id = v_receipt.gym_id;

  perform public.log_admin('receipt_confirmed', v_receipt.gym_id,
    'Receipt confirmed: ' || public.peso_text(v_receipt.amount_centavos) || ' by ' || v_receipt.method);
  perform public.notify_gym(v_gym.gym_id, false, 'bill_confirmed', 'FitTap payment received',
    'Thank you! The next due date is ' || public.date_text(v_gym.next_due_date) || '.', '/plan',
    'confirmed-' || p_receipt_id);
  perform public.queue_bill_email('bill_confirmed', 'owner', v_gym.gym_id, 'FitTap: payment received',
    'Gym: ' || v_gym.gym_name || E'\n\nThank you! We received ' || public.peso_text(v_receipt.amount_centavos)
      || E'.\nNext due date: ' || public.date_text(v_gym.next_due_date)
      || E'\n\nSee it in FitTap: More > FitTap plan.',
    '/plan');
end
$$;

-- "Not received": a reason, the owner is told. After the stop date the
-- pause starts at once (when "Pause automatically" is on).
create or replace function public.admin_reject_gym_receipt(p_receipt_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin   public.app_user;
  v_receipt public.gym_receipt;
  v_reason  text := trim(coalesce(p_reason, ''));
  v_gym     public.gym;
  v_today   date := public.billing_today();
begin
  v_admin := public.require_admin();
  if char_length(v_reason) not between 1 and 300 then
    raise exception 'reason_required';
  end if;
  update public.gym_receipt r
  set status = 'rejected', decided_by = v_admin.user_id, decided_at = now(), reject_reason = v_reason
  where r.receipt_id = p_receipt_id and r.status = 'pending'
  returning * into v_receipt;
  if not found then
    raise exception 'receipt_not_waiting';
  end if;
  perform public.log_admin('receipt_rejected', v_receipt.gym_id, 'Receipt not received: ' || v_reason);

  select * into v_gym from public.gym g where g.gym_id = v_receipt.gym_id;
  perform public.notify_gym(v_gym.gym_id, false, 'bill_rejected', 'FitTap payment not received',
    v_reason, '/plan', 'rejected-' || p_receipt_id);
  perform public.queue_bill_email('bill_rejected', 'owner', v_gym.gym_id, 'FitTap: payment not received',
    'Gym: ' || v_gym.gym_name || E'\n\nFitTap could not find your payment of '
      || public.peso_text(v_receipt.amount_centavos) || E'.\nReason: ' || v_reason
      || coalesce(E'\nDue date: ' || public.date_text(public.gym_bill_due(v_gym)), '')
      || E'\n\nPlease pay or send the right receipt in FitTap: More > FitTap plan.',
    '/plan');

  -- The grace week starts to count; after the stop date the pause is now.
  perform public.billing_mark_grace(v_gym.gym_id, v_today);
  select * into v_gym from public.gym g where g.gym_id = v_receipt.gym_id;
  if coalesce((select s.auto_pause from public.notify_setting s where s.id), false)
     and public.gym_pause_due(v_gym, v_today) then
    perform public.billing_pause(v_gym.gym_id, v_today, 'Paused: receipt not received after the stop date');
  end if;
end
$$;

-- ---------- 8. Admin tools ----------

-- "Give it back": the gym gets its one grace week again.
create or replace function public.admin_reset_grace(p_gym_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  perform public.require_admin();
  if char_length(v_reason) not between 1 and 300 then
    raise exception 'reason_required';
  end if;
  update public.gym g set grace_used_for = null where g.gym_id = p_gym_id and g.grace_used_for is not null;
  if not found then
    raise exception 'grace_not_used';
  end if;
  perform public.log_admin('grace_given_back', p_gym_id, 'Grace week given back: ' || v_reason);
end
$$;

-- "Give more time": a later stop date (at most 30 days from today) for the
-- current due date. A paused gym works again.
create or replace function public.admin_give_more_time(p_gym_id uuid, p_stop_date date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym    public.gym;
  v_reason text := trim(coalesce(p_reason, ''));
  v_today  date := public.billing_today();
begin
  perform public.require_admin();
  if char_length(v_reason) not between 1 and 300 then
    raise exception 'reason_required';
  end if;
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if public.gym_bill_due(v_gym) is null then
    raise exception 'no_due_date';
  end if;
  if p_stop_date is null or p_stop_date <= v_today or p_stop_date > v_today + 30
     or p_stop_date <= public.gym_stop_date(v_gym) then
    raise exception 'bad_stop_date';
  end if;
  update public.gym g
  set stop_override = p_stop_date,
      stop_override_for = public.gym_bill_due(v_gym),
      status = case when g.status = 'suspended'
                    then case when g.next_due_date is null then 'trial' else 'active' end
                    else g.status end
  where g.gym_id = p_gym_id;
  perform public.log_admin('more_time_given', p_gym_id,
    'Stop date moved to ' || public.date_text(p_stop_date) || ': ' || v_reason
    || case when v_gym.status = 'suspended' then ' (pause ended)' else '' end);
end
$$;

-- "Free until" for a trial gym (also for existing trial gyms).
create or replace function public.admin_set_free_until(p_gym_id uuid, p_free_until date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym public.gym;
begin
  perform public.require_admin();
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if v_gym.next_due_date is not null then
    raise exception 'not_trial';
  end if;
  if p_free_until is not null and (p_free_until < public.billing_today()
                                   or p_free_until > public.billing_today() + 365) then
    raise exception 'bad_date';
  end if;
  update public.gym g set trial_ends_on = p_free_until where g.gym_id = p_gym_id;
  perform public.log_admin('free_until_set', p_gym_id,
    coalesce('Free until ' || public.date_text(p_free_until), 'Free trial without end date'));
end
$$;

-- Add a gym: now with "Free until" (optional, so the old website still works).
drop function public.admin_add_gym(text, text, integer, integer, text, integer);
create or replace function public.admin_add_gym(
  p_name             text,
  p_city             text,
  p_monthly_centavos integer,
  p_setup_centavos   integer,
  p_billing_cycle    text,
  p_discount_percent integer,
  p_free_until       date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_id   uuid;
begin
  perform public.require_admin();
  if p_free_until is not null and (p_free_until < public.billing_today()
                                   or p_free_until > public.billing_today() + 365) then
    raise exception 'bad_date';
  end if;
  v_slug := trim(both '-' from lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g')));
  if v_slug = '' or exists (select 1 from public.gym g where g.slug = v_slug) then
    v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end if;
  insert into public.gym
    (gym_name, slug, city, monthly_fee_centavos, setup_fee_centavos, billing_cycle, annual_discount_percent,
     trial_ends_on)
  values
    (trim(p_name), v_slug, trim(p_city), p_monthly_centavos, p_setup_centavos,
     p_billing_cycle, p_discount_percent, p_free_until)
  returning gym_id into v_id;
  perform public.log_admin('gym_added', v_id, 'Added ' || trim(p_name)
    || coalesce(' (free until ' || public.date_text(p_free_until) || ')', ''));
  return v_id;
end
$$;

-- The two switches in Admin > Settings.
create or replace function public.admin_set_billing_switches(p_auto_pause boolean, p_email_owners boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.notify_setting;
begin
  perform public.require_admin();
  insert into public.notify_setting (id) values (true) on conflict (id) do nothing;
  select * into v_old from public.notify_setting s where s.id for update;
  update public.notify_setting s
  set auto_pause = coalesce(p_auto_pause, s.auto_pause),
      email_owners = coalesce(p_email_owners, s.email_owners),
      updated_at = now()
  where s.id;
  if p_auto_pause is not null and p_auto_pause <> v_old.auto_pause then
    perform public.log_admin('auto_pause_changed', null,
      case when p_auto_pause then 'Pause automatically: on' else 'Pause automatically: off' end);
  end if;
  if p_email_owners is not null and p_email_owners <> v_old.email_owners then
    perform public.log_admin('email_owners_changed', null,
      case when p_email_owners then 'Email owners: on' else 'Email owners: off' end);
  end if;
end
$$;

-- Gyms that would be paused at the next 8:00 AM run (the switch aside).
create or replace function public.admin_billing_preview()
returns table (gym_id uuid, gym_name text, due_date date, stop_date date, run_day date)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_day date := public.billing_today()
                + case when (now() at time zone 'Asia/Manila')::time < time '08:00' then 0 else 1 end;
begin
  perform public.require_admin();
  return query
  select g.gym_id, g.gym_name, public.gym_bill_due(g), public.gym_stop_date(g), v_day
  from public.gym g
  where public.gym_pause_due(g, v_day)
  order by g.gym_name;
end
$$;

-- A test of the owner email, to an address the admin types (works while
-- "Email owners" is off, so the domain can be checked first).
create or replace function public.admin_send_owner_test_email(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public.require_admin();
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'email_invalid';
  end if;
  if (select count(*) from public.email_outbox e
      where e.kind in ('test', 'owner_test') and e.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_messages';
  end if;
  insert into public.email_outbox (kind, audience, to_email, subject, body_text, link)
  values ('owner_test', 'owner', left(v_email, 120), 'FitTap test email (gym owner)',
          'This is how FitTap emails gym owners: payment reminders, a paused scanner, payment received or not received. No member data is ever sent.',
          '/plan');
  perform public.log_admin('owner_test_email', null, 'Owner test email sent');
end
$$;

-- ---------- 9. Sending: each email its own address ----------

drop function public.claim_due_emails(integer);
create or replace function public.claim_due_emails(p_limit integer)
returns table (email_id bigint, to_email text, subject text, body_text text, link text, audience text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_setting public.notify_setting;
  v_sent    integer;
  v_room    integer;
begin
  update public.email_outbox e set status = 'pending', sent_at = null
  where e.status = 'sending' and e.sent_at < now() - interval '10 minutes';

  select * into v_setting from public.notify_setting s where s.id;

  -- Admin emails need the admin address (none: skipped).
  if coalesce(v_setting.notify_email, '') = '' then
    update public.email_outbox e set status = 'skipped', last_error = 'no notify_email set'
    where e.status = 'pending' and e.send_after <= now() and e.audience = 'admin' and e.to_email is null;
  end if;
  -- Owner emails: only while "Email owners" is on, only to an active owner.
  update public.email_outbox e set status = 'skipped', last_error = 'owner emails off'
  where e.status = 'pending' and e.send_after <= now() and e.audience = 'owner' and e.to_email is null
    and not coalesce(v_setting.email_owners, false);
  update public.email_outbox e set status = 'skipped', last_error = 'no active owner'
  where e.status = 'pending' and e.send_after <= now() and e.audience = 'owner' and e.to_email is null
    and not exists (select 1 from public.app_user u
                    where u.gym_id = e.gym_id and u.role = 'owner' and u.is_active);

  perform public.skip_read_chat_digests();

  select count(*) into v_sent from public.email_outbox e
  where e.status in ('sent', 'sending')
    and (e.sent_at at time zone 'Asia/Manila')::date = public.manila_today();
  v_room := least(p_limit, 90 - v_sent);
  if v_room <= 0 then
    if not exists (select 1 from public.email_outbox e
                   where e.kind = 'cap_notice' and (e.created_at at time zone 'Asia/Manila')::date = public.manila_today()) then
      insert into public.email_outbox (kind, subject, body_text, link)
      values ('cap_notice', 'FitTap: more emails are waiting',
              'The daily email limit (90) was reached. The rest is emailed tomorrow.',
              '/admin/tickets');
    end if;
    v_room := 0;
  end if;

  return query
  with due as (
    select e.email_id from public.email_outbox e
    where e.status = 'pending' and e.send_after <= now()
      and (v_room > 0 or e.kind = 'cap_notice')
      -- "Paused" holds only the admin's own emails.
      and (e.audience = 'owner' or e.to_email is not null or not coalesce(v_setting.notify_paused, false))
      and (e.audience = 'owner' or e.to_email is not null or coalesce(v_setting.notify_email, '') <> '')
    order by e.send_after
    limit greatest(v_room, 1)
    for update skip locked
  )
  update public.email_outbox e
  set status = 'sending', attempts = e.attempts + 1, sent_at = now()
  from due where e.email_id = due.email_id
  returning e.email_id,
    coalesce(e.to_email,
             case when e.audience = 'owner'
                  then (select u.email from public.app_user u
                        where u.gym_id = e.gym_id and u.role = 'owner' and u.is_active
                        order by u.invited_at nulls last limit 1)
                  else v_setting.notify_email end),
    e.subject, e.body_text, e.link, e.audience;
end
$$;

-- ---------- 10. The private receipt bucket ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fittap-receipts', 'fittap-receipts', false, 512000, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Upload: an active owner of that gym (also while paused). Open: that owner
-- or the platform admin. Never staff, never another gym.
create policy "FitTap receipts: owner uploads" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fittap-receipts'
    and public.can_open_payment_proofs((storage.foldername(name))[1])
  );
create policy "FitTap receipts: owner and admin open" on storage.objects for select to authenticated
  using (
    bucket_id = 'fittap-receipts'
    and (public.can_open_payment_proofs((storage.foldername(name))[1]) or public.is_platform_admin())
  );

-- Same as 20261226000000, plus fittap-receipts.
create or replace function public.queue_orphan_files()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.storage_cleanup (bucket, path, reason)
  select o.bucket_id, o.name, 'not used'
  from storage.objects o
  where o.created_at < now() - interval '1 day'
    and (
      (o.bucket_id = 'member-photos'
        and not exists (select 1 from public.member m where m.photo_url = o.name))
      or (o.bucket_id = 'payment-qr'
        and not exists (select 1 from public.gym g
                        where g.qr_gcash_path = o.name or g.qr_maya_path = o.name)
        and not exists (select 1 from public.platform_setting s
                        where s.qr_gcash_path = o.name or s.qr_maya_path = o.name))
      or (o.bucket_id = 'card-designs'
        and not exists (select 1 from public.card_batch b where b.logo_path = o.name))
      or (o.bucket_id = 'payment-proofs'
        and not exists (select 1 from public.card_batch b where b.payment_proof_path = o.name))
      or (o.bucket_id = 'support-attachments'
        and not exists (select 1 from public.support_ticket t where o.name = any (t.attachment_paths))
        and not exists (select 1 from public.ticket_event e where o.name = any (e.attachment_paths))
        and not exists (select 1 from public.support_message m where o.name = any (m.attachment_paths)))
      or (o.bucket_id = 'member-payment-proofs'
        and not exists (select 1 from public.payment p where p.proof_path = o.name)
        and not exists (select 1 from public.walk_in w where w.proof_path = o.name))
      or (o.bucket_id = 'fittap-receipts'
        and not exists (select 1 from public.gym_receipt r where r.proof_path = o.name))
    )
  on conflict (bucket, path) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;

-- ---------- 11. Privileges ----------

revoke all on public.billing_notice, public.gym_receipt from anon, authenticated;
grant select on public.billing_notice, public.gym_receipt to authenticated;

revoke all on function
  public.billing_today(),
  public.add_billing_cycle(date, text, integer),
  public.gym_bill_due(public.gym),
  public.gym_stop_date(public.gym),
  public.gym_pause_exempt(public.gym),
  public.gym_receipt_waiting(uuid),
  public.gym_pause_due(public.gym, date),
  public.gym_billing_fields(),
  public.date_text(date),
  public.queue_bill_email(text, text, uuid, text, text, text),
  public.send_bill_notice(public.gym, date, text, date, text, text, text),
  public.billing_mark_grace(uuid, date),
  public.billing_pause(uuid, date, text),
  public.billing_daily(date),
  public.daily_notifications(),
  public.on_gym_status_change(),
  public.scanner_tap_core(text, text),
  public.scanner_tap(text, text),
  public.record_subscription_payment(uuid, integer, text, text, date),
  public.admin_record_gym_payment(uuid, text, integer, text, text),
  public.admin_suspend_gym(uuid),
  public.owner_send_fittap_receipt(text, text, text),
  public.admin_confirm_gym_receipt(uuid),
  public.admin_reject_gym_receipt(uuid, text),
  public.admin_reset_grace(uuid, text),
  public.admin_give_more_time(uuid, date, text),
  public.admin_set_free_until(uuid, date),
  public.admin_add_gym(text, text, integer, integer, text, integer, date),
  public.admin_set_billing_switches(boolean, boolean),
  public.admin_billing_preview(),
  public.admin_send_owner_test_email(text),
  public.claim_due_emails(integer),
  public.queue_orphan_files()
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_record_gym_payment(uuid, text, integer, text, text),
  public.admin_suspend_gym(uuid),
  public.owner_send_fittap_receipt(text, text, text),
  public.admin_confirm_gym_receipt(uuid),
  public.admin_reject_gym_receipt(uuid, text),
  public.admin_reset_grace(uuid, text),
  public.admin_give_more_time(uuid, date, text),
  public.admin_set_free_until(uuid, date),
  public.admin_add_gym(text, text, integer, integer, text, integer, date),
  public.admin_set_billing_switches(boolean, boolean),
  public.admin_billing_preview(),
  public.admin_send_owner_test_email(text)
to authenticated;

grant execute on function
  public.scanner_tap(text, text),
  public.claim_due_emails(integer)
to service_role;

-- 00:00 UTC = 8:00 AM Manila (with the daily notifications).
select cron.schedule('fittap-billing-daily', '0 0 * * *', $$select public.billing_daily()$$);
