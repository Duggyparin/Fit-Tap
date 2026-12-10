-- =====================================================================
-- FitTap: renewal reminders, phone notifications, scanner-offline alerts.
--
-- 1. Renewal reminders (roadmap #14, phase 1): staff tap "Send reminder",
--    their phone's SMS app opens with a ready text (they send it with their
--    own load). The website records it here, so nobody sends it twice.
-- 2. Phone notifications: each phone/browser that allowed notifications
--    saves its push subscription. The send-push Edge Function (called by a
--    database webhook when a notification is added) delivers them.
-- 3. Scanner offline: every 10 minutes, scanners that send heartbeats
--    (firmware 1.4.0 or newer) and have been silent for 30 minutes notify
--    the gym's owner and the platform admins, once per outage.
-- =====================================================================

-- ---------- 1. Renewal reminders ----------

create table public.renewal_reminder (
  reminder_id    uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references public.gym (gym_id),
  member_id      uuid not null,
  membership_end date,                  -- the end date the reminder was about
  sent_by        uuid references public.app_user (user_id) on delete set null,
  sent_at        timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.member (gym_id, member_id)
);
create index renewal_reminder_member on public.renewal_reminder (member_id, sent_at desc);

alter table public.renewal_reminder enable row level security;
create policy renewal_reminder_read on public.renewal_reminder for select to authenticated
  using (gym_id = (select public.my_gym_id()) or (select public.is_platform_admin()));
revoke all on public.renewal_reminder from anon, authenticated;
grant select on public.renewal_reminder to authenticated;

-- Records that a reminder was sent to a member (owner or staff).
create or replace function public.record_reminder(p_member_id uuid)
returns public.renewal_reminder
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     public.app_user;
  v_end      date;
  v_reminder public.renewal_reminder;
begin
  v_user := public.require_gym_writer(array['owner', 'staff']);
  perform 1 from public.member m
  where m.member_id = p_member_id and m.gym_id = v_user.gym_id
    and m.status = 'active' and m.anonymized_at is null;
  if not found then
    raise exception 'member_not_found';
  end if;

  select max(ms.end_date) into v_end from public.membership ms
  where ms.member_id = p_member_id and ms.status in ('active', 'frozen');

  insert into public.renewal_reminder (gym_id, member_id, membership_end, sent_by)
  values (v_user.gym_id, p_member_id, v_end, v_user.user_id)
  returning * into v_reminder;
  return v_reminder;
end
$$;

-- ---------- 2. Phone notifications ----------

create table public.push_subscription (
  subscription_id uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  endpoint        text not null unique,   -- the browser's push address
  p256dh          text not null,          -- the browser's public key
  auth            text not null,          -- the browser's auth secret
  user_agent      text not null default '',
  created_at      timestamptz not null default now()
);
create index push_subscription_user on public.push_subscription (user_id);

alter table public.push_subscription enable row level security;
create policy push_subscription_read on public.push_subscription for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.push_subscription from anon, authenticated;
grant select (subscription_id, user_id, endpoint, user_agent, created_at)
  on public.push_subscription to authenticated;

-- Saves this browser's subscription for the signed-in person.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or length(coalesce(p_p256dh, '')) = 0 or length(coalesce(p_auth, '')) = 0 then
    raise exception 'bad_subscription';
  end if;
  insert into public.push_subscription (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end
$$;

-- Turns notifications off for this browser.
create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscription s
  where s.endpoint = p_endpoint and s.user_id = auth.uid()
$$;

-- ---------- 3. Scanner offline ----------

create table public.scanner_alert (
  scanner_id   uuid not null references public.scanner (scanner_id) on delete cascade,
  last_seen_at timestamptz not null,      -- the silence this alert was about
  created_at   timestamptz not null default now(),
  primary key (scanner_id, last_seen_at)
);
alter table public.scanner_alert enable row level security;   -- no policies: internal
revoke all on public.scanner_alert from anon, authenticated;

create or replace function public.check_scanners_offline()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scanner record;
begin
  for v_scanner in
    select s.scanner_id, s.scanner_name, s.last_seen_at, g.gym_id, g.gym_name
    from public.scanner s
    join public.gym g on g.gym_id = s.gym_id
    where s.status = 'active' and s.hardware_status = 'at_gym' and g.status <> 'suspended'
      and s.last_seen_at is not null
      and s.last_seen_at < now() - interval '30 minutes'
      -- Only scanners that send heartbeats (1.4.0 and newer).
      and coalesce(s.firmware_version, '') >= '1.4'
  loop
    -- Once per outage.
    insert into public.scanner_alert (scanner_id, last_seen_at)
    values (v_scanner.scanner_id, v_scanner.last_seen_at)
    on conflict do nothing;
    if found then
      perform public.notify_gym(v_scanner.gym_id, false, 'scanner_offline',
        'Scanner "' || v_scanner.scanner_name || '" is offline',
        'Not heard from for 30 minutes. Check its power and Wi-Fi. Members can be checked in by hand.',
        '/scanners');
      perform public.notify_admins('scanner_offline',
        v_scanner.gym_name || ': scanner "' || v_scanner.scanner_name || '" offline',
        'Not heard from for 30 minutes.', '/admin/scanners');
    end if;
  end loop;

  delete from public.scanner_alert a where a.created_at < now() - interval '30 days';
end
$$;

-- ---------- Access ----------

revoke all on function
  public.record_reminder(uuid),
  public.save_push_subscription(text, text, text, text),
  public.delete_push_subscription(text),
  public.check_scanners_offline()
from public, anon, authenticated, service_role;

grant execute on function
  public.record_reminder(uuid),
  public.save_push_subscription(text, text, text, text),
  public.delete_push_subscription(text)
to authenticated;

-- Every 10 minutes. A job with the same name is replaced.
select cron.schedule('fittap-scanner-offline', '*/10 * * * *',
                     $$select public.check_scanners_offline()$$);
