-- =====================================================================
-- FitTap: admin income dashboard and "Mark gym as lost" (#42, decided
-- 2026-12-23).
--
-- 1. gym_loss: one row per gym that stopped using FitTap (date + reason).
--    Admin only: owners and staff never see the reason. Marking a gym as
--    lost changes nothing else (status, scanner, billing stay); it only
--    takes the gym out of "expected" and "overdue" income.
-- 2. admin_mark_gym_lost / admin_unmark_gym_lost: admin only, audit_log.
-- 3. admin_income_summary(): every total of the Income page, worked out
--    here (Manila months), so the browser downloads one small answer.
--    "Collected" = what gyms paid FitTap (subscriptions and setup fees in
--    gym_payment). Card orders are not in it (they have their own page).
-- =====================================================================

create table public.gym_loss (
  gym_id    uuid primary key references public.gym (gym_id) on delete cascade,
  left_on   date not null,
  reason    text not null check (length(trim(reason)) between 1 and 300),
  marked_by uuid references public.app_user (user_id) on delete set null,
  marked_at timestamptz not null default now()
);

alter table public.gym_loss enable row level security;
create policy gym_loss_read on public.gym_loss for select to authenticated
  using ((select public.is_platform_admin()));

-- ---------- Mark / unmark ----------

create or replace function public.admin_mark_gym_lost(p_gym_id uuid, p_left_on date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gym public.gym;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  perform public.require_admin();
  select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if p_left_on is null or p_left_on > public.manila_today()
     or p_left_on < (v_gym.created_at at time zone 'Asia/Manila')::date then
    raise exception 'bad_day';
  end if;
  if length(v_reason) = 0 then
    raise exception 'reason_required';
  end if;
  if length(v_reason) > 300 then
    raise exception 'reason_too_long';
  end if;

  insert into public.gym_loss (gym_id, left_on, reason, marked_by)
  values (p_gym_id, p_left_on, v_reason, auth.uid())
  on conflict (gym_id) do update
    set left_on = excluded.left_on, reason = excluded.reason,
        marked_by = excluded.marked_by, marked_at = now();

  perform public.log_admin('gym_marked_lost', p_gym_id,
    'Left on ' || to_char(p_left_on, 'Mon DD, YYYY') || ': ' || v_reason);
end
$$;

create or replace function public.admin_unmark_gym_lost(p_gym_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  delete from public.gym_loss l where l.gym_id = p_gym_id;
  if not found then
    raise exception 'not_lost';
  end if;
  perform public.log_admin('gym_lost_undone', p_gym_id, 'Back as a customer');
end
$$;

-- ---------- Totals ----------

-- The price of one billing cycle (same as cyclePrice() in the website).
create or replace function public.gym_cycle_price(p_gym public.gym)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_gym.billing_cycle
    when 'annual' then round(p_gym.monthly_fee_centavos * 12 * (100 - p_gym.annual_discount_percent) / 100.0)::integer
    else p_gym.monthly_fee_centavos end
$$;

-- How many billing cycles are unpaid: the due date and every cycle after it
-- that has started before today (a gym due today is not late yet).
create or replace function public.gym_missed_cycles(p_gym public.gym, p_today date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_gym.next_due_date is null or p_gym.next_due_date >= p_today then 0
    else (select count(*)::integer
          from generate_series(0, 600) k
          where (p_gym.next_due_date
                 + make_interval(months => k * case p_gym.billing_cycle when 'annual' then 12 else 1 end))::date
                < p_today) end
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
  ),
  paid as (
    select p.*, (p.paid_at at time zone 'Asia/Manila')::date as paid_day
    from public.gym_payment p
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

-- ---------- Grants ----------

revoke all on table public.gym_loss from anon, authenticated;
grant select on table public.gym_loss to authenticated;

revoke all on function public.admin_mark_gym_lost(uuid, date, text) from public, anon;
revoke all on function public.admin_unmark_gym_lost(uuid) from public, anon;
revoke all on function public.admin_income_summary() from public, anon;
revoke all on function public.gym_cycle_price(public.gym) from public, anon, authenticated;
revoke all on function public.gym_missed_cycles(public.gym, date) from public, anon, authenticated;
grant execute on function public.admin_mark_gym_lost(uuid, date, text) to authenticated;
grant execute on function public.admin_unmark_gym_lost(uuid) to authenticated;
grant execute on function public.admin_income_summary() to authenticated;
