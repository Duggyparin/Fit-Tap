-- =====================================================================
-- FitTap: CSV export (#23, extended 2026-12-23).
--
-- export_gym_data(kind, from, to, gym) returns the rows of one export file;
-- the website turns them into CSV (with a byte order mark for Excel).
--   payments  memberships and walk-ins paid in the date range
--   checkins  taps and manual check-ins in the date range
--   members   every member who is not anonymized (no date range)
-- Who: the gym owner, or the platform admin through "View as gym" (gym id
-- required). Staff cannot export. Every export is logged: owners in
-- gym_audit_log, the admin in audit_log (kind, dates, row count; no names).
-- Never in a file: photos, chip UIDs (only the printed card number),
-- anonymized members' details. Dates and times are Manila time.
-- Ranges: from <= to <= today, at most 366 days.
-- =====================================================================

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
        and (p.paid_at at time zone 'Asia/Manila')::date between p_from and p_to
      union all
      select jsonb_build_object(
               'at', w.visited_at, 'type', 'walk_in', 'name', coalesce(w.guest_name, ''),
               'member_number', null, 'plan', 'Walk-in',
               'amount_centavos', w.amount_centavos, 'method', w.method,
               'reference', w.reference_no, 'recorded_by', u.display_name)
      from public.walk_in w
      left join public.app_user u on u.user_id = w.recorded_by
      where w.gym_id = v_gym
        and (w.visited_at at time zone 'Asia/Manila')::date between p_from and p_to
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
      and (c.scanned_at at time zone 'Asia/Manila')::date between p_from and p_to;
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

revoke all on function public.export_gym_data(text, date, date, uuid) from public, anon;
grant execute on function public.export_gym_data(text, date, date, uuid) to authenticated;
