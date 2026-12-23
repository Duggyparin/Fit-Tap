-- =====================================================================
-- FitTap: peak hours by weekday and hour (Reports, decided 2026-12-23).
--
-- peak_hours(days, gym) counts allowed check-ins (taps and manual) per
-- Manila weekday (1 = Monday ... 7 = Sunday) and hour (0-23) over the last
-- 30 or 90 days, today included. Only counts: no names, no members.
-- Who: the gym owner (Reports is owner only), or the platform admin with
-- a gym id (View as gym).
-- =====================================================================

create or replace function public.peak_hours(p_days integer, p_gym_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gym   uuid;
  v_today date := public.manila_today();
  v_from  date;
begin
  if public.is_platform_admin() then
    if p_gym_id is null or not exists (select 1 from public.gym g where g.gym_id = p_gym_id) then
      raise exception 'gym_not_found';
    end if;
    v_gym := p_gym_id;
  else
    v_gym := (public.require_gym_reader(array['owner'])).gym_id;
  end if;
  if p_days not in (30, 90) then
    raise exception 'bad_range';
  end if;
  v_from := v_today - (p_days - 1);

  return jsonb_build_object(
    'days', p_days,
    'from', v_from,
    'to', v_today,
    'cells', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', t.weekday, 'hour', t.hour, 'count', t.n)
                       order by t.weekday, t.hour)
      from (
        select extract(isodow from c.scanned_at at time zone 'Asia/Manila')::int as weekday,
               extract(hour from c.scanned_at at time zone 'Asia/Manila')::int as hour,
               count(*)::int as n
        from public.checkin c
        where c.gym_id = v_gym and c.result = 'allowed'
          -- A range on the raw column (index checkin_gym_time), Manila days.
          and c.scanned_at >= (v_from::timestamp at time zone 'Asia/Manila')
          and c.scanned_at <  ((v_today + 1)::timestamp at time zone 'Asia/Manila')
        group by 1, 2
      ) t), '[]'::jsonb)
  );
end
$$;

revoke all on function public.peak_hours(integer, uuid) from public, anon;
grant execute on function public.peak_hours(integer, uuid) to authenticated;
