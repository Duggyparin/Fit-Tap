-- =====================================================================
-- FitTap: card sharing protection (roadmap #40, 2026-12-23).
--
-- Stops members lending their card, without ever locking out a real member
-- because of a scanner glitch. The server decides; the scanner firmware does
-- not change (1.4.0 and 1.5.0 show an unknown reason as "Denied / See front
-- desk").
--
-- Per tap of a valid membership, counted from the member's last successful
-- check-in (any source):
--   - the same card again within 10 seconds: the same tap. The last answer
--     is repeated and nothing is saved (always, whatever the setting);
--   - under 2 minutes: "already checked in", green, nothing saved, no flag;
--   - 2 minutes up to the owner's window (default 30): a "repeat tap".
--       Off: a normal check-in. Flag only (default): allowed and flagged.
--       Block: refused (result 'repeat'); staff can "Allow anyway".
-- A tap that never reached the server (no internet, timeout, error) is never
-- saved, so the next try counts as a normal first tap.
-- =====================================================================

-- ---------- Settings (owner) ----------

alter table public.gym
  add column repeat_tap_mode text not null default 'flag'
    check (repeat_tap_mode in ('off', 'flag', 'block')),
  add column repeat_tap_minutes integer not null default 30
    check (repeat_tap_minutes between 5 and 120);

-- ---------- Check-ins ----------

-- repeat_minutes: minutes since the member's last check-in, set on a flagged
--   (allowed) or blocked ('repeat') tap.
-- allowed_by / override_of: "Allow anyway" on a blocked tap is a manual
--   check-in by this staff member for that tap (once per tap).
alter table public.checkin
  add column repeat_minutes integer check (repeat_minutes >= 0),
  add column allowed_by uuid references public.app_user (user_id) on delete set null,
  add column override_of uuid references public.checkin (checkin_id);

alter table public.checkin drop constraint checkin_result_check;
alter table public.checkin add constraint checkin_result_check
  check (result in ('allowed', 'expired', 'frozen', 'unknown', 'disabled', 'repeat'));

create unique index checkin_override_once on public.checkin (override_of)
  where override_of is not null;
create index checkin_member_time on public.checkin (member_id, scanned_at desc)
  where member_id is not null;
create index checkin_card_time on public.checkin (gym_id, card_uid, scanned_at desc)
  where card_uid is not null;

-- ---------- The scanner tap (same as 20261126000000, plus #40) ----------

create or replace function public.scanner_tap(p_token_hash text, p_uid text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner    public.scanner;
  v_link       public.link_request;
  v_card       public.nfc_card;
  v_card_found boolean;
  v_uid        text := upper(regexp_replace(coalesce(p_uid, ''), '[^0-9A-Fa-f]', '', 'g'));
  v_today      date := public.manila_today();
  v_name       text;
  v_result     text;
  v_state      text;
  v_last_end   date;
  v_member     uuid;
  -- #40
  v_prev       text;
  v_save       boolean := true;
  v_mode       text;
  v_window     integer;
  v_last_in    timestamptz;
  v_repeat     integer;
begin
  select * into v_scanner from public.scanner s
  where s.token_hash = p_token_hash and s.status = 'active' and s.gym_id is not null;
  if not found then
    return jsonb_build_object('error', 'unauthorized');
  end if;
  if v_uid !~ '^[0-9A-F]{8}([0-9A-F]{6}([0-9A-F]{6})?)?$' then
    return jsonb_build_object('error', 'bad_uid');
  end if;

  update public.scanner s set last_seen_at = now() where s.scanner_id = v_scanner.scanner_id;

  -- ---- Link mode: the website asked to link a card on this scanner ----
  select * into v_link from public.link_request l
  where l.scanner_id = v_scanner.scanner_id and l.status = 'pending' and l.expires_at > now()
  order by l.created_at desc
  limit 1
  for update;

  if found then
    select split_part(m.full_name, ' ', 1) into v_name
    from public.member m where m.member_id = v_link.member_id;

    select * into v_card from public.nfc_card c where c.card_uid = v_uid for update;
    v_card_found := found;

    if v_card_found and v_card.gym_id <> v_scanner.gym_id then
      v_result := 'other_gym';
    elsif v_card_found and v_card.status in ('lost', 'disabled') then
      v_result := 'blocked';                     -- never turn a lost card back on
    elsif v_card_found and v_card.status = 'active' and v_card.member_id = v_link.member_id then
      v_result := 'linked';                      -- already this member's card
    elsif v_card_found and v_card.status = 'active' then
      v_result := 'already_linked';
    elsif exists (
      select 1 from public.nfc_card c where c.member_id = v_link.member_id and c.status = 'active'
    ) then
      v_result := 'already_linked';              -- the member got a card meanwhile
    else
      v_result := 'linked';
      if v_card_found then
        update public.nfc_card c
        set member_id = v_link.member_id, status = 'active', assigned_at = now()
        where c.card_id = v_card.card_id;
      else
        insert into public.nfc_card (gym_id, member_id, card_uid, status, assigned_at)
        values (v_scanner.gym_id, v_link.member_id, v_uid, 'active', now());
      end if;
    end if;

    if v_result = 'linked' then
      update public.link_request l set status = 'done', result = 'linked', card_uid = v_uid
      where l.request_id = v_link.request_id;
    else
      -- The website shows the result; the request stays open for another card.
      update public.link_request l set result = v_result, card_uid = v_uid
      where l.request_id = v_link.request_id;
    end if;

    return jsonb_build_object(
      'mode', 'link',
      'linked', v_result = 'linked',
      'reason', case when v_result = 'linked' then 'ok' else v_result end,
      'name', coalesce(v_name, '')
    );
  end if;

  -- ---- Check-in ----
  select * into v_card from public.nfc_card c
  where c.card_uid = v_uid and c.gym_id = v_scanner.gym_id;
  v_card_found := found;

  if not v_card_found or v_card.status = 'stock' or v_card.member_id is null then
    v_result := 'unknown';                       -- roadmap #11: stock cards are unknown
  elsif v_card.status in ('lost', 'disabled') then
    v_result := 'disabled';
    v_member := v_card.member_id;
  else
    v_member := v_card.member_id;
    select split_part(m.full_name, ' ', 1) into v_name
    from public.member m where m.member_id = v_member;
    select a.state, a.last_end into v_state, v_last_end
    from public.member_access(v_member, v_today) a;
    v_result := case v_state when 'allowed' then 'allowed' when 'frozen' then 'frozen' else 'expired' end;
  end if;

  -- #40: the same card again within 10 seconds is the same tap (a double
  -- read, or the scanner trying again): repeat the last answer, save nothing.
  select c.result into v_prev from public.checkin c
  where c.gym_id = v_scanner.gym_id and c.card_uid = v_uid
    and c.scanned_at > now() - interval '10 seconds'
  order by c.scanned_at desc
  limit 1;
  if found then
    v_save := false;
    if v_result = 'allowed' and v_prev = 'repeat' then
      v_result := 'repeat';                      -- still refused (Block mode)
    end if;
  elsif v_result = 'allowed' then
    select g.repeat_tap_mode, g.repeat_tap_minutes into v_mode, v_window
    from public.gym g where g.gym_id = v_scanner.gym_id;

    if v_mode <> 'off' then
      select max(c.scanned_at) into v_last_in from public.checkin c
      where c.member_id = v_member and c.result = 'allowed';

      if v_last_in is not null and now() - v_last_in < interval '2 minutes' then
        v_save := false;                         -- already checked in: green, no flag
      elsif v_last_in is not null and now() - v_last_in < make_interval(mins => v_window) then
        v_repeat := floor(extract(epoch from now() - v_last_in) / 60)::integer;
        if v_mode = 'block' then
          v_result := 'repeat';
        end if;
      end if;
    end if;
  end if;

  if v_save then
    insert into public.checkin (gym_id, member_id, scanner_id, card_uid, result, source, repeat_minutes)
    values (v_scanner.gym_id, v_member, v_scanner.scanner_id, v_uid, v_result, 'online', v_repeat);
  end if;

  return jsonb_build_object(
    'mode', 'checkin',
    'allowed', v_result = 'allowed',
    'reason', case when v_result = 'allowed' then 'ok' else v_result end,
    'name', case when v_result in ('allowed', 'expired', 'frozen', 'repeat') then coalesce(v_name, '') else '' end,
    'days_left', case when v_result = 'allowed' then greatest(coalesce(v_last_end - v_today, 0), 0) else 0 end
  );
end
$$;

-- ---------- "Allow anyway" (owner or staff) ----------

-- Checks the member in after a tap was refused in Block mode, and records
-- who allowed it. Only today's refused taps, once each, and only while the
-- membership is still valid.
create or replace function public.allow_repeat_tap(p_checkin_id uuid)
returns public.checkin
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    public.app_user;
  v_tap     public.checkin;
  v_number  integer;
  v_state   text;
  v_checkin public.checkin;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);

  select * into v_tap from public.checkin c
  where c.checkin_id = p_checkin_id and c.gym_id = v_user.gym_id
  for update;
  if not found or v_tap.result <> 'repeat' then
    raise exception 'checkin_not_found';
  end if;
  if not public.is_today_manila(v_tap.scanned_at) then
    raise exception 'tap_too_old';
  end if;
  if exists (select 1 from public.checkin c where c.override_of = p_checkin_id) then
    raise exception 'already_allowed';
  end if;

  select m.member_number into v_number from public.member m
  where m.member_id = v_tap.member_id and m.gym_id = v_user.gym_id
    and m.status = 'active' and m.anonymized_at is null;
  if not found then
    raise exception 'member_not_found';
  end if;

  select a.state into v_state from public.member_access(v_tap.member_id, public.manila_today()) a;
  if v_state <> 'allowed' then
    raise exception 'membership_%', v_state;
  end if;

  insert into public.checkin (gym_id, member_id, result, source, allowed_by, override_of)
  values (v_user.gym_id, v_tap.member_id, 'allowed', 'manual', v_user.user_id, p_checkin_id)
  returning * into v_checkin;

  perform public.log_gym(v_user.gym_id, v_user.user_id, 'repeat_tap_allowed',
    'Member #' || v_number || ', second tap after ' || coalesce(v_tap.repeat_minutes, 0) || ' min');
  return v_checkin;
end
$$;

-- ---------- Settings (owner only) ----------

create or replace function public.save_repeat_tap_settings(p_mode text, p_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
begin
  v_user := public.require_gym_writer(array['owner']);
  if p_mode is null or p_mode not in ('off', 'flag', 'block') then
    raise exception 'bad_repeat_mode';
  end if;
  if p_minutes is null or p_minutes not between 5 and 120 then
    raise exception 'bad_repeat_minutes';
  end if;

  update public.gym g set repeat_tap_mode = p_mode, repeat_tap_minutes = p_minutes
  where g.gym_id = v_user.gym_id;

  perform public.log_gym(v_user.gym_id, v_user.user_id, 'repeat_tap_settings',
    'Card sharing: ' || case p_mode when 'off' then 'Off' when 'flag' then 'Flag only' else 'Block' end
    || ', ' || p_minutes || ' min');
end
$$;

-- ---------- Access ----------

revoke all on function
  public.scanner_tap(text, text),
  public.allow_repeat_tap(uuid),
  public.save_repeat_tap_settings(text, integer)
from public, anon, authenticated, service_role;

grant execute on function public.scanner_tap(text, text) to service_role;
grant execute on function
  public.allow_repeat_tap(uuid),
  public.save_repeat_tap_settings(text, integer)
to authenticated;
