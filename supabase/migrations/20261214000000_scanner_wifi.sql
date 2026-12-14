-- =====================================================================
-- FitTap: scanner Wi-Fi networks from the website (roadmap #35), and the
-- status a scanner reports for Wi-Fi setup (#34, #36). Plan and decisions:
-- docs/roadmap.md "Scanner Wi-Fi setup".
--
-- - gym_wifi_network: up to 3 networks per gym, in order. The website can
--   read the names and the order, never a password.
-- - gym_wifi_secret: which Vault secret holds each password. No grants at
--   all: only these functions (and the Edge Function through
--   scanner_wifi_config) ever see a password.
-- - gym.wifi_version: goes up on every change; the heartbeat reply carries
--   it, and a scanner whose copy is older asks for the list.
-- - scanner: what the scanner reports (network in use, signal, the
--   "local" network typed in setup mode, free memory, uptime) and the
--   owner's "Forget the local network" request.
-- =====================================================================

alter table public.gym add column wifi_version integer not null default 0;

alter table public.scanner
  add column wifi_version_applied integer,
  add column wifi_ssid            text,
  add column wifi_rssi            integer,
  add column local_ssid           text,
  add column forget_local         boolean not null default false,
  add column heap_min             integer,
  add column uptime_s             bigint;

create table public.gym_wifi_network (
  network_id   uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references public.gym (gym_id) on delete cascade,
  position     smallint not null check (position between 1 and 3),
  ssid         text not null check (octet_length(ssid) between 1 and 32),
  has_password boolean not null,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.app_user (user_id) on delete set null,
  unique (gym_id, position),
  unique (gym_id, ssid)
);

create table public.gym_wifi_secret (
  network_id uuid primary key references public.gym_wifi_network (network_id) on delete cascade,
  secret_id  uuid not null   -- vault.secrets.id
);

alter table public.gym_wifi_network enable row level security;
alter table public.gym_wifi_secret  enable row level security;

create policy gym_wifi_network_read on public.gym_wifi_network for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
-- gym_wifi_secret: no policy, so nobody but the functions below reads it.

revoke all on public.gym_wifi_network, public.gym_wifi_secret from anon, authenticated;
grant select on public.gym_wifi_network to authenticated;

-- ---------- Owner: save the whole list ----------
-- p_networks: [{"network_id": uuid or null, "ssid": "...", "password": "..." or null}]
--   in priority order (first = tried first).
--   password null  = keep the saved password (existing networks only)
--   password ""    = open network (no password)
--   otherwise 8 to 63 characters (WPA2).
create or replace function public.owner_save_wifi_networks(p_networks jsonb)
returns integer   -- the new wifi_version
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    public.app_user;
  v_item    jsonb;
  v_pos     integer := 0;
  v_id      uuid;
  v_ssid    text;
  v_pass    text;
  v_old     record;
  v_secret  uuid;
  v_keep    jsonb := '{}'::jsonb;   -- network_id -> {secret_id, has_password}
  v_names   text[] := '{}';
  v_version integer;
begin
  v_user := public.require_gym_writer(array['owner']);
  if p_networks is null or jsonb_typeof(p_networks) <> 'array' then
    raise exception 'bad_networks';
  end if;
  if jsonb_array_length(p_networks) > 3 then
    raise exception 'too_many_networks';
  end if;

  -- Check everything before changing anything.
  for v_item in select * from jsonb_array_elements(p_networks) loop
    v_ssid := v_item ->> 'ssid';
    v_pass := v_item ->> 'password';
    if v_ssid is null or octet_length(v_ssid) not between 1 and 32 or trim(v_ssid) = '' then
      raise exception 'bad_ssid';
    end if;
    if v_ssid = any (v_names) then
      raise exception 'duplicate_ssid';
    end if;
    v_names := v_names || v_ssid;
    if v_pass is not null and v_pass <> '' and length(v_pass) not between 8 and 63 then
      raise exception 'bad_wifi_password';
    end if;
    v_id := nullif(v_item ->> 'network_id', '')::uuid;
    if v_id is not null and not exists (
      select 1 from public.gym_wifi_network n where n.network_id = v_id and n.gym_id = v_user.gym_id
    ) then
      raise exception 'network_not_found';
    end if;
    if v_id is null and v_pass is null then
      raise exception 'password_required';
    end if;
  end loop;

  -- Saved passwords of networks that stay and keep their password.
  for v_old in
    select n.network_id, n.has_password, s.secret_id
    from public.gym_wifi_network n
    left join public.gym_wifi_secret s on s.network_id = n.network_id
    where n.gym_id = v_user.gym_id
  loop
    if exists (
      select 1 from jsonb_array_elements(p_networks) e
      where nullif(e ->> 'network_id', '')::uuid = v_old.network_id and e ->> 'password' is null
    ) then
      v_keep := v_keep || jsonb_build_object(v_old.network_id::text,
        jsonb_build_object('secret_id', v_old.secret_id, 'has_password', v_old.has_password));
    elsif v_old.secret_id is not null then
      delete from vault.secrets where id = v_old.secret_id;   -- replaced or removed
    end if;
  end loop;

  delete from public.gym_wifi_network n where n.gym_id = v_user.gym_id;

  for v_item in select * from jsonb_array_elements(p_networks) loop
    v_pos  := v_pos + 1;
    v_id   := coalesce(nullif(v_item ->> 'network_id', '')::uuid, gen_random_uuid());
    v_ssid := v_item ->> 'ssid';
    v_pass := v_item ->> 'password';
    if v_pass is null then
      insert into public.gym_wifi_network (network_id, gym_id, position, ssid, has_password, updated_by)
      values (v_id, v_user.gym_id, v_pos, v_ssid,
              coalesce((v_keep -> v_id::text ->> 'has_password')::boolean, false), v_user.user_id);
      v_secret := nullif(v_keep -> v_id::text ->> 'secret_id', '')::uuid;
    else
      insert into public.gym_wifi_network (network_id, gym_id, position, ssid, has_password, updated_by)
      values (v_id, v_user.gym_id, v_pos, v_ssid, v_pass <> '', v_user.user_id);
      v_secret := case when v_pass <> ''
                       then vault.create_secret(v_pass, null, 'FitTap Wi-Fi password')
                  end;
    end if;
    if v_secret is not null then
      insert into public.gym_wifi_secret (network_id, secret_id) values (v_id, v_secret);
    end if;
  end loop;

  update public.gym g set wifi_version = g.wifi_version + 1
  where g.gym_id = v_user.gym_id
  returning g.wifi_version into v_version;

  -- Network names only, never a password.
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'wifi_networks_changed',
    coalesce(nullif(array_to_string(v_names, ', '), ''), 'no networks'));
  return v_version;
end
$$;

-- ---------- Owner: forget the network typed on the scanner in setup mode ----------
create or replace function public.owner_forget_local_network(p_scanner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    public.app_user;
  v_scanner public.scanner;
begin
  v_user := public.require_gym_writer(array['owner']);
  select * into v_scanner from public.scanner s
  where s.scanner_id = p_scanner_id and s.gym_id = v_user.gym_id
  for update;
  if not found then
    raise exception 'scanner_not_found';
  end if;
  if v_scanner.local_ssid is null then
    raise exception 'no_local_network';
  end if;
  update public.scanner s set forget_local = true where s.scanner_id = p_scanner_id;
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'wifi_local_forgotten',
    v_scanner.scanner_name || ': ' || v_scanner.local_ssid);
end
$$;

-- ---------- Scanner (through the check-in Edge Function only) ----------

-- Replaces scanner_heartbeat(text, text): the scanner may now also report
-- its Wi-Fi status. Firmware 1.4.0 sends no status, so nothing changes for
-- it. p_status keys (all optional): wifi_version, wifi_ssid, wifi_rssi,
-- local_ssid, heap_min, uptime.
drop function public.scanner_heartbeat(text, text);

create or replace function public.scanner_heartbeat(
  p_token_hash text, p_firmware text, p_status jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner public.scanner;
  v_name    text;
  v_status  jsonb := coalesce(p_status, '{}'::jsonb);
  v_local   text;
  v_version integer;
begin
  v_local := nullif(left(v_status ->> 'local_ssid', 32), '');

  update public.scanner s
  set last_seen_at = now(),
      firmware_version = coalesce(nullif(left(trim(coalesce(p_firmware, '')), 20), ''), s.firmware_version),
      wifi_version_applied = case when v_status ? 'wifi_version'
                                  then (v_status ->> 'wifi_version')::integer else s.wifi_version_applied end,
      wifi_ssid = case when v_status ? 'wifi_ssid'
                       then nullif(left(v_status ->> 'wifi_ssid', 32), '') else s.wifi_ssid end,
      wifi_rssi = case when v_status ? 'wifi_rssi'
                       then (v_status ->> 'wifi_rssi')::integer else s.wifi_rssi end,
      local_ssid = case when v_status ? 'local_ssid' then v_local else s.local_ssid end,
      -- The scanner confirmed it forgot the local network.
      forget_local = case when v_status ? 'local_ssid' and v_local is null then false else s.forget_local end,
      heap_min = case when v_status ? 'heap_min'
                      then (v_status ->> 'heap_min')::integer else s.heap_min end,
      uptime_s = case when v_status ? 'uptime'
                      then (v_status ->> 'uptime')::bigint else s.uptime_s end
  where s.token_hash = p_token_hash and s.status = 'active' and s.gym_id is not null
  returning * into v_scanner;
  if not found then
    return jsonb_build_object('error', 'unauthorized');
  end if;

  select split_part(m.full_name, ' ', 1) into v_name
  from public.link_request l
  join public.member m on m.member_id = l.member_id
  where l.scanner_id = v_scanner.scanner_id and l.status = 'pending' and l.expires_at > now()
  order by l.created_at desc
  limit 1;

  select g.wifi_version into v_version from public.gym g where g.gym_id = v_scanner.gym_id;

  return jsonb_build_object('ok', true, 'pending_link', v_name is not null, 'name', coalesce(v_name, ''),
                            'wifi_version', coalesce(v_version, 0),
                            'forget_local', v_scanner.forget_local);
exception
  when invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('error', 'bad_status');
end
$$;

-- The scanner's own gym's networks, with passwords, in order.
create or replace function public.scanner_wifi_config(p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner public.scanner;
  v_version integer;
  v_list    jsonb;
begin
  select * into v_scanner from public.scanner s
  where s.token_hash = p_token_hash and s.status = 'active' and s.gym_id is not null;
  if not found then
    return jsonb_build_object('error', 'unauthorized');
  end if;

  select g.wifi_version into v_version from public.gym g where g.gym_id = v_scanner.gym_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'ssid', n.ssid,
           'password', coalesce(d.decrypted_secret, ''))
           order by n.position), '[]'::jsonb)
  into v_list
  from public.gym_wifi_network n
  left join public.gym_wifi_secret s on s.network_id = n.network_id
  left join vault.decrypted_secrets d on d.id = s.secret_id
  where n.gym_id = v_scanner.gym_id;

  return jsonb_build_object('version', coalesce(v_version, 0), 'networks', v_list);
end
$$;

revoke all on function
  public.owner_save_wifi_networks(jsonb),
  public.owner_forget_local_network(uuid),
  public.scanner_heartbeat(text, text, jsonb),
  public.scanner_wifi_config(text)
from public, anon, authenticated, service_role;

grant execute on function
  public.owner_save_wifi_networks(jsonb),
  public.owner_forget_local_network(uuid)
to authenticated;

grant execute on function
  public.scanner_heartbeat(text, text, jsonb),
  public.scanner_wifi_config(text)
to service_role;
