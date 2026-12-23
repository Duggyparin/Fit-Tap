-- =====================================================================
-- Light loading (performance fix 1, docs/perf-report.md): the website no
-- longer downloads every row of the gym at sign-in. It loads only what the
-- screens need; older history comes from these functions when a screen
-- asks for it. Dates are Manila days, compared as time ranges on the raw
-- columns so the indexes are used.
--
-- 1. loaded_memberships(gym): every membership that has not ended, plus the
--    latest one of every member (also an expired or cancelled one), so the
--    Members list, the Expired filter, Renew and "ended on <date>" work.
-- 2. loaded_payments(gym): the payments of those memberships, plus today's.
-- 3. gym_stats(): per gym the caller may read, the numbers the admin
--    Overview / gym list and the "First check-in" step need.
-- 4. gym_report(from, to, gym): Reports and the Dashboard month income:
--    totals and unique members per day, counted in the database.
--
-- 1-3 are SECURITY INVOKER: Row Level Security decides what comes back
-- (own gym; the platform admin every gym; staff only today's payments).
-- =====================================================================

-- ---------- 1. Memberships the screens need ----------

create or replace function public.loaded_memberships(p_gym_id uuid)
returns setof public.membership
language sql
stable
security invoker
set search_path = ''
as $$
  select m.*
  from public.membership m
  where m.gym_id = p_gym_id
    and (m.end_date >= public.manila_today()
         or m.membership_id in (
           select distinct on (x.member_id) x.membership_id
           from public.membership x
           where x.gym_id = p_gym_id
           order by x.member_id, x.end_date desc, x.created_at desc))
$$;

-- ---------- 2. Their payments, and today's ----------

create or replace function public.loaded_payments(p_gym_id uuid)
returns setof public.payment
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.payment p
  where p.gym_id = p_gym_id
    and (p.membership_id in (select l.membership_id from public.loaded_memberships(p_gym_id) l)
         or p.paid_at >= (public.manila_today()::timestamp at time zone 'Asia/Manila'))
$$;

-- ---------- 3. Numbers per gym ----------

create or replace function public.gym_stats()
returns table (
  gym_id          uuid,
  member_count    integer,
  active_members  integer,
  checkins_today  integer,
  last_checkin_at timestamptz,
  has_allowed     boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    g.gym_id,
    (select count(*)::int from public.member mb where mb.gym_id = g.gym_id and mb.status = 'active'),
    -- Same rule as the website (memberAccess): a running membership that is
    -- not cancelled, and none of the running ones frozen.
    (select count(*)::int from public.member mb
     where mb.gym_id = g.gym_id and mb.status = 'active'
       and exists (select 1 from public.membership ms
                   where ms.member_id = mb.member_id and ms.status <> 'cancelled'
                     and ms.end_date >= public.manila_today())
       and not exists (select 1 from public.membership ms
                       where ms.member_id = mb.member_id and ms.status = 'frozen'
                         and ms.end_date >= public.manila_today())),
    (select count(distinct c.member_id)::int from public.checkin c
     where c.gym_id = g.gym_id and c.result = 'allowed'
       and c.scanned_at >= (public.manila_today()::timestamp at time zone 'Asia/Manila')),
    (select max(c.scanned_at) from public.checkin c where c.gym_id = g.gym_id),
    exists (select 1 from public.checkin c where c.gym_id = g.gym_id and c.result = 'allowed')
  from public.gym g
$$;

-- ---------- 4. Reports ----------

create or replace function public.gym_report(p_from date, p_to date, p_gym_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gym   uuid;
  v_start timestamptz;
  v_end   timestamptz;
  v_paid  bigint;
  v_walk  bigint;
  v_walks integer;
begin
  if public.is_platform_admin() then
    if p_gym_id is null or not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
      raise exception 'gym_not_found';
    end if;
    v_gym := p_gym_id;
  else
    v_gym := (public.require_gym_reader(array['owner'])).gym_id;
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 366 then
    raise exception 'bad_range';
  end if;
  v_start := p_from::timestamp at time zone 'Asia/Manila';
  v_end   := (p_to + 1)::timestamp at time zone 'Asia/Manila';

  select coalesce(sum(p.amount_centavos), 0) into v_paid
  from public.payment p
  where p.gym_id = v_gym and p.paid_at >= v_start and p.paid_at < v_end;

  select coalesce(sum(w.amount_centavos), 0), count(*) into v_walk, v_walks
  from public.walk_in w
  where w.gym_id = v_gym and w.visited_at >= v_start and w.visited_at < v_end;

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'totals', jsonb_build_object(
      'memberships', v_paid,
      'walk_ins', v_walk,
      'total', v_paid + v_walk,
      'walk_in_count', v_walks),
    'allowed', (
      select count(*) from public.checkin c
      where c.gym_id = v_gym and c.result = 'allowed' and c.scanned_at >= v_start and c.scanned_at < v_end),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', t.day, 'count', t.n) order by t.day)
      from (
        select (c.scanned_at at time zone 'Asia/Manila')::date as day, count(distinct c.member_id)::int as n
        from public.checkin c
        where c.gym_id = v_gym and c.result = 'allowed' and c.scanned_at >= v_start and c.scanned_at < v_end
        group by 1
      ) t), '[]'::jsonb)
  );
end
$$;

-- ---------- Grants ----------

revoke all on function public.loaded_memberships(uuid) from public, anon;
revoke all on function public.loaded_payments(uuid) from public, anon;
revoke all on function public.gym_stats() from public, anon;
revoke all on function public.gym_report(date, date, uuid) from public, anon;
grant execute on function public.loaded_memberships(uuid) to authenticated;
grant execute on function public.loaded_payments(uuid) to authenticated;
grant execute on function public.gym_stats() to authenticated;
grant execute on function public.gym_report(date, date, uuid) to authenticated;
