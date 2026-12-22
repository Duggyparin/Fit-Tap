-- =====================================================================
-- Performance fix 3 (docs/perf-report.md):
-- 1. An index on payment(membership_id): used by loaded_payments(), the
--    member history and the cash report ("new" or "renewal").
-- 2. Cash closing and CSV export compare Manila days as time ranges on the
--    raw columns (paid_at, visited_at, scanned_at), so the (gym_id, time)
--    indexes are used. Same results: a Manila day is
--    [day 00:00 Manila, next day 00:00 Manila).
-- The functions are the same as in 20261223030000_cash_closing.sql and
-- 20261223050000_csv_export.sql except for these date filters. Grants stay
-- (create or replace keeps them).
-- =====================================================================

create index if not exists payment_membership on public.payment (membership_id);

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
      and p.paid_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and p.paid_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
      and (v_full or p.recorded_by = auth.uid())
    union all
    select w.visited_at, 'walk_in', coalesce(nullif(trim(w.guest_name), ''), 'Walk-in guest'),
           w.method, w.amount_centavos, w.reference_no, w.recorded_by
    from public.walk_in w
    where w.gym_id = v_gym
      and w.visited_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and w.visited_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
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
          and p.paid_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and p.paid_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
        union all
        select w.amount_centavos from public.walk_in w
        where w.gym_id = v_gym and w.method = 'cash'
          and w.visited_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and w.visited_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')) t),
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
      and p.paid_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and p.paid_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')
    union all
    select w.amount_centavos from public.walk_in w
    where w.gym_id = v_user.gym_id and w.method = 'cash'
      and w.visited_at >= (p_day::timestamp at time zone 'Asia/Manila')
      and w.visited_at < ((p_day + 1)::timestamp at time zone 'Asia/Manila')) t;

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

create or replace function public.export_gym_data(
  p_kind    text,
  p_from    date default null,
  p_to      date default null,
  p_gym_id  uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today  date := public.manila_today();
  v_admin  boolean := public.is_platform_admin();
  v_gym    uuid;
  v_rows   jsonb;
  v_count  integer;
  v_detail text;
begin
  if v_admin then
    if p_gym_id is null or not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
      raise exception 'gym_not_found';
    end if;
    v_gym := p_gym_id;
  else
    v_gym := (public.require_gym_reader(array['owner'])).gym_id;
  end if;

  if p_kind not in ('payments', 'checkins', 'members') then
    raise exception 'bad_export_kind';
  end if;
  if p_kind <> 'members' then
    if p_from is null or p_to is null or p_from > p_to or p_to > v_today then
      raise exception 'bad_range';
    end if;
    if p_to - p_from > 365 then
      raise exception 'range_too_long';
    end if;
  end if;

  if p_kind = 'payments' then
    select coalesce(jsonb_agg(r order by r ->> 'at'), '[]'::jsonb) into v_rows
    from (
      select jsonb_build_object(
               'at', p.paid_at, 'type', 'membership', 'name', mb.full_name,
               'member_number', mb.member_number, 'plan', pl.plan_name,
               'amount_centavos', p.amount_centavos, 'method', p.method,
               'reference', p.reference_no, 'recorded_by', u.display_name) as r
      from public.payment p
      join public.membership ms on ms.membership_id = p.membership_id
      join public.member mb on mb.member_id = ms.member_id
      join public.plan pl on pl.plan_id = ms.plan_id
      left join public.app_user u on u.user_id = p.recorded_by
      where p.gym_id = v_gym
        and p.paid_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and p.paid_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
      union all
      select jsonb_build_object(
               'at', w.visited_at, 'type', 'walk_in', 'name', coalesce(w.guest_name, ''),
               'member_number', null, 'plan', 'Walk-in',
               'amount_centavos', w.amount_centavos, 'method', w.method,
               'reference', w.reference_no, 'recorded_by', u.display_name)
      from public.walk_in w
      left join public.app_user u on u.user_id = w.recorded_by
      where w.gym_id = v_gym
        and w.visited_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and w.visited_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
    ) t;
  elsif p_kind = 'checkins' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'at', c.scanned_at, 'name', coalesce(mb.full_name, ''),
             'member_number', mb.member_number, 'result', c.result, 'source', c.source,
             'scanner', coalesce(s.scanner_name, ''), 'card_number', coalesce(nc.card_number, ''))
           order by c.scanned_at), '[]'::jsonb) into v_rows
    from public.checkin c
    left join public.member mb on mb.member_id = c.member_id
    left join public.scanner s on s.scanner_id = c.scanner_id
    left join public.nfc_card nc on nc.card_uid = c.card_uid and nc.gym_id = c.gym_id
    where c.gym_id = v_gym
      and c.scanned_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and c.scanned_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila');
  else
    select coalesce(jsonb_agg(jsonb_build_object(
             'member_number', mb.member_number, 'name', mb.full_name,
             'phone', coalesce(mb.phone, ''), 'email', coalesce(mb.email, ''),
             'status', mb.status, 'access', a.state,
             'plan', coalesce(last_ms.plan_name, ''), 'start_date', last_ms.start_date,
             'end_date', last_ms.end_date,
             'card_number', coalesce((select string_agg(nc.card_number, ' ' order by nc.card_number)
                                      from public.nfc_card nc
                                      where nc.member_id = mb.member_id and nc.status = 'active'
                                        and nc.card_number is not null), ''),
             'registered', (mb.created_at at time zone 'Asia/Manila')::date,
             'text_ok', mb.text_consent_at is not null)
           order by mb.member_number), '[]'::jsonb) into v_rows
    from public.member mb
    cross join lateral public.member_access(mb.member_id, v_today) a
    left join lateral (
      select pl.plan_name, ms.start_date, ms.end_date
      from public.membership ms join public.plan pl on pl.plan_id = ms.plan_id
      where ms.member_id = mb.member_id and ms.status <> 'cancelled'
      order by ms.end_date desc limit 1
    ) last_ms on true
    where mb.gym_id = v_gym and mb.anonymized_at is null;
  end if;

  v_count := jsonb_array_length(v_rows);
  v_detail := initcap(p_kind) || ' CSV: '
    || case when p_kind = 'members' then v_count || case v_count when 1 then ' member' else ' members' end
       else to_char(p_from, 'Mon DD, YYYY') || ' to ' || to_char(p_to, 'Mon DD, YYYY') || ', '
            || v_count || case v_count when 1 then ' row' else ' rows' end end;
  if v_admin then
    perform public.log_admin('data_exported', v_gym, v_detail);
  else
    perform public.log_gym(v_gym, auth.uid(), 'data_exported', v_detail);
  end if;

  return jsonb_build_object('kind', p_kind, 'from', p_from, 'to', p_to, 'rows', v_rows);
end
$$;
