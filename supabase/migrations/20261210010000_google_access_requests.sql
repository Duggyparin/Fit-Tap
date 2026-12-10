-- =====================================================================
-- FitTap: "Sign in with Google" with approval by the platform admin.
--
-- Anyone can sign in with Google, but that only creates a login. Without an
-- app_user row the person sees no data (Row Level Security), and the website
-- shows "waiting for approval". The website records the request with
-- request_access(); the platform admin approves it (as owner or staff of a
-- gym) or declines it. Both decisions are written to the audit log.
-- =====================================================================

create table public.access_request (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text not null default '',
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references public.app_user (user_id) on delete set null
);
create index access_request_pending on public.access_request (requested_at desc)
  where status = 'pending';

alter table public.access_request enable row level security;

-- The person sees their own request; the platform admin sees all.
create policy access_request_read on public.access_request for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));

-- Same pattern as the first migration: read only, writes through functions.
revoke all on public.access_request from anon, authenticated;
grant select on public.access_request to authenticated;

-- Called by the website when a login has no FitTap account yet. Records the
-- request once and returns its status ('pending', 'approved' or 'rejected').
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
  -- Someone who already has an account does not need to ask.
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

  insert into public.access_request (user_id, email, display_name)
  values (v_uid, v_email, v_name)
  on conflict (user_id) do nothing;

  select r.status into v_status from public.access_request r where r.user_id = v_uid;
  return v_status;
end
$$;

-- Approves a request: the person becomes owner or staff of one gym.
create or replace function public.admin_approve_access(
  p_user_id uuid,
  p_gym_id  uuid,
  p_role    text,
  p_name    text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin   public.app_user;
  v_request public.access_request;
  v_name    text := trim(coalesce(p_name, ''));
begin
  v_admin := public.require_admin();
  if p_role not in ('owner', 'staff') then
    raise exception 'bad_role';
  end if;
  perform 1 from public.gym g where g.gym_id = p_gym_id;
  if not found then
    raise exception 'gym_not_found';
  end if;

  select * into v_request from public.access_request r
  where r.user_id = p_user_id and r.status = 'pending'
  for update;
  if not found then
    raise exception 'request_not_pending';
  end if;
  if exists (select 1 from public.app_user u where lower(u.email) = v_request.email) then
    raise exception 'email_taken';
  end if;
  if v_name = '' then
    v_name := coalesce(nullif(v_request.display_name, ''), v_request.email);
  end if;

  insert into public.app_user (user_id, gym_id, role, display_name, email, invited_at, accepted_at)
  values (p_user_id, p_gym_id, p_role, v_name, v_request.email, now(), now());

  update public.access_request r
  set status = 'approved', decided_at = now(), decided_by = v_admin.user_id
  where r.user_id = p_user_id;

  perform public.log_admin('access_approved', p_gym_id,
    'Approved ' || v_request.email || ' as ' || p_role);
end
$$;

-- Declines a request. The person keeps seeing "not approved".
create or replace function public.admin_reject_access(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin   public.app_user;
  v_request public.access_request;
begin
  v_admin := public.require_admin();
  update public.access_request r
  set status = 'rejected', decided_at = now(), decided_by = v_admin.user_id
  where r.user_id = p_user_id and r.status = 'pending'
  returning * into v_request;
  if not found then
    raise exception 'request_not_pending';
  end if;
  perform public.log_admin('access_rejected', null, 'Declined ' || v_request.email);
end
$$;

revoke all on function
  public.request_access(),
  public.admin_approve_access(uuid, uuid, text, text),
  public.admin_reject_access(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.request_access(),
  public.admin_approve_access(uuid, uuid, text, text),
  public.admin_reject_access(uuid)
to authenticated;
