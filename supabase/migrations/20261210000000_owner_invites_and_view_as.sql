-- =====================================================================
-- FitTap: owner invites, accepting an invite, and logging "View as gym".
-- Adds four functions to 20261126000000_fittap_schema.sql. No new tables.
--
-- The invite email itself is sent by the invite-owner Edge Function, which
-- needs the service-role key and so cannot run in the browser. That function
-- creates the login (auth.users) and then calls admin_add_owner AS THE ADMIN,
-- so the admin check and the audit log stay in the database.
-- =====================================================================

-- Saves an invited owner's account row and logs the invite (platform admin only).
create or replace function public.admin_add_owner(
  p_user_id uuid,
  p_gym_id  uuid,
  p_name    text,
  p_email   text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  perform public.require_admin();
  perform 1 from public.gym g where g.gym_id = p_gym_id;
  if not found then
    raise exception 'gym_not_found';
  end if;
  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'name_required';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'email_invalid';
  end if;
  if exists (select 1 from public.app_user u where lower(u.email) = v_email) then
    raise exception 'email_taken';
  end if;

  insert into public.app_user (user_id, gym_id, role, display_name, email, invited_at)
  values (p_user_id, p_gym_id, 'owner', trim(p_name), v_email, now());

  perform public.log_admin('owner_invited', p_gym_id, 'Invited ' || v_email);
end
$$;

-- Records that an invite was sent again (platform admin only).
create or replace function public.admin_note_invite_resent(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.app_user;
begin
  perform public.require_admin();
  update public.app_user u set invited_at = now()
  where u.user_id = p_user_id and u.role = 'owner' and u.accepted_at is null
  returning * into v_user;
  if not found then
    raise exception 'invite_not_pending';
  end if;
  perform public.log_admin('invite_resent', v_user.gym_id, 'Resent invite to ' || v_user.email);
end
$$;

-- "View as gym" is read-only, but every opening is logged (platform admin only).
create or replace function public.admin_log_view_as(p_gym_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  perform 1 from public.gym g where g.gym_id = p_gym_id;
  if not found then
    raise exception 'gym_not_found';
  end if;
  perform public.log_admin('view_as_started', p_gym_id, 'Opened the gym read-only');
end
$$;

-- Called by the website after an invited user sets their password.
create or replace function public.accept_invite()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.app_user u set accepted_at = now()
  where u.user_id = auth.uid() and u.accepted_at is null
$$;

-- Same pattern as the first migration: nobody runs these unless granted here.
revoke all on function
  public.admin_add_owner(uuid, uuid, text, text),
  public.admin_note_invite_resent(uuid),
  public.admin_log_view_as(uuid),
  public.accept_invite()
from public, anon, authenticated, service_role;

grant execute on function
  public.admin_add_owner(uuid, uuid, text, text),
  public.admin_note_invite_resent(uuid),
  public.admin_log_view_as(uuid),
  public.accept_invite()
to authenticated;
