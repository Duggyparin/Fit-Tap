-- FitTap: move a scanner between stock, a gym and repair (HANDOVER S4,
-- FitTap-Complete.md 12.3 C8; built 2026-12-23).
--
-- Why: a scanner had to be registered for a gym before its token could be
-- loaded, so every new gym needed the laptop at the gym. Now the admin
-- registers a scanner without a gym (in stock), loads its token at home, and
-- later picks the gym on the phone. The token and the scanner's ID never
-- change; no firmware change.
--
-- 1. admin_register_scanner: the gym may be empty. The scanner is then in
--    stock and never a default.
-- 2. admin_move_scanner(scanner, gym, hardware status): admin only, active
--    scanners only, one transaction, audit log. 'in_stock' and 'in_repair'
--    mean no gym. Rules:
--    - Default scanner: one per gym (unique index scanner_one_default). The
--      mark is removed before the move; the old gym's next working scanner
--      becomes its default; in the new gym it becomes the default only if
--      that gym has none.
--    - Wi-Fi list: gym.wifi_version counts per gym and the scanner fetches a
--      list only when the number differs from its own. The scanner may
--      already hold the old gym's newest list without having reported it, so
--      on every move (also to stock or repair) its wifi_version_applied
--      becomes the higher of its own value and the old gym's wifi_version.
--      The new gym's wifi_version is raised above both its own number and
--      that one, so the scanner always fetches the new gym's list (and drops
--      the old gym's).
--    - last_seen_at is cleared: no false "scanner offline" notice or repair
--      ticket for the new gym before its Wi-Fi is set up.
--    - wifi_ssid, wifi_rssi and local_ssid are cleared and forget_local set
--      to false: the new gym never sees the old gym's Wi-Fi name, and an old
--      "Forget" cannot delete the new gym's network.
--    - A card link still waiting on that scanner is cancelled.
--    - Old check-ins and tickets stay with the old gym.
-- 3. support_ticket_jobs: a ticket is marked "back online" only while the
--    scanner is still at the ticket's gym (not when it reports in from
--    another gym).
-- A scanner without a gym is refused by scanner_tap and scanner_heartbeat
-- (unchanged): its screen says "Scanner revoked" until it is moved to a gym.

-- ---------- 1. Register, with or without a gym ----------

