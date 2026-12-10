-- =====================================================================
-- FitTap: in-app notifications (the bell in the website).
--
-- Each notification belongs to one login. People only see their own and can
-- only mark them as read. They are created by the database itself:
--   right away (triggers)                       who gets it
--   - someone asks for access                    platform admins
--   - an access request is approved              that person
--   - a staff member joins a gym                 the gym's owners
--   - a gym is suspended or reactivated          the gym's owners
--   every morning at 8:00 Manila (pg_cron)
--   - memberships ending in the next 7 days      the gym's owners and staff
--   - the gym's FitTap payment is due in 3 days  the gym's owners
--   - a gym's FitTap payment is overdue          platform admins
-- (Scanner-offline alerts wait for the firmware heartbeat; until then an idle
-- scanner would look offline.)
-- =====================================================================

create table public.notification (
  notification_id uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  kind            text not null,
  title           text not null,
  body            text not null default '',
  link            text,                       -- a page in the website, e.g. /admin/access
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  dedupe_key      text                        -- the daily job sends each one once
);
create index notification_user_time on public.notification (user_id, created_at desc);
create unique index notification_once on public.notification (user_id, dedupe_key)
  where dedupe_key is not null;

alter table public.notification enable row level security;

create policy notification_read on public.notification for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.notification from anon, authenticated;
grant select on public.notification to authenticated;

-- ---------- Creating notifications (internal) ----------

create or replace function public.notify(
  p_user  uuid,
  p_kind  text,
  p_title text,
  p_body  text,
  p_link  text,
  p_key   text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notification (user_id, kind, title, body, link, dedupe_key)
  values (p_user, p_kind, p_title, coalesce(p_body, ''), p_link, p_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
$$;

create or replace function public.notify_admins(
  p_kind text, p_title text, p_body text, p_link text, p_key text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify(u.user_id, p_kind, p_title, p_body, p_link, p_key)
  from public.app_user u
  where u.role = 'platform_admin' and u.is_active;
end
$$;

-- p_staff_too: also the gym's active staff.
create or replace function public.notify_gym(
  p_gym_id uuid, p_staff_too boolean,
  p_kind text, p_title text, p_body text, p_link text, p_key text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify(u.user_id, p_kind, p_title, p_body, p_link, p_key)
  from public.app_user u
  where u.gym_id = p_gym_id and u.is_active
    and (u.role = 'owner' or (p_staff_too and u.role = 'staff'));
end
$$;

-- ---------- Right away ----------

create or replace function public.on_access_request_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.notify_admins('access_request', 'New access request',
      coalesce(nullif(new.display_name, ''), new.email) || ' (' || new.email || ') wants to use FitTap.',
      '/admin/access');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'approved' then
    perform public.notify(new.user_id, 'access_approved', 'Your FitTap account is ready',
      'You were approved. Welcome to FitTap!', '/');
  end if;
  return null;
end
$$;

create trigger access_request_notify after insert or update of status on public.access_request
  for each row execute function public.on_access_request_change();

create or replace function public.on_staff_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'staff' and new.gym_id is not null then
    perform public.notify_gym(new.gym_id, false, 'staff_joined', 'New staff member',
      new.display_name || ' can now use FitTap at your gym.', '/staff');
  end if;
  return null;
end
$$;

create trigger app_user_staff_notify after insert on public.app_user
  for each row execute function public.on_staff_added();

create or replace function public.on_gym_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'suspended' and old.status <> 'suspended' then
    perform public.notify_gym(new.gym_id, true, 'gym_suspended', 'Your gym is suspended',
      'You can still view everything, but changes cannot be saved. The scanners still work. Please contact FitTap support.',
      '/');
  elsif old.status = 'suspended' and new.status <> 'suspended' then
    perform public.notify_gym(new.gym_id, true, 'gym_reactivated', 'Your gym is active again',
      'Thank you! You can make changes again.', '/');
  end if;
  return null;
end
$$;

create trigger gym_status_notify after update of status on public.gym
  for each row execute function public.on_gym_status_change();

-- ---------- Every morning ----------

create or replace function public.daily_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.manila_today();
  v_gym   record;
  v_count integer;
begin
  for v_gym in select * from public.gym g where g.status <> 'suspended' loop
    -- Members whose last running membership ends within 7 days and who have
    -- not renewed yet.
    select count(*) into v_count
    from public.member m
    where m.gym_id = v_gym.gym_id and m.status = 'active' and m.anonymized_at is null
      and (select max(ms.end_date) from public.membership ms
           where ms.member_id = m.member_id and ms.status in ('active', 'frozen'))
          between v_today and v_today + 6;
    if v_count > 0 then
      perform public.notify_gym(v_gym.gym_id, true, 'memberships_expiring',
        case when v_count = 1 then '1 membership ends this week'
             else v_count || ' memberships end this week' end,
        'Remind them to renew before their last day.',
        '/members?filter=expiring', 'expiring-' || v_today);
    end if;

    if v_gym.next_due_date is not null and v_gym.next_due_date between v_today and v_today + 3 then
      perform public.notify_gym(v_gym.gym_id, false, 'payment_due',
        'Your FitTap payment is due soon',
        'Due on ' || to_char(v_gym.next_due_date, 'Mon DD') || '. Thank you!',
        '/', 'due-' || v_gym.next_due_date);
    end if;

    if v_gym.next_due_date is not null and v_gym.next_due_date < v_today then
      perform public.notify_admins('gym_overdue', v_gym.gym_name || ': payment overdue',
        'Due since ' || to_char(v_gym.next_due_date, 'Mon DD') || '.',
        '/admin/gyms/' || v_gym.gym_id, 'overdue-' || v_gym.gym_id || '-' || v_gym.next_due_date);
    end if;
  end loop;

  -- Old, read notifications are not kept forever.
  delete from public.notification n
  where n.read_at is not null and n.created_at < now() - interval '60 days';
end
$$;

-- ---------- Reading ----------

-- Marks some (p_ids) or all (null) of the caller's notifications as read.
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notification n set read_at = now()
  where n.user_id = auth.uid() and n.read_at is null
    and (p_ids is null or n.notification_id = any (p_ids))
$$;

revoke all on function
  public.notify(uuid, text, text, text, text, text),
  public.notify_admins(text, text, text, text, text),
  public.notify_gym(uuid, boolean, text, text, text, text, text),
  public.on_access_request_change(),
  public.on_staff_added(),
  public.on_gym_status_change(),
  public.daily_notifications(),
  public.mark_notifications_read(uuid[])
from public, anon, authenticated, service_role;

grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- 00:00 UTC = 8:00 AM in Manila. A job with the same name is replaced.
select cron.schedule('fittap-daily-notifications', '0 0 * * *',
                     $$select public.daily_notifications()$$);
