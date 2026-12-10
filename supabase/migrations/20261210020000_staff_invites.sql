-- =====================================================================
-- FitTap: the owner adds staff.
--
-- The owner types a staff member's name and Google email. When that person
-- signs in with Google (same email), request_access() gives them a staff
-- account in the owner's gym at once: no platform admin approval, because
-- the owner vouches for their own staff. (Owners are still approved by the
-- platform admin.) The owner can turn staff off and on; an inactive account
-- sees no data, because my_gym_id() ignores inactive users.
-- Every change is written to the gym's activity log.
-- =====================================================================

create table public.staff_invite (
  invite_id    uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references public.gym (gym_id),
  email        text not null check (email = lower(trim(email))),
  display_name text not null check (length(trim(display_name)) > 0),
  invited_by   uuid references public.app_user (user_id) on delete set null,
  created_at   timestamptz not null default now(),
  used_at      timestamptz,
  used_by      uuid references auth.users (id) on delete set null
);
-- One open invite per email.
create unique index staff_invite_open_email on public.staff_invite (email) where used_at is null;

alter table public.staff_invite enable row level security;

-- The gym's owner and the platform admin can see invites.
create policy staff_invite_read on public.staff_invite for select to authenticated
  using ((select public.is_platform_admin())
         or (gym_id = (select public.my_gym_id()) and (select public.my_role()) = 'owner'));

revoke all on public.staff_invite from anon, authenticated;
grant select on public.staff_invite to authenticated;

-- Turns an open staff invite into an account. Used when the person signs in.
create or replace function public.use_staff_invite(p_user_id uuid, p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.staff_invite;
begin
  select * into v_invite from public.staff_invite i
  where i.email = lower(trim(p_email)) and i.used_at is null
  for update;
  if not found then
    return false;
  end if;
  if exists (select 1 from public.app_user u where u.user_id = p_user_id or lower(u.email) = v_invite.email) then
    return false;
  end if;

  insert into public.app_user (user_id, gym_id, role, display_name, email, invited_at, accepted_at)
  values (p_user_id, v_invite.gym_id, 'staff', v_invite.display_name, v_invite.email,
          v_invite.created_at, now());

  update public.staff_invite i set used_at = now(), used_by = p_user_id
  where i.invite_id = v_invite.invite_id;

  -- A request made before the invite is settled too.
  update public.access_request r
  set status = 'approved', decided_at = now(), decided_by = v_invite.invited_by
  where r.user_id = p_user_id and r.status = 'pending';

  perform public.log_gym(v_invite.gym_id, p_user_id, 'staff_joined', v_invite.display_name || ' signed in');
  return true;
end
$$;

-- Replaces the version in 20261210010000: a staff invite from the owner
-- now gives an account straight away.
create or replace function public.request_access()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_name   text;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.app_user u where u.user_id = v_uid) then
    return 'approved';
  end if;

  select lower(u.email),
         left(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''), 120)
    into v_email, v_name
  from auth.users u where u.id = v_uid;
  if v_email is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if public.use_staff_invite(v_uid, v_email) then
    return 'approved';
  end if;

  insert into public.access_request (user_id, email, display_name)
  values (v_uid, v_email, v_name)
  on conflict (user_id) do nothing;

  select r.status into v_status from public.access_request r where r.user_id = v_uid;
  return v_status;
end
$$;

-- The owner adds a staff member by name and Google email.
create or replace function public.owner_add_staff(p_name text, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id    uuid;
  v_uid   uuid;
begin
  v_user := public.require_gym_writer(array['owner']);
  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'name_required';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'email_invalid';
  end if;
  if exists (select 1 from public.app_user u where lower(u.email) = v_email) then
    raise exception 'email_taken';
  end if;
  if exists (select 1 from public.staff_invite i where i.email = v_email and i.used_at is null) then
    raise exception 'already_invited';
  end if;

  insert into public.staff_invite (gym_id, email, display_name, invited_by)
  values (v_user.gym_id, v_email, trim(p_name), v_user.user_id)
  returning invite_id into v_id;

  perform public.log_gym(v_user.gym_id, v_user.user_id, 'staff_invited', 'Added ' || v_email);

  -- Already signed in and waiting for approval? Give the account now.
  select r.user_id into v_uid from public.access_request r
  where r.email = v_email and r.status = 'pending';
  if found then
    perform public.use_staff_invite(v_uid, v_email);
  end if;
  return v_id;
end
$$;

-- The owner removes an invite that was not used yet.
create or replace function public.owner_cancel_staff_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   public.app_user;
  v_invite public.staff_invite;
begin
  v_user := public.require_gym_writer(array['owner']);
  delete from public.staff_invite i
  where i.invite_id = p_invite_id and i.gym_id = v_user.gym_id and i.used_at is null
  returning * into v_invite;
  if not found then
    raise exception 'invite_not_found';
  end if;
  perform public.log_gym(v_user.gym_id, v_user.user_id, 'staff_invite_cancelled',
    'Removed the invite for ' || v_invite.email);
end
$$;

-- The owner turns a staff account off (no access at all) or on again.
create or replace function public.owner_set_staff_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  public.app_user;
  v_staff public.app_user;
begin
  v_user := public.require_gym_writer(array['owner']);
  update public.app_user u set is_active = p_active
  where u.user_id = p_user_id and u.gym_id = v_user.gym_id and u.role = 'staff'
  returning * into v_staff;
  if not found then
    raise exception 'staff_not_found';
  end if;
  perform public.log_gym(v_user.gym_id, v_user.user_id,
    case when p_active then 'staff_enabled' else 'staff_disabled' end,
    v_staff.display_name);
end
$$;

revoke all on function
  public.use_staff_invite(uuid, text),
  public.request_access(),
  public.owner_add_staff(text, text),
  public.owner_cancel_staff_invite(uuid),
  public.owner_set_staff_active(uuid, boolean)
from public, anon, authenticated, service_role;

-- use_staff_invite is internal (it runs inside the functions above).
grant execute on function
  public.request_access(),
  public.owner_add_staff(text, text),
  public.owner_cancel_staff_invite(uuid),
  public.owner_set_staff_active(uuid, boolean)
to authenticated;
