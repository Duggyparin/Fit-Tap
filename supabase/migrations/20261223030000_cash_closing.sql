-- =====================================================================
-- FitTap: daily cash closing report (roadmap #41, 2026-12-23).
--
-- - cash_day_report(day): one Manila day's payments (new members, renewals,
--   walk-ins) with totals by method, by type and by staff member, worked out
--   here, not in the browser. The owner (or the platform admin viewing the
--   gym) sees any day; staff see only today and only what they recorded.
-- - close_cash_day(): "count the cash". Owner or staff enter what is in the
--   drawer; the expected cash is worked out here. One closing per gym per
--   day; a recount replaces it and is logged again.
-- - Payments are never edited (no function changes them) and always get the
--   time they were saved, so "changed after closing" means "added after the
--   day was closed".
-- Card sales and "other" income are not recorded anywhere yet, so they are
-- not in the report (decided 2026-12-23).
-- =====================================================================

create table public.cash_closing (
  closing_id              uuid primary key default gen_random_uuid(),
  gym_id                  uuid not null references public.gym (gym_id),
  day                     date not null,
  expected_cash_centavos  integer not null check (expected_cash_centavos >= 0),
  counted_cash_centavos   integer not null check (counted_cash_centavos between 0 and 100000000),
  note                    text not null default '' check (length(note) <= 300),
  closed_by               uuid references public.app_user (user_id) on delete set null,
  closed_at               timestamptz not null default now(),
  unique (gym_id, day)
);

alter table public.cash_closing enable row level security;
-- Owner and admin: every closing. Staff: today's, to see whether it is closed.
create policy cash_closing_read on public.cash_closing for select to authenticated
  using (
    (select public.is_platform_admin())
    or (gym_id = (select public.my_gym_id())
        and ((select public.my_role()) = 'owner' or day = public.manila_today()))
  );

-- ---------- Internal: which gym, and may this user see this day? ----------

-- Returns the gym to report on and whether the caller sees everything
-- (owner/admin) or only their own payments today (staff).
create or replace function public.cash_report_scope(p_day date, p_gym_id uuid)
returns table (gym_id uuid, full_view boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
begin
  if public.is_platform_admin() then
    if p_gym_id is null or not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
      raise exception 'gym_not_found';
    end if;
    return query select p_gym_id, true;
    return;
  end if;
  v_user := public.require_gym_reader(array['owner', 'staff']);
  if v_user.role = 'staff' and p_day <> public.manila_today() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select v_user.gym_id, v_user.role = 'owner';
end
$$;

-- ---------- The report ----------

create or replace function public.cash_day_report(p_day date, p_gym_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gym     uuid;
  v_full    boolean;
  v_closing public.cash_closing;
  v_items   jsonb;
begin
  if p_day is null or p_day > public.manila_today() then
    raise exception 'bad_day';
  end if;
  select s.gym_id, s.full_view into v_gym, v_full from public.cash_report_scope(p_day, p_gym_id) s;
  select * into v_closing from public.cash_closing c where c.gym_id = v_gym and c.day = p_day;

  with rows as (
    -- Membership payments: "new" for the member's first membership.
    select p.paid_at as at,
           case when ms.membership_id = (
                  select first.membership_id from public.membership first
                  where first.member_id = ms.member_id
                  order by first.created_at, first.membership_id limit 1)
                then 'new' else 'renewal' end as kind,
           coalesce(m.full_name, 'Member') as name,
           p.method, p.amount_centavos as amount, p.reference_no as reference,
           p.recorded_by
    from public.payment p
    join public.membership ms on ms.membership_id = p.membership_id
    left join public.member m on m.member_id = ms.member_id
    where p.gym_id = v_gym
      and (p.paid_at at time zone 'Asia/Manila')::date = p_day
      and (v_full or p.recorded_by = auth.uid())
    union all
    select w.visited_at, 'walk_in', coalesce(nullif(trim(w.guest_name), ''), 'Walk-in guest'),
           w.method, w.amount_centavos, w.reference_no, w.recorded_by
    from public.walk_in w
    where w.gym_id = v_gym
      and (w.visited_at at time zone 'Asia/Manila')::date = p_day
      and (v_full or w.recorded_by = auth.uid())
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'at', r.at, 'kind', r.kind, 'name', r.name, 'method', r.method,
           'amount_centavos', r.amount, 'reference', r.reference,
           'recorded_by', coalesce(u.display_name, 'Someone'),
           'after_closing', v_closing.closed_at is not null and r.at > v_closing.closed_at
         ) order by r.at), '[]'::jsonb)
  into v_items
  from rows r left join public.app_user u on u.user_id = r.recorded_by;

  return jsonb_build_object(
    'day', p_day,
    'full_view', v_full,
    'items', v_items,
    'by_method', (select coalesce(jsonb_object_agg(x.k, x.total), '{}'::jsonb) from (
        select i ->> 'method' as k, sum((i ->> 'amount_centavos')::integer) as total
        from jsonb_array_elements(v_items) i group by 1) x),
    'by_kind', (select coalesce(jsonb_object_agg(x.k, x.total), '{}'::jsonb) from (
        select i ->> 'kind' as k, sum((i ->> 'amount_centavos')::integer) as total
        from jsonb_array_elements(v_items) i group by 1) x),
    'by_staff', (select coalesce(jsonb_agg(jsonb_build_object('name', x.k, 'total', x.total, 'count', x.n)
                                 order by x.total desc), '[]'::jsonb) from (
        select i ->> 'recorded_by' as k, sum((i ->> 'amount_centavos')::integer) as total, count(*) as n
        from jsonb_array_elements(v_items) i group by 1) x),
    'total_centavos', (select coalesce(sum((i ->> 'amount_centavos')::integer), 0)
                       from jsonb_array_elements(v_items) i),
    -- Expected cash in the drawer: everyone's cash that day (staff count the whole drawer).
    'expected_cash_centavos', (
      select coalesce(sum(t.amount), 0) from (
        select p.amount_centavos as amount from public.payment p
        where p.gym_id = v_gym and p.method = 'cash'
          and (p.paid_at at time zone 'Asia/Manila')::date = p_day
        union all
        select w.amount_centavos from public.walk_in w
        where w.gym_id = v_gym and w.method = 'cash'
          and (w.visited_at at time zone 'Asia/Manila')::date = p_day) t),
    'closing', case when v_closing.closing_id is null then null else jsonb_build_object(
        'expected_cash_centavos', v_closing.expected_cash_centavos,
        'counted_cash_centavos', v_closing.counted_cash_centavos,
        'difference_centavos', v_closing.counted_cash_centavos - v_closing.expected_cash_centavos,
        'note', v_closing.note,
        'closed_by', coalesce((select u.display_name from public.app_user u
                               where u.user_id = v_closing.closed_by), 'Someone'),
        'closed_at', v_closing.closed_at) end
  );