create or replace function public.admin_register_scanner(p_gym_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text;
  v_hash  text;
  v_id    uuid;
begin
  perform public.require_admin();
  if p_gym_id is not null then
    perform 1 from public.gym g where g.gym_id = p_gym_id;
    if not found then
      raise exception 'gym_not_found';
    end if;
  end if;
  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'name_required';
  end if;
  select t.token, t.token_hash into v_token, v_hash from public.new_scanner_token() t;

  insert into public.scanner (gym_id, scanner_name, token_hash, hardware_status, is_default)
  values (p_gym_id, trim(p_name), v_hash,
          case when p_gym_id is null then 'in_stock' else 'at_gym' end,
          p_gym_id is not null
            and not exists (select 1 from public.scanner s where s.gym_id = p_gym_id and s.is_default))
  returning scanner_id into v_id;

  perform public.log_admin('scanner_registered', p_gym_id,
    'Registered scanner "' || trim(p_name) || '"' || case when p_gym_id is null then ' (in stock)' else '' end);
  return jsonb_build_object('scanner_id', v_id, 'token', v_token);
end
$$;

-- ---------- 2. Move ----------

-- Returns {"gym_id", "hardware_status", "is_default"} after the move.
create or replace function public.admin_move_scanner(
  p_scanner_id uuid, p_gym_id uuid, p_hardware_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner  public.scanner;
  v_gym      public.gym;
  v_new_gym  uuid;
  v_next     uuid;
  v_applied  integer;
  v_default  boolean := false;
  v_from     text;
  v_to       text;
begin
  perform public.require_admin();
  if p_hardware_status is null or p_hardware_status not in ('at_gym', 'in_stock', 'in_repair') then
    raise exception 'bad_hardware_status';
  end if;
  v_new_gym := case when p_hardware_status = 'at_gym' then p_gym_id else null end;
  if p_hardware_status = 'at_gym' then
    if p_gym_id is null then
      raise exception 'gym_required';
    end if;
    select * into v_gym from public.gym g where g.gym_id = p_gym_id for update;
    if not found then
      raise exception 'gym_not_found';
    end if;
  end if;

  select * into v_scanner from public.scanner s
  where s.scanner_id = p_scanner_id and s.status = 'active'
  for update;
  if not found then
    raise exception 'scanner_not_found';
  end if;
  if v_scanner.hardware_status = p_hardware_status
     and v_scanner.gym_id is not distinct from v_new_gym then
    raise exception 'scanner_already_there';
  end if;

  select coalesce((select g.gym_name from public.gym g where g.gym_id = v_scanner.gym_id),
                  case v_scanner.hardware_status when 'in_repair' then 'repair' else 'stock' end)
  into v_from;
  v_to := coalesce(v_gym.gym_name, case p_hardware_status when 'in_repair' then 'repair' else 'stock' end);

  -- Rule 2: the scanner may hold the old gym's newest Wi-Fi list without
  -- having reported it yet: count it as having that number (null if neither
  -- is known).
  v_applied := greatest(v_scanner.wifi_version_applied,
                        (select g.wifi_version from public.gym g where g.gym_id = v_scanner.gym_id));

  -- Rule 1: the default mark goes first (one default per gym).
  -- Rules 3 and 4: forget the old gym's last report and Wi-Fi.
  update public.scanner s
  set is_default = false,
      gym_id = v_new_gym,
      hardware_status = p_hardware_status,
      last_seen_at = null,
      wifi_ssid = null,
      wifi_rssi = null,
      local_ssid = null,
      forget_local = false,
      wifi_version_applied = v_applied
  where s.scanner_id = v_scanner.scanner_id;

  -- Rule 5: a card link still waiting on this scanner is cancelled.
  update public.link_request l set status = 'cancelled'
  where l.scanner_id = v_scanner.scanner_id and l.status = 'pending';

  -- Rule 1: the old gym's next working scanner becomes its default.
  if v_scanner.is_default and v_scanner.gym_id is not null
     and not exists (select 1 from public.scanner s where s.gym_id = v_scanner.gym_id and s.is_default) then
    select s.scanner_id into v_next from public.scanner s
    where s.gym_id = v_scanner.gym_id and s.status = 'active' and s.hardware_status = 'at_gym'
    order by s.created_at
    limit 1;
    if v_next is not null then
      update public.scanner s set is_default = true where s.scanner_id = v_next;
    end if;
  end if;

  if v_new_gym is not null then
    -- Rule 1: the default in the new gym only if it has none.
    if not exists (select 1 from public.scanner s where s.gym_id = v_new_gym and s.is_default) then
      update public.scanner s set is_default = true where s.scanner_id = v_scanner.scanner_id;
      v_default := true;
    end if;
    -- Rule 2: a Wi-Fi list number the scanner has never had.
    update public.gym g
    set wifi_version = greatest(g.wifi_version, coalesce(v_applied, 0)) + 1
    where g.gym_id = v_new_gym;
  end if;

  -- Both gyms see the move in the audit log.
  if v_scanner.gym_id is not null then
    perform public.log_admin('scanner_moved', v_scanner.gym_id,
      'Moved "' || v_scanner.scanner_name || '" from ' || v_from || ' to ' || v_to);
  end if;
  if v_new_gym is not null and v_new_gym is distinct from v_scanner.gym_id
     or v_scanner.gym_id is null then
    perform public.log_admin('scanner_moved', v_new_gym,
      'Moved "' || v_scanner.scanner_name || '" from ' || v_from || ' to ' || v_to);
  end if;

  return jsonb_build_object('gym_id', v_new_gym, 'hardware_status', p_hardware_status,
                            'is_default', v_default);
end
$$;

-- ---------- 3. Tickets: "back online" only at the ticket's gym ----------

create or replace function public.support_ticket_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner public.scanner;
  v_ticket  public.support_ticket;
  v_hour    integer := extract(hour from now() at time zone 'Asia/Manila');
begin
  if v_hour >= 6 and v_hour < 22 then
    for v_scanner in
      select s.* from public.scanner s
      join public.gym g on g.gym_id = s.gym_id
      where s.status = 'active' and s.hardware_status = 'at_gym' and g.status <> 'suspended'
        and s.last_seen_at is not null
        and s.last_seen_at < now() - interval '30 minutes'
        and coalesce(s.firmware_version, '') >= '1.4'   -- only scanners that send heartbeats
        and not exists (select 1 from public.support_ticket t
                        where t.scanner_id = s.scanner_id and t.outage_since = s.last_seen_at)
    loop
      v_ticket := public.insert_ticket(v_scanner.gym_id, null, 'scanner_offline', 'high',
        left(v_scanner.scanner_name || ' scanner offline', 80),
        'Opened automatically: the scanner has not reported in for more than 30 minutes during gym hours.',
        v_scanner, '{}', v_scanner.last_seen_at);
      perform public.notify_gym(v_scanner.gym_id, true, 'ticket',
        'Ticket #' || v_ticket.ticket_number || ': ' || v_scanner.scanner_name || ' scanner offline',
        'FitTap opened a ticket for you. Check its power and Wi-Fi; check members in by hand meanwhile.',
        '/support/tickets/' || v_ticket.ticket_id);
    end loop;
  end if;

  -- The scanner of an automatic ticket reported in again, at the ticket's gym
  -- (a scanner moved to another gym does not close the old gym's outage).
  for v_ticket in
    select t.* from public.support_ticket t
    join public.scanner s on s.scanner_id = t.scanner_id
    where t.outage_since is not null and t.back_online_at is null and s.last_seen_at > t.outage_since
      and s.gym_id = t.gym_id
  loop
    update public.support_ticket t
    set back_online_at = (select s.last_seen_at from public.scanner s where s.scanner_id = v_ticket.scanner_id)
    where t.ticket_id = v_ticket.ticket_id;
    perform public.add_ticket_event(v_ticket, null, 'system', 'back_online', null,
      (select s.last_seen_at from public.scanner s where s.scanner_id = v_ticket.scanner_id)::text, '', '{}');
  end loop;

  -- Resolved 7 days ago with no reply: close.
  for v_ticket in
    select t.* from public.support_ticket t
    where t.status = 'resolved' and t.resolved_at < now() - interval '7 days'
  loop
    update public.support_ticket t set status = 'closed', closed_at = now() where t.ticket_id = v_ticket.ticket_id;
    perform public.add_ticket_event(v_ticket, null, 'system', 'status', 'resolved', 'closed',
      'Closed automatically after 7 days in Resolved.', '{}');
  end loop;
end
$$;

-- ---------- Grants ----------
-- Supabase grants new functions to anon, authenticated and service_role:
-- take everything away, then give back only what the website needs (the
-- functions check the admin role themselves).

revoke all on function
  public.admin_register_scanner(uuid, text),
  public.admin_move_scanner(uuid, uuid, text),
  public.support_ticket_jobs()
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_register_scanner(uuid, text),
  public.admin_move_scanner(uuid, uuid, text)
to authenticated;
