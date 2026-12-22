-- =====================================================================
-- Test gyms (decided 2026-12-22): a gym the platform admin marks as a test
-- or demo gym (for example "TEST - FitTap" for the live performance tests).
-- A test gym works like any other gym (members, scanner, check-ins), but it
-- counts nowhere: not in the admin income totals, gym counts, "due in the
-- next 14 days", overdue lists or Overview alerts, and it gets no access
-- notices.
--
-- 1. gym.is_test (default false; existing gyms stay real gyms).
-- 2. admin_set_gym_test(gym, is_test): admin only, written to audit_log.
-- 3. admin_income_summary(): leaves test gyms and their payments out.
-- 4. admin_send_access_notice(): refuses a test gym ('test_gym').
-- The website leaves test gyms out of the Overview counts and alerts.
-- =====================================================================

alter table public.gym add column if not exists is_test boolean not null default false;

create or replace function public.admin_set_gym_test(p_gym_id uuid, p_is_test boolean)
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
  if p_is_test is null or v_gym.is_test = p_is_test then
    raise exception 'no_change';
  end if;
  update public.gym set is_test = p_is_test where gym_id = p_gym_id;
  perform public.log_admin(
    case when p_is_test then 'gym_marked_test' else 'gym_test_undone' end,
    p_gym_id,
    case when p_is_test then 'Marked as a test gym (counts nowhere)' else 'Counts as a real gym again' end);
end
$$;

create or replace function public.admin_income_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today   date := public.manila_today();
  v_month   date := date_trunc('month', v_today)::date;
  v_next    date := (date_trunc('month', v_today) + interval '1 month')::date;
  v_result  jsonb;
begin
  perform public.require_admin();

  with g as (
    select g.*, l.left_on, l.reason, (l.gym_id is not null) as lost,
           public.gym_cycle_price(g) as cycle_price,
           public.gym_missed_cycles(g, v_today) as missed
    from public.gym g
    left join public.gym_loss l on l.gym_id = g.gym_id
    where not g.is_test -- test gyms count nowhere
  ),
  paid as (
    select p.*, (p.paid_at at time zone 'Asia/Manila')::date as paid_day
    from public.gym_payment p
    join public.gym tg on tg.gym_id = p.gym_id and not tg.is_test
  )
  select jsonb_build_object(
    'today', v_today,
    'month', v_month,
    'by_status', jsonb_build_object(
      'active',    (select count(*) from g where not lost and status = 'active'),
      'trial',     (select count(*) from g where not lost and status = 'trial'),
      'suspended', (select count(*) from g where not lost and status = 'suspended'),
      'lost',      (select count(*) from g where lost)),
    -- Due this month: already paid (the payment says which due date it
    -- covered) plus still unpaid due dates in this month.
    'expected_month_centavos',
      coalesce((select sum(amount_centavos) from paid
                where kind = 'subscription' and covers_due_date >= v_month and covers_due_date < v_next), 0)
      + coalesce((select sum(cycle_price) from g
                  where not lost and next_due_date >= v_month and next_due_date < v_next), 0),
    'collected_month_centavos',
      coalesce((select sum(amount_centavos) from paid where paid_day >= v_month and paid_day < v_next), 0),
    'overdue_centavos',
      coalesce((select sum(cycle_price * missed) from g where not lost), 0),
    'overdue_gyms', (select count(*) from g where not lost and missed > 0),
    'lost_month', (select count(*) from g where lost and left_on >= v_month and left_on < v_next),
    'months', (
      select jsonb_agg(jsonb_build_object(
               'month', to_char(m, 'YYYY-MM'),
               'collected_centavos', coalesce((select sum(amount_centavos) from paid
                                               where paid_day >= m and paid_day < (m + interval '1 month')::date), 0))
             order by m)
      from generate_series(v_month - interval '5 months', v_month, interval '1 month') m),
    'due_soon', coalesce((
      select jsonb_agg(jsonb_build_object(
               'gym_id', gym_id, 'gym_name', gym_name, 'due_date', next_due_date,
               'amount_centavos', cycle_price) order by next_due_date, gym_name)
      from g where not lost and next_due_date between v_today and v_today + 14), '[]'::jsonb),
    'overdue', coalesce((
      select jsonb_agg(jsonb_build_object(
               'gym_id', gym_id, 'gym_name', gym_name, 'due_date', next_due_date,
               'days_late', v_today - next_due_date, 'missed_cycles', missed,
               'amount_centavos', cycle_price * missed) order by next_due_date, gym_name)
      from g where not lost and missed > 0), '[]'::jsonb),
    'lost', coalesce((
      select jsonb_agg(jsonb_build_object(
               'gym_id', gym_id, 'gym_name', gym_name, 'left_on', left_on, 'reason', reason)
             order by left_on desc, gym_name)
      from g where lost), '[]'::jsonb)
  ) into v_result;
  return v_result;
end
$$;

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
  if v_gym.is_test then
    raise exception 'test_gym';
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

-- ---------- Grants ----------

revoke all on function public.admin_set_gym_test(uuid, boolean) from public, anon;
grant execute on function public.admin_set_gym_test(uuid, boolean) to authenticated;