end
$$;

-- ---------- Count the cash (owner or staff) ----------

-- Staff close today only; the owner may also close an earlier day. The
-- expected cash is worked out here, never sent by the browser.
create or replace function public.close_cash_day(p_day date, p_counted_centavos integer, p_note text)
returns public.cash_closing
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     public.app_user;
  v_expected integer;
  v_closing  public.cash_closing;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);
  if p_day is null or p_day > public.manila_today() then
    raise exception 'bad_day';
  end if;
  if v_user.role = 'staff' and p_day <> public.manila_today() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_counted_centavos is null or p_counted_centavos not between 0 and 100000000 then
    raise exception 'bad_amount';
  end if;

  select coalesce(sum(t.amount), 0) into v_expected from (
    select p.amount_centavos as amount from public.payment p
    where p.gym_id = v_user.gym_id and p.method = 'cash'
      and (p.paid_at at time zone 'Asia/Manila')::date = p_day
    union all
    select w.amount_centavos from public.walk_in w
    where w.gym_id = v_user.gym_id and w.method = 'cash'
      and (w.visited_at at time zone 'Asia/Manila')::date = p_day) t;

  insert into public.cash_closing (gym_id, day, expected_cash_centavos, counted_cash_centavos, note, closed_by)
  values (v_user.gym_id, p_day, v_expected, p_counted_centavos, left(trim(coalesce(p_note, '')), 300), v_user.user_id)
  on conflict (gym_id, day) do update
    set expected_cash_centavos = excluded.expected_cash_centavos,
        counted_cash_centavos = excluded.counted_cash_centavos,
        note = excluded.note,
        closed_by = excluded.closed_by,
        closed_at = now()
  returning * into v_closing;

  perform public.log_gym(v_user.gym_id, v_user.user_id, 'cash_closed',
    to_char(p_day, 'Mon DD, YYYY') || ': expected ' || public.peso_text(v_expected)
    || ', counted ' || public.peso_text(p_counted_centavos)
    || ', difference ' || public.peso_text(p_counted_centavos - v_expected));
  return v_closing;
end
$$;

-- ---------- Access ----------

revoke all on public.cash_closing from anon, authenticated;
grant select on public.cash_closing to authenticated;

revoke all on function
  public.cash_report_scope(date, uuid),
  public.cash_day_report(date, uuid),
  public.close_cash_day(date, integer, text)
from public, anon, authenticated, service_role;

grant execute on function
  public.cash_day_report(date, uuid),
  public.close_cash_day(date, integer, text)
to authenticated;
