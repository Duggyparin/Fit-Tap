-- =====================================================================
-- FitTap: "Access ending soon" notice (HANDOVER S14, decided 2026-12-22).
--
-- The platform admin presses "Send access notice" for a gym. The gym's
-- owners (not staff) get:
--   1. a bell notification (and a phone notification once send-push is set
--      up: the existing webhook sends every new notification),
--   2. a banner on their home screen, from the row saved here.
-- Email to owners waits for a verified domain in Resend (M9): the email
-- queue only sends to the platform admin today.
--
-- Rules: platform admin only; at most one notice per gym per Manila day;
-- the gym must have an end date (next_due_date; trial gyms have none) and
-- an active owner. The message holds the gym name, end date, days left, how
-- to pay and FitTap's contact: no member data. Each notice is written to
-- audit_log.
-- =====================================================================

create table public.gym_access_notice (
  notice_id uuid primary key default gen_random_uuid(),
  gym_id    uuid not null references public.gym (gym_id) on delete cascade,
  end_date  date not null,               -- the gym's next_due_date when sent
  days_left integer not null,            -- on the day it was sent (negative: ended)
  title     text not null,
  body      text not null,
  sent_day  date not null default public.manila_today(),
  sent_by   uuid references public.app_user (user_id) on delete set null,
  sent_at   timestamptz not null default now(),
  unique (gym_id, sent_day)              -- one per gym per day
);
create index gym_access_notice_gym_time on public.gym_access_notice (gym_id, sent_at desc);

alter table public.gym_access_notice enable row level security;
-- The admin sees all; a gym's owners see their own gym's notices (for the
-- banner). Staff do not: billing is owner-only.
create policy gym_access_notice_read on public.gym_access_notice for select to authenticated
  using ((select public.is_platform_admin())
         or (gym_id = (select public.my_gym_id()) and (select public.my_role()) = 'owner'));

-- ---------- Helpers ----------

-- "09171234567" -> "0917 123 4567" (other text stays as it is)
create or replace function public.phone_text(p_phone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p_phone, ''), '^(\d{4})(\d{3})(\d{4})$', '\1 \2 \3')
$$;

-- "8 days left", "1 day left", "ends today", "ended 3 days ago"
-- (the same words as daysLeftText() in src/lib/platform.ts)
create or replace function public.days_left_text(p_days integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_days > 1 then p_days || ' days left'
    when p_days = 1 then '1 day left'
    when p_days = 0 then 'ends today'
    when p_days = -1 then 'ended 1 day ago'
    else 'ended ' || -p_days || ' days ago'
  end
$$;

-- ---------- Sending ----------

create or replace function public.admin_send_access_notice(p_gym_id uuid)
returns public.gym_access_notice
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today   date := public.manila_today();
  v_gym     public.gym;
  v_set     public.platform_setting;
  v_days    integer;
  v_price   integer;
  v_end     text;
  v_pay     text := '';
  v_contact text := '';
  v_title   text;
  v_body    text;
  v_notice  public.gym_access_notice;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed';
  end if;

  -- The lock makes a double click wait, so the daily limit holds.
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if v_gym.next_due_date is null then
    raise exception 'no_end_date';
  end if;
  if not exists (select 1 from public.app_user u
                 where u.gym_id = p_gym_id and u.role = 'owner' and u.is_active) then
    raise exception 'no_owner';
  end if;
  if exists (select 1 from public.gym_access_notice n
             where n.gym_id = p_gym_id and n.sent_day = v_today) then
    raise exception 'notice_sent_today';
  end if;

  v_days := v_gym.next_due_date - v_today;
  v_end  := to_char(v_gym.next_due_date, 'FMMon FMDD, YYYY');

  -- One billing cycle, as cyclePrice() in src/lib/platform.ts.
  v_price := case v_gym.billing_cycle
    when 'annual' then round(v_gym.monthly_fee_centavos * 12 * (100 - v_gym.annual_discount_percent) / 100.0)::integer
    else v_gym.monthly_fee_centavos
  end;

  select * into v_set from public.platform_setting s where s.id;
  if coalesce(v_set.gcash_number, '') <> '' then
    v_pay := 'GCash ' || public.phone_text(v_set.gcash_number)
             || coalesce(' (' || nullif(v_set.gcash_name, '') || ')', '');
  end if;
  if coalesce(v_set.maya_number, '') <> '' then
    v_pay := v_pay || case when v_pay <> '' then ' or ' else '' end
             || 'Maya ' || public.phone_text(v_set.maya_number)
             || coalesce(' (' || nullif(v_set.maya_name, '') || ')', '');
  end if;
  v_contact := concat_ws(' or ', nullif(public.phone_text(v_set.contact_phone), ''),
                         nullif(v_set.contact_email, ''));

  v_title := case
    when v_days < 0 then 'Your FitTap access has ended'
    when v_days = 0 then 'Your FitTap access ends today'
    else 'Your FitTap access ends soon'
  end;
  v_body := v_gym.gym_name || ': FitTap access '
    || case when v_days < 0 then 'ended on ' else 'ends on ' end || v_end
    || ' (' || public.days_left_text(v_days) || '). '
    || 'To keep using FitTap, pay'
    || case when v_price > 0 then ' ' || public.peso_text(v_price) else '' end
    || case when v_pay <> '' then ' by ' || v_pay else ' FitTap' end
    || ', then send the reference number in Support > Chat.'
    || case when v_contact <> '' then ' Questions: ' || v_contact || '.' else '' end;

  insert into public.gym_access_notice (gym_id, end_date, days_left, title, body, sent_day, sent_by)
  values (p_gym_id, v_gym.next_due_date, v_days, v_title, v_body, v_today, auth.uid())
  on conflict (gym_id, sent_day) do nothing
  returning * into v_notice;
  if v_notice.notice_id is null then
    raise exception 'notice_sent_today';
  end if;

  -- The bell (owners only), once per owner per day.
  perform public.notify_gym(p_gym_id, false, 'access_ending', v_title, v_body, '/',
                            'access-notice-' || v_today);

  perform public.log_admin('access_notice_sent', p_gym_id,
    'Access ends ' || v_end || ' (' || public.days_left_text(v_days) || ')');

  return v_notice;
end
$$;

-- ---------- Access ----------

-- At the end (Supabase grants new tables to anon/authenticated).
revoke all on public.gym_access_notice from anon, authenticated;
grant select on public.gym_access_notice to authenticated;

revoke all on function
  public.phone_text(text),
  public.days_left_text(integer),
  public.admin_send_access_notice(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.admin_send_access_notice(uuid) to authenticated;
